"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scrubSecrets = scrubSecrets;
exports.normalizePath = normalizePath;
exports.anonymizePaths = anonymizePaths;
const SECRET_PATTERNS = [
    // Anthropic & OpenAI keys
    { regex: /\bsk-ant-[a-zA-Z0-9_-]{12,}\b/g, replacement: '[REDACTED]' },
    { regex: /\bsk-(?:proj-|svcacct-|live-|test-)?[a-zA-Z0-9_-]{16,}\b/g, replacement: '[REDACTED]' },
    // GitHub tokens
    { regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[a-zA-Z0-9]{20,}\b/g, replacement: '[REDACTED]' },
    { regex: /\bgithub_pat_[a-zA-Z0-9_]{20,}\b/g, replacement: '[REDACTED]' },
    // AWS access keys
    { regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, replacement: '[REDACTED]' },
    // Slack / Stripe / Google API keys
    { regex: /\bxox[baprs]-[a-zA-Z0-9-]{10,}\b/g, replacement: '[REDACTED]' },
    { regex: /\bAIza[0-9A-Za-z_-]{30,}\b/g, replacement: '[REDACTED]' },
    // Bearer tokens & JWTs
    { regex: /(Bearer\s+)[a-zA-Z0-9._-]{16,}/gi, replacement: '$1[REDACTED]' },
    // Private key blocks
    {
        regex: /-----BEGIN [A-Z ]+PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+PRIVATE KEY-----/g,
        replacement: '[REDACTED PRIVATE KEY]'
    },
    // Generic .env secret assignments (KEY=, TOKEN=, SECRET=, PASSWORD=)
    {
        regex: /(\b[A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|ACCESS_KEY)\s*=\s*)(["']?)[^\s"'\r\n]{6,}\2/gi,
        replacement: '$1$2[REDACTED]$2'
    }
];
function scrubSecrets(text) {
    if (!text)
        return text;
    let result = text;
    for (const { regex, replacement } of SECRET_PATTERNS) {
        result = result.replace(regex, replacement);
    }
    return result;
}
function normalizePath(filePath) {
    if (!filePath)
        return '';
    return filePath.replace(/\\/g, '/').replace(/\/+/g, '/');
}
function anonymizePaths(text, workspaceName) {
    if (!text)
        return text;
    let result = text.replace(/\\/g, '/');
    // Replace Windows & Unix user home prefixes (e.g., C:/Users/alice/ or /Users/alice/ or /home/alice/)
    result = result.replace(/(?:[A-Za-z]:)?\/(?:Users|home)\/[^/\s"'`]+/g, '~');
    if (workspaceName && workspaceName.trim().length > 0) {
        const escaped = workspaceName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        result = result.replace(new RegExp(`(?<=~\/|\\/|\\b)${escaped}(?=\\/|\\b)`, 'g'), '<repo>');
    }
    return result;
}
