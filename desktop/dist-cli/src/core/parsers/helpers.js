"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clipText = clipText;
exports.joinPath = joinPath;
exports.hashId = hashId;
exports.parseJsonlLines = parseJsonlLines;
exports.buildFileChange = buildFileChange;
exports.unquoteArg = unquoteArg;
exports.cleanUserPrompt = cleanUserPrompt;
exports.cleanWorkspaceLabel = cleanWorkspaceLabel;
exports.deriveChatTitle = deriveChatTitle;
exports.getSessionDisplayName = getSessionDisplayName;
exports.deriveWorkspaceName = deriveWorkspaceName;
exports.finalizeSession = finalizeSession;
const scrubber_1 = require("../privacy/scrubber");
function clipText(text, maxLen = 4000) {
    if (text === undefined)
        return undefined;
    if (text.length <= maxLen)
        return text;
    return text.slice(0, maxLen) + `\n... [truncated ${text.length - maxLen} chars]`;
}
function joinPath(base, ...segments) {
    const sep = base.includes('\\') ? '\\' : '/';
    const cleanBase = base.replace(/[\\/]+$/, '');
    return [cleanBase, ...segments.map((s) => s.replace(/^[\\/]+|[\\/]+$/g, ''))].join(sep);
}
function hashId(input) {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
}
function parseJsonlLines(raw) {
    const records = [];
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                records.push(parsed);
            }
        }
        catch {
            // Skip partial/mid-write or malformed lines silently
        }
    }
    return records;
}
function buildFileChange(rawPath, before, after, diff) {
    const cleanBefore = before !== undefined ? (0, scrubber_1.scrubSecrets)(before) : undefined;
    const cleanAfter = after !== undefined ? (0, scrubber_1.scrubSecrets)(after) : undefined;
    let cleanDiff = diff !== undefined ? (0, scrubber_1.scrubSecrets)(diff) : undefined;
    let linesAdded = 0;
    let linesRemoved = 0;
    if (!cleanDiff && (cleanBefore !== undefined || cleanAfter !== undefined)) {
        const bLines = (cleanBefore ?? '').split(/\r?\n/);
        const aLines = (cleanAfter ?? '').split(/\r?\n/);
        const diffOut = [];
        for (const l of bLines) {
            if (l !== '' || bLines.length > 1) {
                diffOut.push(`- ${l}`);
                linesRemoved += 1;
            }
        }
        for (const l of aLines) {
            if (l !== '' || aLines.length > 1) {
                diffOut.push(`+ ${l}`);
                linesAdded += 1;
            }
        }
        cleanDiff = diffOut.join('\n');
    }
    else if (cleanDiff) {
        for (const line of cleanDiff.split(/\r?\n/)) {
            if (line.startsWith('+') && !line.startsWith('+++'))
                linesAdded += 1;
            else if (line.startsWith('-') && !line.startsWith('---'))
                linesRemoved += 1;
        }
    }
    return {
        path: (0, scrubber_1.normalizePath)(rawPath || 'unknown'),
        before: cleanBefore,
        after: cleanAfter,
        diff: cleanDiff,
        linesAdded,
        linesRemoved
    };
}
function unquoteArg(val) {
    if (val === undefined || val === null)
        return '';
    if (typeof val !== 'string')
        return String(val);
    const trimmed = val.trim();
    if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (typeof parsed === 'string')
                return parsed;
        }
        catch {
            return trimmed.slice(1, -1);
        }
    }
    return val;
}
function cleanUserPrompt(raw) {
    if (!raw)
        return '';
    let text = raw;
    // Prefer explicit <USER_REQUEST>...</USER_REQUEST> payload (Antigravity transcripts)
    const reqMatch = text.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
    if (reqMatch && reqMatch[1]) {
        text = reqMatch[1];
    }
    else {
        // Strip known wrapper/metadata XML blocks
        text = text
            .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
            .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
            .replace(/<SYSTEM_MESSAGE>[\s\S]*?<\/SYSTEM_MESSAGE>/gi, '')
            .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gi, '')
            .replace(/<\/?USER_REQUEST>/gi, '');
    }
    return (0, scrubber_1.scrubSecrets)(text).trim();
}
function cleanWorkspaceLabel(raw) {
    const trimmed = raw.trim();
    if (!trimmed)
        return 'Untitled chat';
    // Turn encoded Claude project paths like "C--Users-dev-projects-agent-rewind" into "agent-rewind"
    if (/^[a-zA-Z]--/.test(trimmed)) {
        const cleaned = trimmed.replace(/^[a-zA-Z]--/, '').replace(/^Users-[^-]+-/i, '');
        const parts = cleaned.split('-').filter(Boolean);
        if (parts.length > 0) {
            // Keep last 2 segments if they look like a hyphenated project name
            const idx = parts.findIndex((p) => p.toLowerCase() === 'projects' || p.toLowerCase() === 'repos' || p.toLowerCase() === 'code');
            if (idx >= 0 && idx < parts.length - 1) {
                return parts.slice(idx + 1).join('-');
            }
            return parts.slice(-2).join('-');
        }
    }
    // Avoid showing raw UUIDs or "agy-34207c25" or date numbers like "08" as a chat title
    if (/^(agy-)?[0-9a-f]{6,}$/i.test(trimmed) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(trimmed)) {
        return 'Agent chat';
    }
    if (/^\d{1,4}$/.test(trimmed) || /^rollout-\d{4}-\d{2}-\d{2}/i.test(trimmed)) {
        return 'Codex chat';
    }
    return trimmed;
}
function deriveChatTitle(firstPrompt, fallbackWorkspace) {
    const cleaned = cleanUserPrompt(firstPrompt)
        .replace(/\s+/g, ' ')
        .replace(/^[#>*\-`"'\s]+/, '')
        .trim();
    if (cleaned) {
        const maxLen = 64;
        if (cleaned.length <= maxLen)
            return cleaned;
        const cut = cleaned.slice(0, maxLen);
        const lastSpace = cut.lastIndexOf(' ');
        const clipped = lastSpace > 24 ? cut.slice(0, lastSpace) : cut;
        return `${clipped.replace(/[,.;:!?-]+$/, '')}…`;
    }
    return cleanWorkspaceLabel(fallbackWorkspace);
}
/**
 * Returns the best human-readable name for a session in the terminal UI,
 * CLI output, and OS notifications — preferring the derived chat title over
 * raw folder or UUID-based workspace names like `agy-8c0e49e5`.
 */
function getSessionDisplayName(session) {
    const title = session.title?.trim();
    if (title)
        return title;
    return cleanWorkspaceLabel(session.workspaceName);
}
function deriveWorkspaceName(sourcePath, fallback = 'workspace') {
    const normalized = (0, scrubber_1.normalizePath)(sourcePath);
    const parts = normalized.split('/').filter(Boolean);
    if (parts.length >= 2) {
        const parent = parts[parts.length - 2];
        if (parent && parent !== 'logs' && parent !== 'sessions' && parent !== '.system_generated') {
            return parent;
        }
    }
    const base = parts[parts.length - 1] ?? fallback;
    return base.replace(/\.(jsonl|json)$/i, '') || fallback;
}
function finalizeSession(meta, agentId, agentLabel, workspaceName, steps, explicitTitle) {
    let totalCostUsd = 0;
    let totalTokens = 0;
    let peakContextPercent = 0;
    const fileHeat = {};
    for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        step.index = i;
        totalCostUsd += Number.isFinite(step.costUsd) ? step.costUsd : 0;
        totalTokens +=
            (step.inputTokens || 0) + (step.cacheReadTokens || 0) + (step.outputTokens || 0);
        if (step.contextPercent > peakContextPercent) {
            peakContextPercent = step.contextPercent;
        }
        for (const fc of step.fileChanges) {
            fileHeat[fc.path] = (fileHeat[fc.path] || 0) + 1;
        }
    }
    const nowIso = new Date().toISOString();
    const startedAt = steps[0]?.timestamp || nowIso;
    const updatedAt = steps[steps.length - 1]?.timestamp || startedAt;
    const resolvedWorkspace = workspaceName || deriveWorkspaceName(meta.sourcePath);
    let firstUserPrompt;
    for (const step of steps) {
        if (step.kind === 'user' && step.response) {
            firstUserPrompt = step.response;
            break;
        }
        const userMsg = step.messages.find((m) => m.role === 'user' && m.content.trim());
        if (userMsg) {
            firstUserPrompt = userMsg.content;
            break;
        }
    }
    const resolvedTitle = explicitTitle?.trim()
        ? explicitTitle.trim()
        : deriveChatTitle(firstUserPrompt, resolvedWorkspace);
    return {
        id: meta.id,
        agentId,
        agentLabel,
        title: resolvedTitle,
        workspaceName: resolvedWorkspace,
        sourcePath: (0, scrubber_1.normalizePath)(meta.sourcePath),
        startedAt,
        updatedAt,
        isLive: Boolean(meta.isLive),
        steps,
        flags: [],
        totalCostUsd: Number(totalCostUsd.toFixed(4)),
        totalTokens,
        wastedCostUsd: 0,
        wastedSteps: 0,
        wastedDurationMs: 0,
        peakContextPercent,
        fileHeat
    };
}
