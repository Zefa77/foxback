import { AgentPlugin, FileChange, Step, StepKind } from '../types';
import { normalizePath, scrubSecrets } from '../privacy/scrubber';
import { estimateContextPercent, estimateCostUsd } from './pricing';
import { buildFileChange, cleanUserPrompt, clipText, deriveChatTitle, deriveWorkspaceName, finalizeSession, joinPath, parseJsonlLines } from './helpers';

export const codexPlugin: AgentPlugin = {
  id: 'codex',
  label: 'Codex CLI',
  shortLabel: 'Codex',
  accentColor: '#38bdf8',
  defaultGlob: '**/*.jsonl',
  defaultBaseDir: (homeDir: string) => joinPath(homeDir, '.codex', 'sessions'),
  canParse: (sourcePath: string, sampleLine: string) => {
    const norm = normalizePath(sourcePath).toLowerCase();
    if (norm.includes('/.codex/sessions/')) return true;
    return sampleLine.includes('"ordinal"') && sampleLine.includes('"payload"');
  },
  parseJsonl: (raw, meta) => {
    const lines = parseJsonlLines(raw);
    const steps: Step[] = [];
    let workspaceName = meta.workspaceName || '';
    let firstUserPrompt: string | undefined;
    let prevTs = 0;

    for (const rec of lines) {
      const ts = typeof rec.timestamp === 'string' ? rec.timestamp : new Date().toISOString();
      const tsMs = Date.parse(ts) || prevTs;
      const durationMs = prevTs > 0 && tsMs >= prevTs ? tsMs - prevTs : 1500;
      prevTs = tsMs;

      const type = String(rec.type ?? 'event').toLowerCase();
      const payload = (rec.payload as Record<string, unknown> | undefined) ?? {};
      const metadata = (rec.metadata as Record<string, unknown> | undefined) ?? {};

      if (!workspaceName && typeof metadata.workspace === 'string' && metadata.workspace) {
        workspaceName = metadata.workspace;
      }

      if (type === 'user_message' || type === 'user_input' || payload.role === 'user') {
        const rawPrompt =
          typeof payload.text === 'string'
            ? payload.text
            : typeof payload.message === 'string'
            ? payload.message
            : typeof payload.content === 'string'
            ? payload.content
            : '';
        const cleaned = cleanUserPrompt(rawPrompt);
        if (cleaned) {
          if (!firstUserPrompt) firstUserPrompt = cleaned;
          steps.push({
            index: steps.length,
            timestamp: ts,
            kind: 'user',
            toolName: 'You asked',
            response: clipText(cleaned, 4000),
            fileChanges: [],
            messages: [{ role: 'user', content: clipText(cleaned, 2000) ?? '' }],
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

      const model =
        typeof metadata.model === 'string'
          ? metadata.model
          : typeof payload.model === 'string'
          ? payload.model
          : undefined;
      const inputTokens = Number(metadata.input_tokens ?? payload.input_tokens ?? 0) || 0;
      const cacheReadTokens = Number(metadata.cache_read_tokens ?? payload.cache_read_tokens ?? 0) || 0;
      const outputTokens = Number(metadata.output_tokens ?? payload.output_tokens ?? 0) || 0;
      const costUsd = estimateCostUsd(model, inputTokens, cacheReadTokens, outputTokens);
      const contextPercent = estimateContextPercent(model, inputTokens + cacheReadTokens);

      let kind: StepKind = 'thinking';
      let toolName = String(rec.type ?? 'Step');
      let command: string | undefined;
      let exitCode: number | undefined;
      let stdout: string | undefined;
      let stderr: string | undefined;
      let readTarget: string | undefined;
      let readRange: string | undefined;
      let readSnippet: string | undefined;
      const fileChanges: FileChange[] = [];

      if (type.includes('command') || type.includes('exec') || type.includes('shell')) {
        kind = 'command';
        toolName = 'Shell';
        command = scrubSecrets(String(payload.command ?? payload.cmd ?? ''));
        exitCode = typeof payload.exit_code === 'number' ? payload.exit_code : 0;
        stdout = payload.stdout ? clipText(scrubSecrets(String(payload.stdout)), 4000) : undefined;
        stderr = payload.stderr ? clipText(scrubSecrets(String(payload.stderr)), 4000) : undefined;
      } else if (type.includes('patch') || type.includes('edit') || type.includes('write')) {
        kind = 'edit';
        toolName = 'Apply Patch';
        const fp = String(payload.path ?? payload.file_path ?? 'unknown');
        fileChanges.push(
          buildFileChange(
            fp,
            typeof payload.before === 'string' ? payload.before : undefined,
            typeof payload.after === 'string' ? payload.after : undefined,
            typeof payload.diff === 'string' ? payload.diff : undefined
          )
        );
      } else if (type.includes('read') || type.includes('search')) {
        kind = 'read';
        toolName = 'Read File';
        readTarget = normalizePath(String(payload.path ?? payload.query ?? ''));
        const start = payload.start_line ?? payload.offset;
        const end = payload.end_line ?? payload.limit;
        if (start !== undefined || end !== undefined) {
          readRange = `${start ?? 1}-${end ?? ''}`;
        }
        readSnippet = payload.content ? scrubSecrets(String(payload.content)).slice(0, 2000) : undefined;
      }

      const thought =
        typeof payload.thought === 'string'
          ? clipText(scrubSecrets(payload.thought), 3000)
          : typeof payload.reasoning === 'string'
          ? clipText(scrubSecrets(payload.reasoning), 3000)
          : undefined;
      const response =
        typeof payload.text === 'string'
          ? clipText(scrubSecrets(payload.text), 4000)
          : typeof payload.message === 'string'
          ? clipText(scrubSecrets(payload.message), 4000)
          : undefined;

      steps.push({
        index: steps.length,
        timestamp: ts,
        kind,
        toolName,
        thought,
        response,
        command,
        exitCode,
        stdout,
        stderr,
        readTarget,
        readRange,
        readSnippet,
        fileChanges,
        messages: [
          {
            role: 'assistant',
            toolName,
            content: clipText(scrubSecrets(command || response || thought || toolName), 2000) ?? ''
          }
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

    const ws = workspaceName || deriveWorkspaceName(meta.sourcePath, 'codex-session');
    const title = deriveChatTitle(firstUserPrompt, ws);
    return finalizeSession(meta, 'codex', 'Codex CLI', ws, steps, title);
  }
};
