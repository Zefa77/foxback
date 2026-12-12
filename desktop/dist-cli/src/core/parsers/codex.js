"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.codexPlugin = void 0;
const scrubber_1 = require("../privacy/scrubber");
const pricing_1 = require("./pricing");
const helpers_1 = require("./helpers");
exports.codexPlugin = {
    id: 'codex',
    label: 'Codex CLI',
    shortLabel: 'Codex',
    accentColor: '#38bdf8',
    defaultGlob: '**/*.jsonl',
    defaultBaseDir: (homeDir) => (0, helpers_1.joinPath)(homeDir, '.codex', 'sessions'),
    canParse: (sourcePath, sampleLine) => {
        const norm = (0, scrubber_1.normalizePath)(sourcePath).toLowerCase();
        if (norm.includes('/.codex/sessions/'))
            return true;
        return sampleLine.includes('"ordinal"') && sampleLine.includes('"payload"');
    },
    parseJsonl: (raw, meta) => {
        const lines = (0, helpers_1.parseJsonlLines)(raw);
        const steps = [];
        let workspaceName = meta.workspaceName || '';
        let firstUserPrompt;
        let prevTs = 0;
        for (const rec of lines) {
            const ts = typeof rec.timestamp === 'string' ? rec.timestamp : new Date().toISOString();
            const tsMs = Date.parse(ts) || prevTs;
            const durationMs = prevTs > 0 && tsMs >= prevTs ? tsMs - prevTs : 1500;
            prevTs = tsMs;
            const type = String(rec.type ?? 'event').toLowerCase();
            const payload = rec.payload ?? {};
            const metadata = rec.metadata ?? {};
            if (!workspaceName && typeof metadata.workspace === 'string' && metadata.workspace) {
                workspaceName = metadata.workspace;
            }
            if (type === 'user_message' || type === 'user_input' || payload.role === 'user') {
                const rawPrompt = typeof payload.text === 'string'
                    ? payload.text
                    : typeof payload.message === 'string'
                        ? payload.message
                        : typeof payload.content === 'string'
                            ? payload.content
                            : '';
                const cleaned = (0, helpers_1.cleanUserPrompt)(rawPrompt);
                if (cleaned) {
                    if (!firstUserPrompt)
                        firstUserPrompt = cleaned;
                    steps.push({
                        index: steps.length,
                        timestamp: ts,
                        kind: 'user',
                        toolName: 'You asked',
                        response: (0, helpers_1.clipText)(cleaned, 4000),
                        fileChanges: [],
                        messages: [{ role: 'user', content: (0, helpers_1.clipText)(cleaned, 2000) ?? '' }],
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
            const model = typeof metadata.model === 'string'
                ? metadata.model
                : typeof payload.model === 'string'
                    ? payload.model
                    : undefined;
            const inputTokens = Number(metadata.input_tokens ?? payload.input_tokens ?? 0) || 0;
            const cacheReadTokens = Number(metadata.cache_read_tokens ?? payload.cache_read_tokens ?? 0) || 0;
            const outputTokens = Number(metadata.output_tokens ?? payload.output_tokens ?? 0) || 0;
            const costUsd = (0, pricing_1.estimateCostUsd)(model, inputTokens, cacheReadTokens, outputTokens);
            const contextPercent = (0, pricing_1.estimateContextPercent)(model, inputTokens + cacheReadTokens);
            let kind = 'thinking';
            let toolName = String(rec.type ?? 'Step');
            let command;
            let exitCode;
            let stdout;
            let stderr;
            let readTarget;
            let readRange;
            let readSnippet;
            const fileChanges = [];
            if (type.includes('command') || type.includes('exec') || type.includes('shell')) {
                kind = 'command';
                toolName = 'Shell';
                command = (0, scrubber_1.scrubSecrets)(String(payload.command ?? payload.cmd ?? ''));
                exitCode = typeof payload.exit_code === 'number' ? payload.exit_code : 0;
                stdout = payload.stdout ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(String(payload.stdout)), 4000) : undefined;
                stderr = payload.stderr ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(String(payload.stderr)), 4000) : undefined;
            }
            else if (type.includes('patch') || type.includes('edit') || type.includes('write')) {
                kind = 'edit';
                toolName = 'Apply Patch';
                const fp = String(payload.path ?? payload.file_path ?? 'unknown');
                fileChanges.push((0, helpers_1.buildFileChange)(fp, typeof payload.before === 'string' ? payload.before : undefined, typeof payload.after === 'string' ? payload.after : undefined, typeof payload.diff === 'string' ? payload.diff : undefined));
            }
            else if (type.includes('read') || type.includes('search')) {
                kind = 'read';
                toolName = 'Read File';
                readTarget = (0, scrubber_1.normalizePath)(String(payload.path ?? payload.query ?? ''));
                const start = payload.start_line ?? payload.offset;
                const end = payload.end_line ?? payload.limit;
                if (start !== undefined || end !== undefined) {
                    readRange = `${start ?? 1}-${end ?? ''}`;
                }
                readSnippet = payload.content ? (0, scrubber_1.scrubSecrets)(String(payload.content)).slice(0, 2000) : undefined;
            }
            const thought = typeof payload.thought === 'string'
                ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(payload.thought), 3000)
                : typeof payload.reasoning === 'string'
                    ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(payload.reasoning), 3000)
                    : undefined;
            const response = typeof payload.text === 'string'
                ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(payload.text), 4000)
                : typeof payload.message === 'string'
                    ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(payload.message), 4000)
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
                        content: (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(command || response || thought || toolName), 2000) ?? ''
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
        const ws = workspaceName || (0, helpers_1.deriveWorkspaceName)(meta.sourcePath, 'codex-session');
        const title = (0, helpers_1.deriveChatTitle)(firstUserPrompt, ws);
        return (0, helpers_1.finalizeSession)(meta, 'codex', 'Codex CLI', ws, steps, title);
    }
};
