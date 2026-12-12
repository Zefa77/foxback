"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.antigravityPlugin = void 0;
const scrubber_1 = require("../privacy/scrubber");
const pricing_1 = require("./pricing");
const helpers_1 = require("./helpers");
function inferAntigravityKind(toolName) {
    const t = toolName.toLowerCase();
    if (t.includes('edit') || t.includes('write') || t.includes('replace'))
        return 'edit';
    if (t.includes('command') || t.includes('shell') || t.includes('terminal'))
        return 'command';
    if (t.includes('read') || t.includes('grep') || t.includes('find') || t.includes('list') || t.includes('search')) {
        return 'read';
    }
    return 'thinking';
}
exports.antigravityPlugin = {
    id: 'antigravity',
    label: 'Antigravity',
    shortLabel: 'Antigravity',
    accentColor: '#a78bfa',
    defaultGlob: '**/.system_generated/logs/transcript.jsonl',
    defaultBaseDir: (homeDir) => (0, helpers_1.joinPath)(homeDir, '.gemini', 'antigravity', 'brain'),
    canParse: (sourcePath, sampleLine) => {
        const norm = (0, scrubber_1.normalizePath)(sourcePath).toLowerCase();
        if (norm.includes('antigravity') || norm.endsWith('transcript.jsonl'))
            return true;
        return sampleLine.includes('"step_index"') && sampleLine.includes('"created_at"');
    },
    parseJsonl: (raw, meta) => {
        const lines = (0, helpers_1.parseJsonlLines)(raw);
        const steps = [];
        let prevTs = 0;
        let firstUserPrompt;
        for (const rec of lines) {
            const ts = typeof rec.created_at === 'string' ? rec.created_at : new Date().toISOString();
            const tsMs = Date.parse(ts) || prevTs;
            const durationMs = prevTs > 0 && tsMs >= prevTs ? tsMs - prevTs : 1200;
            prevTs = tsMs;
            const recType = String(rec.type ?? '').toUpperCase();
            const recSource = String(rec.source ?? '').toUpperCase();
            const rawContent = typeof rec.content === 'string' ? rec.content : undefined;
            const errText = typeof rec.error === 'string' ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(rec.error), 3000) : undefined;
            const status = typeof rec.status === 'string' ? rec.status.toLowerCase() : 'ok';
            // 1. Clean user prompts (strip <USER_REQUEST>, <ADDITIONAL_METADATA>, etc.)
            if (recType === 'USER_INPUT' || recSource === 'USER_EXPLICIT' || recSource === 'USER') {
                const cleanedPrompt = (0, helpers_1.cleanUserPrompt)(rawContent);
                if (!cleanedPrompt)
                    continue;
                if (!firstUserPrompt)
                    firstUserPrompt = cleanedPrompt;
                steps.push({
                    index: steps.length,
                    timestamp: ts,
                    kind: 'user',
                    toolName: 'You asked',
                    response: (0, helpers_1.clipText)(cleanedPrompt, 4000),
                    fileChanges: [],
                    messages: [{ role: 'user', content: (0, helpers_1.clipText)(cleanedPrompt, 2000) ?? '' }],
                    inputTokens: 0,
                    cacheReadTokens: 0,
                    outputTokens: 0,
                    costUsd: 0,
                    contextPercent: steps[steps.length - 1]?.contextPercent ?? 0,
                    durationMs: 0,
                    flags: []
                });
                continue;
            }
            // 2. Skip raw GENERIC tool-result blobs as standalone steps; attach output to previous tool step if helpful
            if (recType === 'GENERIC') {
                const cleanedBlob = rawContent ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(rawContent), 3000) : undefined;
                if (cleanedBlob) {
                    // Find the most recent unresolved command/read step (handles parallel tool_calls in one turn)
                    let targetStep;
                    for (let si = steps.length - 1; si >= 0; si--) {
                        const candidate = steps[si];
                        if (candidate.kind === 'user')
                            break;
                        if (candidate.kind === 'command' && !candidate.stdout && !candidate.stderr) {
                            targetStep = candidate;
                        }
                        else if (candidate.kind === 'read' && !candidate.readSnippet && !targetStep) {
                            targetStep = candidate;
                            break;
                        }
                    }
                    const prev = targetStep ?? steps[steps.length - 1];
                    if (prev?.kind === 'command' && !prev.stdout && !prev.stderr) {
                        const exitMatch = cleanedBlob.match(/Command exited with code (-?\d+)/i);
                        const parsedExit = exitMatch ? Number(exitMatch[1]) : undefined;
                        if (status === 'error' || Boolean(errText) || (parsedExit !== undefined && parsedExit !== 0)) {
                            prev.exitCode = parsedExit && parsedExit !== 0 ? parsedExit : 1;
                            prev.stderr = [errText, cleanedBlob].filter(Boolean).join('\n');
                        }
                        else {
                            prev.exitCode = parsedExit ?? 0;
                            prev.stdout = cleanedBlob;
                        }
                    }
                    else if (prev?.kind === 'read' && !prev.readSnippet) {
                        prev.readSnippet = cleanedBlob.slice(0, 2000);
                    }
                }
                continue;
            }
            const model = typeof rec.model === 'string' ? rec.model : undefined;
            const inputTokens = Number(rec.input_tokens ?? 0) || 0;
            const cacheReadTokens = Number(rec.cache_read_tokens ?? 0) || 0;
            const outputTokens = Number(rec.output_tokens ?? 0) || 0;
            const costUsd = (0, pricing_1.estimateCostUsd)(model, inputTokens, cacheReadTokens, outputTokens);
            const contextPercent = (0, pricing_1.estimateContextPercent)(model, inputTokens + cacheReadTokens);
            const thought = typeof rec.thinking === 'string' ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(rec.thinking), 3000) : undefined;
            const content = rawContent ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(rawContent), 4000) : undefined;
            const toolCalls = Array.isArray(rec.tool_calls)
                ? rec.tool_calls
                : [];
            if (toolCalls.length === 0) {
                // Skip empty internal planner/status records with no visible text or thought
                if (!content && !thought && !errText)
                    continue;
                steps.push({
                    index: steps.length,
                    timestamp: ts,
                    kind: 'thinking',
                    toolName: 'Response',
                    thought,
                    response: content || errText,
                    fileChanges: [],
                    messages: [
                        {
                            role: 'assistant',
                            content: (0, helpers_1.clipText)(content || thought || errText || '', 2000) ?? ''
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
                continue;
            }
            const divisor = toolCalls.length;
            const perToolCost = Number((costUsd / divisor).toFixed(4));
            for (let ti = 0; ti < toolCalls.length; ti++) {
                const tc = toolCalls[ti];
                const toolName = typeof tc.name === 'string' ? tc.name : String(rec.type ?? 'Response');
                const args = tc.args ?? {};
                const kind = inferAntigravityKind(toolName);
                const fileChanges = [];
                let command;
                let exitCode;
                let stdout;
                let stderr;
                let readTarget;
                let readRange;
                let readSnippet;
                if (kind === 'edit') {
                    const fp = (0, helpers_1.unquoteArg)(args.Path ?? args.path ?? args.TargetFile ?? 'unknown') || 'unknown';
                    const targetArg = args.Target !== undefined ? (0, helpers_1.unquoteArg)(args.Target) : undefined;
                    const replacementArg = args.Replacement !== undefined
                        ? (0, helpers_1.unquoteArg)(args.Replacement)
                        : args.Content !== undefined
                            ? (0, helpers_1.unquoteArg)(args.Content)
                            : undefined;
                    fileChanges.push((0, helpers_1.buildFileChange)(fp, targetArg, replacementArg));
                }
                else if (kind === 'command') {
                    command = (0, scrubber_1.scrubSecrets)((0, helpers_1.unquoteArg)(args.CommandLine ?? args.command ?? ''));
                    const isErr = status === 'error' || Boolean(errText);
                    exitCode = isErr ? 1 : 0;
                    if (isErr) {
                        stderr = [errText, content].filter(Boolean).join('\n');
                    }
                    else {
                        stdout = content;
                    }
                }
                else if (kind === 'read') {
                    readTarget = (0, scrubber_1.normalizePath)((0, helpers_1.unquoteArg)(args.Path ?? args.path ?? args.Query ?? ''));
                    const start = args.StartLine ?? args.start_line ?? args.Offset ?? args.offset;
                    const end = args.EndLine ?? args.end_line ?? args.Limit ?? args.limit;
                    if (start !== undefined || end !== undefined) {
                        readRange = `${start ?? 1}-${end ?? ''}`;
                    }
                    readSnippet = content ? content.slice(0, 2000) : undefined;
                }
                steps.push({
                    index: steps.length,
                    timestamp: ts,
                    kind,
                    toolName,
                    thought: ti === 0 ? thought : undefined,
                    response: kind === 'thinking' ? content : undefined,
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
                            content: (0, helpers_1.clipText)(content || thought || toolName, 2000) ?? ''
                        }
                    ],
                    model,
                    inputTokens: Math.round(inputTokens / divisor),
                    cacheReadTokens: Math.round(cacheReadTokens / divisor),
                    outputTokens: Math.round(outputTokens / divisor),
                    costUsd: perToolCost,
                    contextPercent,
                    durationMs: ti === 0 ? durationMs : 0,
                    flags: []
                });
            }
        }
        // Extract conversation id from .../brain/<conv-id>/.system_generated/logs/transcript.jsonl
        const norm = (0, scrubber_1.normalizePath)(meta.sourcePath);
        const brainMatch = norm.match(/\/brain\/([^/]+)\//);
        const ws = meta.workspaceName ||
            (brainMatch ? `agy-${brainMatch[1].slice(0, 8)}` : (0, helpers_1.deriveWorkspaceName)(meta.sourcePath, 'antigravity'));
        const title = (0, helpers_1.deriveChatTitle)(firstUserPrompt, ws);
        return (0, helpers_1.finalizeSession)(meta, 'antigravity', 'Antigravity', ws, steps, title);
    }
};
