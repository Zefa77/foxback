import { AgentPlugin, FileChange, Step, StepKind, StepMessage } from '../types';
import { normalizePath, scrubSecrets } from '../privacy/scrubber';
import { estimateContextPercent, estimateCostUsd } from './pricing';
import { buildFileChange, cleanUserPrompt, clipText, deriveChatTitle, deriveWorkspaceName, finalizeSession, joinPath, parseJsonlLines } from './helpers';

function inferStepKind(toolName: string): StepKind {
  const t = toolName.toLowerCase();
  if (t.includes('edit') || t.includes('write') || t.includes('patch') || t.includes('multiedit')) return 'edit';
  if (t.includes('bash') || t.includes('command') || t.includes('shell') || t.includes('exec')) return 'command';
  if (t.includes('read') || t.includes('grep') || t.includes('glob') || t.includes('search') || t.includes('ls')) return 'read';
  return 'thinking';
}

export const claudePlugin: AgentPlugin = {
  id: 'claude',
  label: 'Claude Code',
  shortLabel: 'Claude',
  accentColor: '#f97316',
  defaultGlob: '**/*.jsonl',
  defaultBaseDir: (homeDir: string) => joinPath(homeDir, '.claude', 'projects'),
  canParse: (sourcePath: string, sampleLine: string) => {
    const norm = normalizePath(sourcePath).toLowerCase();
    if (norm.includes('/.claude/projects/')) return true;
    return sampleLine.includes('"tool_use"') || sampleLine.includes('"claude-');
  },
  parseJsonl: (raw, meta) => {
    const lines = parseJsonlLines(raw);
    const steps: Step[] = [];
    const pendingToolMap = new Map<string, Step>();
    let lastUserPrompt = '';
    let firstUserPrompt = '';
    let prevTimestampMs = 0;

    for (const rec of lines) {
      const ts = typeof rec.timestamp === 'string' ? rec.timestamp : new Date().toISOString();
      const tsMs = Date.parse(ts) || prevTimestampMs;
      const durationMs = prevTimestampMs > 0 && tsMs >= prevTimestampMs ? tsMs - prevTimestampMs : 1200;
      prevTimestampMs = tsMs;

      const msg = (rec.message as Record<string, unknown> | undefined) ?? rec;
      const role = typeof msg.role === 'string' ? msg.role : String(rec.type || '');
      const content = msg.content;

      if (role === 'user') {
        if (typeof content === 'string') {
          lastUserPrompt = cleanUserPrompt(content);
          if (!firstUserPrompt && lastUserPrompt) firstUserPrompt = lastUserPrompt;
        } else if (Array.isArray(content)) {
          for (const block of content) {
            if (!block || typeof block !== 'object') continue;
            const b = block as Record<string, unknown>;
            if (b.type === 'tool_result' && typeof b.tool_use_id === 'string') {
              const targetStep = pendingToolMap.get(b.tool_use_id);
              const resultText = clipText(
                scrubSecrets(
                  typeof b.content === 'string' ? b.content : JSON.stringify(b.content ?? '')
                ),
                4000
              ) ?? '';
              if (targetStep) {
                if (b.is_error) {
                  targetStep.exitCode = 1;
                  targetStep.stderr = resultText;
                } else {
                  if (targetStep.kind === 'command') {
                    targetStep.exitCode = 0;
                    targetStep.stdout = resultText;
                  } else if (targetStep.kind === 'read' && !targetStep.readSnippet) {
                    targetStep.readSnippet = resultText.slice(0, 2000);
                  }
                }
                targetStep.messages.push({
                  role: 'tool',
                  toolName: targetStep.toolName,
                  content: resultText
                });
              }
            } else if (b.type === 'text' && typeof b.text === 'string') {
              lastUserPrompt = cleanUserPrompt(b.text);
              if (!firstUserPrompt && lastUserPrompt) firstUserPrompt = lastUserPrompt;
            }
          }
        }
        continue;
      }

      if (role === 'assistant') {
        const model = typeof msg.model === 'string' ? msg.model : undefined;
        const usage = (msg.usage as Record<string, unknown> | undefined) ?? {};
        const inputTokens = Number(usage.input_tokens ?? 0) || 0;
        const cacheReadTokens = Number(usage.cache_read_input_tokens ?? usage.cache_read_tokens ?? 0) || 0;
        const outputTokens = Number(usage.output_tokens ?? 0) || 0;
        const costUsd = estimateCostUsd(model, inputTokens, cacheReadTokens, outputTokens);
        const contextPercent = estimateContextPercent(model, inputTokens + cacheReadTokens);

        let thought = '';
        let responseText = '';
        const toolBlocks: Array<Record<string, unknown>> = [];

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
              toolBlocks.push(b);
            }
          }
        }

        const baseMessages: StepMessage[] = [];
        if (lastUserPrompt) {
          baseMessages.push({ role: 'user', content: lastUserPrompt });
          lastUserPrompt = '';
        }

        if (toolBlocks.length === 0) {
          if (thought || responseText) {
            steps.push({
              index: steps.length,
              timestamp: ts,
              kind: 'thinking',
              toolName: 'Response',
              thought: thought || undefined,
              response: responseText || undefined,
              fileChanges: [],
              messages: [
                ...baseMessages,
                { role: 'assistant', content: responseText || thought }
              ],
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
        } else {
          const perToolCost = Number((costUsd / toolBlocks.length).toFixed(4));
          for (const tb of toolBlocks) {
            const toolName = typeof tb.name === 'string' ? tb.name : 'Tool';
            const input = (tb.input as Record<string, unknown> | undefined) ?? {};
            const kind = inferStepKind(toolName);
            const fileChanges: FileChange[] = [];
            let command: string | undefined;
            let readTarget: string | undefined;
            let readRange: string | undefined;

            if (kind === 'edit') {
              const fp = String(input.file_path ?? input.path ?? input.target_file ?? 'unknown');
              const before = typeof input.old_string === 'string' ? input.old_string : undefined;
              const after =
                typeof input.new_string === 'string'
                  ? input.new_string
                  : typeof input.content === 'string'
                  ? input.content
                  : undefined;
              fileChanges.push(buildFileChange(fp, before, after));
            } else if (kind === 'command') {
              command = scrubSecrets(String(input.command ?? input.cmd ?? ''));
            } else if (kind === 'read') {
              readTarget = normalizePath(String(input.file_path ?? input.path ?? input.pattern ?? ''));
              const start = input.start_line ?? input.offset;
              const end = input.end_line ?? input.limit;
              if (start !== undefined || end !== undefined) {
                readRange = `${start ?? 1}-${end ?? ''}`;
              }
            }

            const step: Step = {
              index: steps.length,
              timestamp: ts,
              kind,
              toolName,
              thought: thought || undefined,
              response: responseText || undefined,
              command,
              readTarget,
              readRange,
              fileChanges,
              messages: [
                ...baseMessages,
                {
                  role: 'assistant',
                  toolName,
                  content: clipText(scrubSecrets(JSON.stringify(input)), 2000) ?? ''
                }
              ],
              model,
              inputTokens: Math.round(inputTokens / toolBlocks.length),
              cacheReadTokens: Math.round(cacheReadTokens / toolBlocks.length),
              outputTokens: Math.round(outputTokens / toolBlocks.length),
              costUsd: perToolCost,
              contextPercent,
              durationMs,
              flags: []
            };
            steps.push(step);
            if (typeof tb.id === 'string') {
              pendingToolMap.set(tb.id, step);
            }
          }
        }
      }
    }

    const ws = meta.workspaceName || deriveWorkspaceName(meta.sourcePath, 'claude-session');
    const title = deriveChatTitle(firstUserPrompt, ws);
    return finalizeSession(meta, 'claude', 'Claude Code', ws, steps, title);
  }
};
