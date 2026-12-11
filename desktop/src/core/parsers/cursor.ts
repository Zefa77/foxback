import { AgentPlugin, FileChange, Step, StepKind, StepMessage } from '../types';
import { normalizePath, scrubSecrets } from '../privacy/scrubber';
import { estimateContextPercent, estimateCostUsd } from './pricing';
import {
  buildFileChange,
  cleanUserPrompt,
  clipText,
  deriveChatTitle,
  deriveWorkspaceName,
  finalizeSession,
  joinPath,
  parseJsonlLines
} from './helpers';

function inferCursorStepKind(toolName: string): StepKind {
  const t = toolName.toLowerCase();
  if (
    t.includes('edit') ||
    t.includes('write') ||
    t.includes('replace') ||
    t.includes('patch') ||
    t.includes('delete_file')
  ) {
    return 'edit';
  }
  if (t.includes('terminal') || t.includes('shell') || t.includes('bash') || t.includes('command') || t.includes('exec')) {
    return 'command';
  }
  if (
    t.includes('read') ||
    t.includes('grep') ||
    t.includes('glob') ||
    t.includes('search') ||
    t.includes('list_dir') ||
    t.includes('ls')
  ) {
    return 'read';
  }
  return 'thinking';
}

function deriveCursorWorkspace(sourcePath: string, fallback?: string): string {
  if (fallback) return fallback;
  const norm = normalizePath(sourcePath);
  const match = norm.match(/\/\.cursor\/projects\/([^/]+)\/agent-transcripts\//i);
  if (match && match[1]) {
    // Cursor encodes paths like Users-dev-projects-my-app -> take trailing meaningful segment
    const parts = match[1].split('-').filter(Boolean);
    if (parts.length >= 2) {
      return parts.slice(-2).join('-');
    }
    return match[1];
  }
  return deriveWorkspaceName(sourcePath, 'Cursor');
}

function parseToolArgs(rawArgs: unknown): Record<string, unknown> {
  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) {
    return rawArgs as Record<string, unknown>;
  }
  if (typeof rawArgs === 'string') {
    try {
      const parsed = JSON.parse(rawArgs);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return { raw: rawArgs };
    }
  }
  return {};
}

export const cursorPlugin: AgentPlugin = {
  id: 'cursor',
  label: 'Cursor',
  shortLabel: 'Cursor',
  accentColor: '#a855f7',
  defaultGlob: '**/agent-transcripts/**/*.jsonl',
  defaultBaseDir: (homeDir: string) => joinPath(homeDir, '.cursor', 'projects'),
  canParse: (sourcePath: string, sampleLine: string) => {
    const norm = normalizePath(sourcePath).toLowerCase();
    if (norm.includes('/.cursor/projects/') && norm.includes('/agent-transcripts/')) return true;
    if (norm.includes('/.cursor/') && norm.endsWith('.jsonl')) return true;
    return sampleLine.includes('"run_terminal_cmd"') || sampleLine.includes('"search_replace"');
  },
  parseJsonl: (raw, meta) => {
    const lines = parseJsonlLines(raw);
    const steps: Step[] = [];
    const pendingToolMap = new Map<string, Step>();
    let lastUserPrompt = '';
    let firstUserPrompt: string | undefined;
    let prevTs = 0;

    for (const rec of lines) {
      const ts =
        typeof rec.timestamp === 'string'
          ? rec.timestamp
          : typeof rec.createdAt === 'string'
          ? rec.createdAt
          : new Date().toISOString();
      const tsMs = Date.parse(ts) || prevTs;
      const durationMs = prevTs > 0 && tsMs >= prevTs ? tsMs - prevTs : 1200;
      prevTs = tsMs;

      const msg = (rec.message as Record<string, unknown> | undefined) ?? rec;
      const role = typeof msg.role === 'string' ? msg.role.toLowerCase() : String(rec.role ?? rec.type ?? '').toLowerCase();
      const content = msg.content;

      if (role === 'tool') {
        const callId = typeof msg.tool_call_id === 'string' ? msg.tool_call_id : typeof rec.tool_call_id === 'string' ? rec.tool_call_id : '';
        const targetStep = callId ? pendingToolMap.get(callId) : steps[steps.length - 1];
        const resultText =
          clipText(scrubSecrets(typeof content === 'string' ? content : JSON.stringify(content ?? '')), 4000) ?? '';
        const isErr = Boolean(msg.is_error || rec.is_error || /\b(error|failed|exit code [1-9])\b/i.test(resultText));
        if (targetStep) {
          if (isErr && targetStep.kind === 'command') {
            targetStep.exitCode = 1;
            targetStep.stderr = resultText;
          } else if (targetStep.kind === 'command') {
            targetStep.exitCode = 0;
            targetStep.stdout = resultText;
          } else if (targetStep.kind === 'read' && !targetStep.readSnippet) {
            targetStep.readSnippet = resultText.slice(0, 2000);
          }
          targetStep.messages.push({ role: 'tool', toolName: targetStep.toolName, content: resultText });
        }
        continue;
      }

      if (role === 'user') {
        if (typeof content === 'string') {
          const cleaned = cleanUserPrompt(content);
          if (cleaned) {
            lastUserPrompt = cleaned;
            if (!firstUserPrompt) firstUserPrompt = cleaned;
          }
        } else if (Array.isArray(content)) {
          for (const block of content) {
            if (!block || typeof block !== 'object') continue;
            const b = block as Record<string, unknown>;
            if (b.type === 'tool_result' && typeof b.tool_use_id === 'string') {
              const targetStep = pendingToolMap.get(b.tool_use_id);
              const resultText =
                clipText(scrubSecrets(typeof b.content === 'string' ? b.content : JSON.stringify(b.content ?? '')), 4000) ?? '';
              if (targetStep) {
                if (b.is_error) {
                  targetStep.exitCode = 1;
                  targetStep.stderr = resultText;
                } else if (targetStep.kind === 'command') {
                  targetStep.exitCode = 0;
                  targetStep.stdout = resultText;
                } else if (targetStep.kind === 'read' && !targetStep.readSnippet) {
                  targetStep.readSnippet = resultText.slice(0, 2000);
                }
                targetStep.messages.push({ role: 'tool', toolName: targetStep.toolName, content: resultText });
              }
            } else if (b.type === 'text' && typeof b.text === 'string') {
              const cleaned = cleanUserPrompt(b.text);
              if (cleaned) {
                lastUserPrompt = cleaned;
                if (!firstUserPrompt) firstUserPrompt = cleaned;
              }
            }
          }
        }
        continue;
      }

      if (role === 'assistant') {
        const model =
          typeof msg.model === 'string'
            ? msg.model
            : typeof rec.model === 'string'
            ? rec.model
            : undefined;
        const usage = (msg.usage as Record<string, unknown> | undefined) ?? (rec.usage as Record<string, unknown> | undefined) ?? {};
        const inputTokens = Number(usage.input_tokens ?? usage.prompt_tokens ?? 0) || 0;
        const cacheReadTokens = Number(usage.cache_read_input_tokens ?? usage.cache_read_tokens ?? 0) || 0;
        const outputTokens = Number(usage.output_tokens ?? usage.completion_tokens ?? 0) || 0;
        const costUsd = estimateCostUsd(model, inputTokens, cacheReadTokens, outputTokens);
        const contextPercent = estimateContextPercent(model, inputTokens + cacheReadTokens);

        let thought = '';
        let responseText = '';
        const toolEntries: Array<{ id?: string; name: string; input: Record<string, unknown> }> = [];

        if (typeof content === 'string') {
          responseText = scrubSecrets(content);
        } else if (Array.isArray(content)) {
          for (const block of content) {
            if (!block || typeof block !== 'object') continue;
            const b = block as Record<string, unknown>;
            if (b.type === 'thinking' && typeof b.thinking === 'string') {
              thought += (thought ? '\n' : '') + scrubSecrets(b.thinking);
            } else if (b.type === 'text' && typeof b.text === 'string') {
              responseText += (responseText ? '\n' : '') + scrubSecrets(b.text);
            } else if (b.type === 'tool_use') {
              toolEntries.push({
                id: typeof b.id === 'string' ? b.id : undefined,
                name: String(b.name ?? 'Tool'),
                input: parseToolArgs(b.input)
              });
            }
          }
        }

        // Also support OpenAI-style tool_calls array
        const rawToolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
        for (const tc of rawToolCalls) {
          if (!tc || typeof tc !== 'object') continue;
          const t = tc as Record<string, unknown>;
          const fn = (t.function as Record<string, unknown> | undefined) ?? {};
          toolEntries.push({
            id: typeof t.id === 'string' ? t.id : undefined,
            name: String(fn.name ?? t.name ?? 'Tool'),
            input: parseToolArgs(fn.arguments ?? t.args ?? t.input)
          });
        }

        const baseMessages: StepMessage[] = [];
        if (lastUserPrompt) {
          baseMessages.push({ role: 'user', content: lastUserPrompt });
          lastUserPrompt = '';
        }

        if (toolEntries.length === 0) {
          if (thought || responseText) {
            steps.push({
              index: steps.length,
              timestamp: ts,
              kind: 'thinking',
              toolName: 'Response',
              thought: clipText(thought, 2500),
              response: clipText(responseText, 4000),
              fileChanges: [],
              messages: [...baseMessages, { role: 'assistant', content: clipText(responseText || thought, 2500) ?? '' }],
              model,
              inputTokens,
              cacheReadTokens,
              outputTokens,
              costUsd,
              contextPercent,
              durationMs,
              flags: []
            });
          }
          continue;
        }

        for (let i = 0; i < toolEntries.length; i++) {
          const entry = toolEntries[i];
          const kind = inferCursorStepKind(entry.name);
          const input = entry.input;
          let command: string | undefined;
          let readTarget: string | undefined;
          let readRange: string | undefined;
          const fileChanges: FileChange[] = [];

          if (kind === 'command') {
            command = scrubSecrets(String(input.command ?? input.cmd ?? ''));
          } else if (kind === 'edit') {
            const fp = String(input.path ?? input.target_file ?? input.file_path ?? 'unknown');
            fileChanges.push(
              buildFileChange(
                fp,
                typeof input.old_string === 'string' ? input.old_string : undefined,
                typeof input.new_string === 'string'
                  ? input.new_string
                  : typeof input.contents === 'string'
                  ? input.contents
                  : typeof input.content === 'string'
                  ? input.content
                  : undefined,
                typeof input.code_edit === 'string' ? input.code_edit : undefined
              )
            );
          } else if (kind === 'read') {
            readTarget = normalizePath(String(input.target_file ?? input.path ?? input.file_path ?? input.query ?? ''));
            const start = input.start_line_one_indexed ?? input.offset ?? input.start_line;
            const end = input.end_line_one_indexed_inclusive ?? input.limit ?? input.end_line;
            if (start !== undefined || end !== undefined) {
              readRange = `${start ?? 1}-${end ?? ''}`;
            }
          }

          const step: Step = {
            index: steps.length,
            timestamp: ts,
            kind,
            toolName: entry.name,
            thought: i === 0 ? clipText(thought, 2500) : undefined,
            response: i === 0 ? clipText(responseText, 4000) : undefined,
            command,
            readTarget,
            readRange,
            fileChanges,
            messages: [
              ...(i === 0 ? baseMessages : []),
              {
                role: 'assistant',
                toolName: entry.name,
                content: clipText(scrubSecrets(JSON.stringify(input)), 2000) ?? ''
              }
            ],
            model,
            inputTokens: i === 0 ? inputTokens : 0,
            cacheReadTokens: i === 0 ? cacheReadTokens : 0,
            outputTokens: i === 0 ? outputTokens : 0,
            costUsd: i === 0 ? costUsd : 0,
            contextPercent,
            durationMs: i === 0 ? durationMs : 0,
            flags: []
          };

          steps.push(step);
          if (entry.id) pendingToolMap.set(entry.id, step);
        }
      }
    }

    const finalWorkspace = deriveCursorWorkspace(meta.sourcePath, meta.workspaceName);
    return finalizeSession(
      meta,
      'cursor',
      'Cursor',
      finalWorkspace,
      steps,
      deriveChatTitle(firstUserPrompt, finalWorkspace)
    );
  }
};
