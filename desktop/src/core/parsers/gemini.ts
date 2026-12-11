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

function inferGeminiStepKind(toolName: string): StepKind {
  const t = toolName.toLowerCase();
  if (t.includes('write') || t.includes('edit') || t.includes('replace') || t.includes('patch')) return 'edit';
  if (t.includes('shell') || t.includes('command') || t.includes('bash') || t.includes('exec')) return 'command';
  if (t.includes('read') || t.includes('grep') || t.includes('glob') || t.includes('search') || t.includes('list') || t.includes('find')) {
    return 'read';
  }
  return 'thinking';
}

function extractText(val: unknown): string {
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    return val
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const o = item as Record<string, unknown>;
          if (typeof o.text === 'string') return o.text;
          if (typeof o.content === 'string') return o.content;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  if (val && typeof val === 'object') {
    const o = val as Record<string, unknown>;
    if (typeof o.text === 'string') return o.text;
    if (typeof o.output === 'string') return o.output;
    if (typeof o.content === 'string') return o.content;
  }
  return '';
}

function deriveGeminiWorkspace(sourcePath: string, fallback?: string): string {
  if (fallback) return fallback;
  const norm = normalizePath(sourcePath);
  const match = norm.match(/\/\.gemini\/tmp\/([^/]+)\/chats\//i);
  if (match && match[1] && !/^[a-f0-9]{16,}$/i.test(match[1])) {
    return match[1];
  }
  return deriveWorkspaceName(sourcePath, 'Gemini CLI');
}

export const geminiPlugin: AgentPlugin = {
  id: 'gemini',
  label: 'Gemini CLI',
  shortLabel: 'Gemini',
  accentColor: '#4285f4',
  defaultGlob: '**/chats/*.jsonl',
  defaultBaseDir: (homeDir: string) => joinPath(homeDir, '.gemini', 'tmp'),
  canParse: (sourcePath: string, sampleLine: string) => {
    const norm = normalizePath(sourcePath).toLowerCase();
    if (norm.includes('/.gemini/tmp/') && norm.includes('/chats/')) return true;
    return sampleLine.includes('"session_metadata"') && /gemini/i.test(sampleLine);
  },
  parseJsonl: (raw, meta) => {
    const trimmed = raw.trim();
    let records: Record<string, unknown>[] = [];

    // Support both modern Gemini CLI JSONL and legacy single-object JSON session files
    if (trimmed.startsWith('{') && !trimmed.includes('\n')) {
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        if (Array.isArray(parsed.messages)) {
          records = parsed.messages.filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'));
        } else {
          records = [parsed];
        }
      } catch {
        records = parseJsonlLines(raw);
      }
    } else {
      records = parseJsonlLines(raw);
      if (records.length === 1 && Array.isArray(records[0].messages)) {
        records = (records[0].messages as unknown[]).filter(
          (m): m is Record<string, unknown> => Boolean(m && typeof m === 'object')
        );
      }
    }

    const steps: Step[] = [];
    let workspaceName = meta.workspaceName || '';
    let defaultModel: string | undefined;
    let firstUserPrompt: string | undefined;
    let lastUserPrompt = '';
    let prevTs = 0;

    for (const rec of records) {
      const type = String(rec.type ?? rec.role ?? '').toLowerCase();
      if (type === 'session_metadata' || type === 'metadata') {
        if (!workspaceName && typeof rec.projectName === 'string' && rec.projectName) {
          workspaceName = rec.projectName;
        } else if (!workspaceName && typeof rec.workspace === 'string' && rec.workspace) {
          workspaceName = rec.workspace;
        }
        if (typeof rec.model === 'string' && rec.model) {
          defaultModel = rec.model;
        }
        continue;
      }

      const ts =
        typeof rec.timestamp === 'string'
          ? rec.timestamp
          : typeof rec.createdAt === 'string'
          ? rec.createdAt
          : new Date().toISOString();
      const tsMs = Date.parse(ts) || prevTs;
      const durationMs = prevTs > 0 && tsMs >= prevTs ? tsMs - prevTs : 1200;
      prevTs = tsMs;

      if (type === 'user' || type === 'user_input') {
        const prompt = cleanUserPrompt(extractText(rec.content ?? rec.text ?? rec.parts));
        if (prompt) {
          lastUserPrompt = prompt;
          if (!firstUserPrompt) firstUserPrompt = prompt;
          steps.push({
            index: steps.length,
            timestamp: ts,
            kind: 'user',
            toolName: 'You asked',
            response: clipText(prompt, 4000),
            fileChanges: [],
            messages: [{ role: 'user', content: clipText(prompt, 2000) ?? '' }],
            inputTokens: 0,
            cacheReadTokens: 0,
            outputTokens: 0,
            costUsd: 0,
            contextPercent: steps[steps.length - 1]?.contextPercent ?? 0,
            durationMs: 0,
            flags: []
          });
        }
        continue;
      }

      if (type === 'gemini' || type === 'assistant' || type === 'model' || type === 'tool_call') {
        const model = (typeof rec.model === 'string' ? rec.model : defaultModel) ?? 'gemini-2.5-pro';
        const tokens = (rec.tokens as Record<string, unknown> | undefined) ?? (rec.usage as Record<string, unknown> | undefined) ?? {};
        const inputTokens = Number(tokens.input ?? tokens.input_tokens ?? tokens.promptTokenCount ?? 0) || 0;
        const cacheReadTokens = Number(tokens.cached ?? tokens.cache_read_tokens ?? tokens.cache_read_input_tokens ?? 0) || 0;
        const outputTokens = Number(tokens.output ?? tokens.output_tokens ?? tokens.candidatesTokenCount ?? 0) || 0;
        const costUsd = estimateCostUsd(model, inputTokens, cacheReadTokens, outputTokens);
        const contextPercent = estimateContextPercent(model, inputTokens + cacheReadTokens);

        const thoughtRaw = extractText(rec.thoughts ?? rec.thinking);
        const thought = thoughtRaw ? clipText(scrubSecrets(thoughtRaw), 2500) : undefined;
        const responseRaw = extractText(rec.content ?? rec.text ?? rec.parts);
        const response = responseRaw ? clipText(scrubSecrets(responseRaw), 4000) : undefined;

        const toolCalls = Array.isArray(rec.toolCalls)
          ? (rec.toolCalls as Array<Record<string, unknown>>)
          : Array.isArray(rec.tool_calls)
          ? (rec.tool_calls as Array<Record<string, unknown>>)
          : [];

        const baseMessages: StepMessage[] = [];
        if (lastUserPrompt) {
          baseMessages.push({ role: 'user', content: lastUserPrompt });
          lastUserPrompt = '';
        }

        if (toolCalls.length === 0) {
          if (thought || response) {
            steps.push({
              index: steps.length,
              timestamp: ts,
              kind: 'thinking',
              toolName: 'Response',
              thought,
              response,
              fileChanges: [],
              messages: [...baseMessages, { role: 'assistant', content: response || thought || '' }],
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

        const perToolCount = toolCalls.length;
        for (let i = 0; i < perToolCount; i++) {
          const tc = toolCalls[i];
          const toolName = String(tc.name ?? tc.toolName ?? 'Tool');
          const args = (tc.args as Record<string, unknown> | undefined) ?? (tc.input as Record<string, unknown> | undefined) ?? {};
          const kind = inferGeminiStepKind(toolName);
          const status = String(tc.status ?? '').toLowerCase();
          const resultText = clipText(scrubSecrets(extractText(tc.result ?? tc.output ?? tc.response)), 4000);
          const errText = tc.error ? clipText(scrubSecrets(String(tc.error)), 4000) : undefined;

          let command: string | undefined;
          let exitCode: number | undefined;
          let stdout: string | undefined;
          let stderr: string | undefined;
          let readTarget: string | undefined;
          let readRange: string | undefined;
          let readSnippet: string | undefined;
          const fileChanges: FileChange[] = [];

          if (kind === 'command') {
            command = scrubSecrets(String(args.command ?? args.cmd ?? ''));
            const failed = status === 'error' || status === 'failed' || Boolean(errText);
            exitCode = typeof tc.exitCode === 'number' ? tc.exitCode : failed ? 1 : 0;
            if (failed) {
              stderr = errText || resultText;
            } else {
              stdout = resultText;
            }
          } else if (kind === 'edit') {
            const fp = String(args.file_path ?? args.path ?? args.absolute_path ?? 'unknown');
            fileChanges.push(
              buildFileChange(
                fp,
                typeof args.old_string === 'string' ? args.old_string : undefined,
                typeof args.new_string === 'string'
                  ? args.new_string
                  : typeof args.content === 'string'
                  ? args.content
                  : undefined,
                typeof args.diff === 'string' ? args.diff : undefined
              )
            );
          } else if (kind === 'read') {
            readTarget = normalizePath(String(args.absolute_path ?? args.file_path ?? args.path ?? args.pattern ?? ''));
            const offset = args.offset ?? args.start_line;
            const limit = args.limit ?? args.end_line;
            if (offset !== undefined || limit !== undefined) {
              readRange = `${offset ?? 1}-${limit ?? ''}`;
            }
            readSnippet = resultText?.slice(0, 2000);
          }

          const stepMessages: StepMessage[] = [
            ...(i === 0 ? baseMessages : []),
            {
              role: 'assistant',
              toolName,
              content: clipText(scrubSecrets(JSON.stringify(args)), 2000) ?? ''
            }
          ];
          if (stderr || stdout || resultText) {
            stepMessages.push({
              role: 'tool',
              toolName,
              content: stderr || stdout || resultText || ''
            });
          }

          steps.push({
            index: steps.length,
            timestamp: ts,
            kind,
            toolName,
            thought: i === 0 ? thought : undefined,
            response: i === 0 ? response : undefined,
            command,
            exitCode,
            stdout,
            stderr,
            readTarget,
            readRange,
            readSnippet,
            fileChanges,
            messages: stepMessages,
            model,
            inputTokens: i === 0 ? inputTokens : 0,
            cacheReadTokens: i === 0 ? cacheReadTokens : 0,
            outputTokens: i === 0 ? outputTokens : 0,
            costUsd: i === 0 ? costUsd : 0,
            contextPercent,
            durationMs: i === 0 ? durationMs : 0,
            flags: []
          });
        }
      }
    }

    const finalWorkspace = deriveGeminiWorkspace(meta.sourcePath, workspaceName || undefined);
    return finalizeSession(
      meta,
      'gemini',
      'Gemini CLI',
      finalWorkspace,
      steps,
      deriveChatTitle(firstUserPrompt, finalWorkspace)
    );
  }
};
