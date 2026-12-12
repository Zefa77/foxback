"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.claudePlugin = void 0;
const scrubber_1 = require("../privacy/scrubber");
const pricing_1 = require("./pricing");
const helpers_1 = require("./helpers");
function inferStepKind(toolName) {
    const t = toolName.toLowerCase();
    if (t.includes('edit') || t.includes('write') || t.includes('patch') || t.includes('multiedit'))
        return 'edit';
    if (t.includes('bash') || t.includes('command') || t.includes('shell') || t.includes('exec'))
        return 'command';
    if (t.includes('read') || t.includes('grep') || t.includes('glob') || t.includes('search') || t.includes('ls'))
        return 'read';
    return 'thinking';
}
exports.claudePlugin = {
    id: 'claude',
    label: 'Claude Code',
    shortLabel: 'Claude',
    accentColor: '#f97316',
    defaultGlob: '**/*.jsonl',
    defaultBaseDir: (homeDir) => (0, helpers_1.joinPath)(homeDir, '.claude', 'projects'),
    canParse: (sourcePath, sampleLine) => {
        const norm = (0, scrubber_1.normalizePath)(sourcePath).toLowerCase();
        if (norm.includes('/.claude/projects/'))
            return true;
        return sampleLine.includes('"tool_use"') || sampleLine.includes('"claude-');
    },
    parseJsonl: (raw, meta) => {
        const lines = (0, helpers_1.parseJsonlLines)(raw);
        const steps = [];
        const pendingToolMap = new Map();
        let lastUserPrompt = '';
        let firstUserPrompt = '';
        let prevTimestampMs = 0;
        for (const rec of lines) {
            const ts = typeof rec.timestamp === 'string' ? rec.timestamp : new Date().toISOString();
            const tsMs = Date.parse(ts) || prevTimestampMs;
            const durationMs = prevTimestampMs > 0 && tsMs >= prevTimestampMs ? tsMs - prevTimestampMs : 1200;
            prevTimestampMs = tsMs;
            const msg = rec.message ?? rec;
            const role = typeof msg.role === 'string' ? msg.role : String(rec.type || '');
            const content = msg.content;
            if (role === 'user') {
                if (typeof content === 'string') {
                    lastUserPrompt = (0, helpers_1.cleanUserPrompt)(content);
                    if (!firstUserPrompt && lastUserPrompt)
                        firstUserPrompt = lastUserPrompt;
                }
                else if (Array.isArray(content)) {
                    for (const block of content) {
                        if (!block || typeof block !== 'object')
                            continue;
                        const b = block;
                        if (b.type === 'tool_result' && typeof b.tool_use_id === 'string') {
                            const targetStep = pendingToolMap.get(b.tool_use_id);
                            const resultText = (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(typeof b.content === 'string' ? b.content : JSON.stringify(b.content ?? '')), 4000) ?? '';
                            if (targetStep) {
                                if (b.is_error) {
                                    targetStep.exitCode = 1;
                                    targetStep.stderr = resultText;
                                }
                                else {
                                    if (targetStep.kind === 'command') {
                                        targetStep.exitCode = 0;
                                        targetStep.stdout = resultText;
                                    }
                                    else if (targetStep.kind === 'read' && !targetStep.readSnippet) {
                                        targetStep.readSnippet = resultText.slice(0, 2000);
                                    }
                                }
                                targetStep.messages.push({
                                    role: 'tool',
                                    toolName: targetStep.toolName,
                                    content: resultText
                                });
                            }
                        }
                        else if (b.type === 'text' && typeof b.text === 'string') {
                            lastUserPrompt = (0, helpers_1.cleanUserPrompt)(b.text);
                            if (!firstUserPrompt && lastUserPrompt)
                                firstUserPrompt = lastUserPrompt;
                        }
                    }
                }
                continue;
            }
            if (role === 'assistant') {
                const model = typeof msg.model === 'string' ? msg.model : undefined;
                const usage = msg.usage ?? {};
                const inputTokens = Number(usage.input_tokens ?? 0) || 0;
                const cacheReadTokens = Number(usage.cache_read_input_tokens ?? usage.cache_read_tokens ?? 0) || 0;
                const outputTokens = Number(usage.output_tokens ?? 0) || 0;
                const costUsd = (0, pricing_1.estimateCostUsd)(model, inputTokens, cacheReadTokens, outputTokens);
                const contextPercent = (0, pricing_1.estimateContextPercent)(model, inputTokens + cacheReadTokens);
                let thought = '';
                let responseText = '';
                const toolBlocks = [];
                if (typeof content === 'string') {
                    responseText = (0, scrubber_1.scrubSecrets)(content);
                }
                else if (Array.isArray(content)) {
                    for (const block of content) {
                        if (!block || typeof block !== 'object')
                            continue;
                        const b = block;
                        if (b.type === 'thinking' && typeof b.thinking === 'string') {
                            thought += (thought ? '\n' : '') + (0, scrubber_1.scrubSecrets)(b.thinking);
                        }
                        else if (b.type === 'text' && typeof b.text === 'string') {
                            responseText += (responseText ? '\n' : '') + (0, scrubber_1.scrubSecrets)(b.text);
                        }
                        else if (b.type === 'tool_use') {
                            toolBlocks.push(b);
                        }
                    }
                }
                const baseMessages = [];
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
                }
                else {
                    const perToolCost = Number((costUsd / toolBlocks.length).toFixed(4));
                    for (const tb of toolBlocks) {
                        const toolName = typeof tb.name === 'string' ? tb.name : 'Tool';
                        const input = tb.input ?? {};
                        const kind = inferStepKind(toolName);
                        const fileChanges = [];
                        let command;
                        let readTarget;
                        let readRange;
                        if (kind === 'edit') {
                            const fp = String(input.file_path ?? input.path ?? input.target_file ?? 'unknown');
                            const before = typeof input.old_string === 'string' ? input.old_string : undefined;
                            const after = typeof input.new_string === 'string'
                                ? input.new_string
                                : typeof input.content === 'string'
                                    ? input.content
                                    : undefined;
                            fileChanges.push((0, helpers_1.buildFileChange)(fp, before, after));
                        }
                        else if (kind === 'command') {
                            command = (0, scrubber_1.scrubSecrets)(String(input.command ?? input.cmd ?? ''));
                        }
                        else if (kind === 'read') {
                            readTarget = (0, scrubber_1.normalizePath)(String(input.file_path ?? input.path ?? input.pattern ?? ''));
                            const start = input.start_line ?? input.offset;
                            const end = input.end_line ?? input.limit;
                            if (start !== undefined || end !== undefined) {
                                readRange = `${start ?? 1}-${end ?? ''}`;
                            }
                        }
                        const step = {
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
                                    content: (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(JSON.stringify(input)), 2000) ?? ''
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
        const ws = meta.workspaceName || (0, helpers_1.deriveWorkspaceName)(meta.sourcePath, 'claude-session');
        const title = (0, helpers_1.deriveChatTitle)(firstUserPrompt, ws);
        return (0, helpers_1.finalizeSession)(meta, 'claude', 'Claude Code', ws, steps, title);
    }
};
