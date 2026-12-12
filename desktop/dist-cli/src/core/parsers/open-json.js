"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseOpenJson = parseOpenJson;
const scrubber_1 = require("../privacy/scrubber");
const pricing_1 = require("./pricing");
const helpers_1 = require("./helpers");
function parseOpenJson(raw, meta) {
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        return (0, helpers_1.finalizeSession)(meta, 'custom', 'Open JSON', meta.workspaceName || (0, helpers_1.deriveWorkspaceName)(meta.sourcePath), []);
    }
    const root = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed
        : { steps: Array.isArray(parsed) ? parsed : [] });
    const rawSteps = Array.isArray(root.steps) ? root.steps : [];
    const steps = rawSteps.map((s, idx) => {
        const toolName = String(s.toolName ?? s.tool ?? s.type ?? 'Step');
        const lower = toolName.toLowerCase();
        let kind = 'thinking';
        if (s.before !== undefined || s.after !== undefined || s.diff !== undefined || lower.includes('edit') || lower.includes('write')) {
            kind = 'edit';
        }
        else if (s.command !== undefined || lower.includes('bash') || lower.includes('command')) {
            kind = 'command';
        }
        else if (lower.includes('read') || lower.includes('search')) {
            kind = 'read';
        }
        const model = typeof s.model === 'string' ? s.model : undefined;
        const inputTokens = Number(s.inputTokens ?? s.input_tokens ?? 0) || 0;
        const cacheReadTokens = Number(s.cacheReadTokens ?? s.cache_read_tokens ?? 0) || 0;
        const outputTokens = Number(s.outputTokens ?? s.output_tokens ?? 0) || 0;
        const costUsd = typeof s.costUsd === 'number' && Number.isFinite(s.costUsd)
            ? s.costUsd
            : (0, pricing_1.estimateCostUsd)(model, inputTokens, cacheReadTokens, outputTokens);
        const contextPercent = typeof s.contextPercent === 'number' && Number.isFinite(s.contextPercent)
            ? s.contextPercent
            : (0, pricing_1.estimateContextPercent)(model, inputTokens + cacheReadTokens);
        const fileChanges = kind === 'edit'
            ? [
                (0, helpers_1.buildFileChange)(String(s.path ?? s.file_path ?? 'unknown'), typeof s.before === 'string' ? s.before : undefined, typeof s.after === 'string' ? s.after : undefined, typeof s.diff === 'string' ? s.diff : undefined)
            ]
            : [];
        return {
            index: idx,
            timestamp: typeof s.timestamp === 'string' ? s.timestamp : new Date().toISOString(),
            kind,
            toolName,
            thought: typeof s.thought === 'string' ? (0, scrubber_1.scrubSecrets)(s.thought) : undefined,
            response: typeof s.response === 'string' ? (0, scrubber_1.scrubSecrets)(s.response) : undefined,
            command: typeof s.command === 'string' ? (0, scrubber_1.scrubSecrets)(s.command) : undefined,
            exitCode: typeof s.exitCode === 'number' ? s.exitCode : undefined,
            stdout: typeof s.stdout === 'string' ? (0, scrubber_1.scrubSecrets)(s.stdout) : undefined,
            stderr: typeof s.stderr === 'string' ? (0, scrubber_1.scrubSecrets)(s.stderr) : undefined,
            readTarget: kind === 'read' && typeof s.path === 'string' ? (0, scrubber_1.normalizePath)(s.path) : undefined,
            readSnippet: typeof s.snippet === 'string' ? (0, scrubber_1.scrubSecrets)(s.snippet) : undefined,
            fileChanges,
            messages: [
                {
                    role: 'assistant',
                    toolName,
                    content: (0, scrubber_1.scrubSecrets)(String(s.response ?? s.thought ?? s.command ?? ''))
                }
            ],
            model,
            inputTokens,
            cacheReadTokens,
            outputTokens,
            costUsd,
            contextPercent,
            durationMs: Number(s.durationMs ?? 1000) || 1000,
            flags: []
        };
    });
    const ws = (typeof root.workspaceName === 'string' && root.workspaceName) ||
        meta.workspaceName ||
        (0, helpers_1.deriveWorkspaceName)(meta.sourcePath, 'imported-session');
    return (0, helpers_1.finalizeSession)(meta, 'custom', 'Open JSON', ws, steps);
}
