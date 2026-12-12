"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.geminiPlugin = void 0;
const scrubber_1 = require("../privacy/scrubber");
const pricing_1 = require("./pricing");
const helpers_1 = require("./helpers");
function inferGeminiStepKind(toolName) {
    const t = toolName.toLowerCase();
    if (t.includes('write') || t.includes('edit') || t.includes('replace') || t.includes('patch'))
        return 'edit';
    if (t.includes('shell') || t.includes('command') || t.includes('bash') || t.includes('exec'))
        return 'command';
    if (t.includes('read') || t.includes('grep') || t.includes('glob') || t.includes('search') || t.includes('list') || t.includes('find')) {
        return 'read';
    }
    return 'thinking';
}
function extractText(val) {
    if (typeof val === 'string')
        return val;
    if (Array.isArray(val)) {
        return val
            .map((item) => {
            if (typeof item === 'string')
                return item;
            if (item && typeof item === 'object') {
                const o = item;
                if (typeof o.text === 'string')
                    return o.text;
                if (typeof o.content === 'string')
                    return o.content;
            }
            return '';
        })
            .filter(Boolean)
            .join('\n');
    }
    if (val && typeof val === 'object') {
        const o = val;
        if (typeof o.text === 'string')
            return o.text;
        if (typeof o.output === 'string')
            return o.output;
        if (typeof o.content === 'string')
            return o.content;
    }
    return '';
}
function deriveGeminiWorkspace(sourcePath, fallback) {
    if (fallback)
        return fallback;
    const norm = (0, scrubber_1.normalizePath)(sourcePath);
    const match = norm.match(/\/\.gemini\/tmp\/([^/]+)\/chats\//i);
    if (match && match[1] && !/^[a-f0-9]{16,}$/i.test(match[1])) {
        return match[1];
    }
    return (0, helpers_1.deriveWorkspaceName)(sourcePath, 'Gemini CLI');
}
exports.geminiPlugin = {
    id: 'gemini',
    label: 'Gemini CLI',
    shortLabel: 'Gemini',
    accentColor: '#4285f4',
    defaultGlob: '**/chats/*.jsonl',
    defaultBaseDir: (homeDir) => (0, helpers_1.joinPath)(homeDir, '.gemini', 'tmp'),
    canParse: (sourcePath, sampleLine) => {
        const norm = (0, scrubber_1.normalizePath)(sourcePath).toLowerCase();
        if (norm.includes('/.gemini/tmp/') && norm.includes('/chats/'))
            return true;
        return sampleLine.includes('"session_metadata"') && /gemini/i.test(sampleLine);
    },
    parseJsonl: (raw, meta) => {
        const trimmed = raw.trim();
        let records = [];
        // Support both modern Gemini CLI JSONL and legacy single-object JSON session files
        if (trimmed.startsWith('{') && !trimmed.includes('\n')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed.messages)) {
                    records = parsed.messages.filter((m) => Boolean(m && typeof m === 'object'));
                }
                else {
                    records = [parsed];
                }
            }
            catch {
                records = (0, helpers_1.parseJsonlLines)(raw);
            }
        }
        else {
            records = (0, helpers_1.parseJsonlLines)(raw);
            if (records.length === 1 && Array.isArray(records[0].messages)) {
                records = records[0].messages.filter((m) => Boolean(m && typeof m === 'object'));
            }
        }
        const steps = [];
        let workspaceName = meta.workspaceName || '';
        let defaultModel;
        let firstUserPrompt;
        let lastUserPrompt = '';
        let prevTs = 0;
        for (const rec of records) {
            const type = String(rec.type ?? rec.role ?? '').toLowerCase();
            if (type === 'session_metadata' || type === 'metadata') {
                if (!workspaceName && typeof rec.projectName === 'string' && rec.projectName) {
                    workspaceName = rec.projectName;
                }
                else if (!workspaceName && typeof rec.workspace === 'string' && rec.workspace) {
                    workspaceName = rec.workspace;
                }
                if (typeof rec.model === 'string' && rec.model) {
                    defaultModel = rec.model;
                }
                continue;
            }
            const ts = typeof rec.timestamp === 'string'
                ? rec.timestamp
                : typeof rec.createdAt === 'string'
                    ? rec.createdAt
                    : new Date().toISOString();
            const tsMs = Date.parse(ts) || prevTs;
            const durationMs = prevTs > 0 && tsMs >= prevTs ? tsMs - prevTs : 1200;
            prevTs = tsMs;
            if (type === 'user' || type === 'user_input') {
                const prompt = (0, helpers_1.cleanUserPrompt)(extractText(rec.content ?? rec.text ?? rec.parts));
                if (prompt) {
                    lastUserPrompt = prompt;
                    if (!firstUserPrompt)
                        firstUserPrompt = prompt;
                    steps.push({
                        index: steps.length,
                        timestamp: ts,
                        kind: 'user',
                        toolName: 'You asked',
                        response: (0, helpers_1.clipText)(prompt, 4000),
                        fileChanges: [],
                        messages: [{ role: 'user', content: (0, helpers_1.clipText)(prompt, 2000) ?? '' }],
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
                const tokens = rec.tokens ?? rec.usage ?? {};
                const inputTokens = Number(tokens.input ?? tokens.input_tokens ?? tokens.promptTokenCount ?? 0) || 0;
                const cacheReadTokens = Number(tokens.cached ?? tokens.cache_read_tokens ?? tokens.cache_read_input_tokens ?? 0) || 0;
                const outputTokens = Number(tokens.output ?? tokens.output_tokens ?? tokens.candidatesTokenCount ?? 0) || 0;
                const costUsd = (0, pricing_1.estimateCostUsd)(model, inputTokens, cacheReadTokens, outputTokens);
                const contextPercent = (0, pricing_1.estimateContextPercent)(model, inputTokens + cacheReadTokens);
                const thoughtRaw = extractText(rec.thoughts ?? rec.thinking);
                const thought = thoughtRaw ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(thoughtRaw), 2500) : undefined;
                const responseRaw = extractText(rec.content ?? rec.text ?? rec.parts);
                const response = responseRaw ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(responseRaw), 4000) : undefined;
                const toolCalls = Array.isArray(rec.toolCalls)
                    ? rec.toolCalls
                    : Array.isArray(rec.tool_calls)
                        ? rec.tool_calls
                        : [];
                const baseMessages = [];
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
                    const args = tc.args ?? tc.input ?? {};
                    const kind = inferGeminiStepKind(toolName);
                    const status = String(tc.status ?? '').toLowerCase();
                    const resultText = (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(extractText(tc.result ?? tc.output ?? tc.response)), 4000);
                    const errText = tc.error ? (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(String(tc.error)), 4000) : undefined;
                    let command;
                    let exitCode;
                    let stdout;
                    let stderr;
                    let readTarget;
                    let readRange;
                    let readSnippet;
                    const fileChanges = [];
                    if (kind === 'command') {
                        command = (0, scrubber_1.scrubSecrets)(String(args.command ?? args.cmd ?? ''));
                        const failed = status === 'error' || status === 'failed' || Boolean(errText);
                        exitCode = typeof tc.exitCode === 'number' ? tc.exitCode : failed ? 1 : 0;
                        if (failed) {
                            stderr = errText || resultText;
                        }
                        else {
                            stdout = resultText;
                        }
                    }
                    else if (kind === 'edit') {
                        const fp = String(args.file_path ?? args.path ?? args.absolute_path ?? 'unknown');
                        fileChanges.push((0, helpers_1.buildFileChange)(fp, typeof args.old_string === 'string' ? args.old_string : undefined, typeof args.new_string === 'string'
                            ? args.new_string
                            : typeof args.content === 'string'
                                ? args.content
                                : undefined, typeof args.diff === 'string' ? args.diff : undefined));
                    }
                    else if (kind === 'read') {
                        readTarget = (0, scrubber_1.normalizePath)(String(args.absolute_path ?? args.file_path ?? args.path ?? args.pattern ?? ''));
                        const offset = args.offset ?? args.start_line;
                        const limit = args.limit ?? args.end_line;
                        if (offset !== undefined || limit !== undefined) {
                            readRange = `${offset ?? 1}-${limit ?? ''}`;
                        }
                        readSnippet = resultText?.slice(0, 2000);
                    }
                    const stepMessages = [
                        ...(i === 0 ? baseMessages : []),
                        {
                            role: 'assistant',
                            toolName,
                            content: (0, helpers_1.clipText)((0, scrubber_1.scrubSecrets)(JSON.stringify(args)), 2000) ?? ''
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
        return (0, helpers_1.finalizeSession)(meta, 'gemini', 'Gemini CLI', finalWorkspace, steps, (0, helpers_1.deriveChatTitle)(firstUserPrompt, finalWorkspace));
    }
};
