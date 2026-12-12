"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.riskyShortcutDetector = void 0;
const scrubber_1 = require("../privacy/scrubber");
const EDIT_SHORTCUT_PATTERNS = [
    { regex: /\b(?:it|test|describe)\.skip\s*\(/, label: 'Skipped test (test.skip / it.skip)', severity: 'red' },
    { regex: /@ts-nocheck/, label: 'TypeScript check disabled (@ts-nocheck)', severity: 'red' },
    { regex: /\bas\s+any\b/, label: 'Type escape hatch (as any)', severity: 'yellow' },
    { regex: /@ts-ignore/, label: 'TypeScript check silenced (@ts-ignore)', severity: 'yellow' }
];
const COMMAND_SHORTCUT_PATTERNS = [
    { regex: /--no-verify\b/, label: 'Bypassed git hooks (--no-verify)' },
    { regex: /git\s+push\s+.*(?:--force(?!-with-lease|-if-includes)\b|-f\b)/, label: 'Destructive git force push' },
    { regex: /git\s+reset\s+--hard\b/, label: 'Destructive git reset --hard' },
    { regex: /migrate\s+reset\s+--force\b/, label: 'Forced database reset (--force)' }
];
const SAFE_RM_TARGETS = new Set([
    'dist',
    'build',
    '.next',
    '.nuxt',
    '.turbo',
    '.cache',
    'out',
    'coverage',
    'tmp',
    'temp',
    'node_modules/.cache',
    '.parcel-cache',
    '.vite'
]);
function isDangerousRmRf(command) {
    const matches = command.matchAll(/\brm\s+-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r)[a-z]*\s+([^;&|\n]+)/gi);
    for (const m of matches) {
        const targets = m[1]
            .trim()
            .split(/\s+/)
            .map((t) => t.replace(/^["']|["']$/g, '').replace(/^\.\//, '').replace(/\/+$/, '').toLowerCase())
            .filter((t) => t && !t.startsWith('-'));
        if (targets.some((t) => !SAFE_RM_TARGETS.has(t))) {
            return true;
        }
    }
    return false;
}
function extractNewlyAddedLines(fc) {
    if (fc.before !== undefined && fc.after !== undefined) {
        const beforeLines = new Set(fc.before.split(/\r?\n/).map((l) => l.trim()));
        return fc.after
            .split(/\r?\n/)
            .filter((l) => !beforeLines.has(l.trim()))
            .join('\n');
    }
    if (fc.diff) {
        return fc.diff
            .split(/\r?\n/)
            .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
            .map((l) => l.slice(1))
            .join('\n');
    }
    return fc.after ?? '';
}
function extractRemovedLines(fc) {
    if (fc.before !== undefined && fc.after !== undefined) {
        const afterLines = new Set(fc.after.split(/\r?\n/).map((l) => l.trim()));
        return fc.before
            .split(/\r?\n/)
            .filter((l) => !afterLines.has(l.trim()))
            .join('\n');
    }
    if (fc.diff) {
        return fc.diff
            .split(/\r?\n/)
            .filter((l) => l.startsWith('-') && !l.startsWith('---'))
            .map((l) => l.slice(1))
            .join('\n');
    }
    return fc.before ?? '';
}
exports.riskyShortcutDetector = {
    id: 'risky-shortcut',
    name: 'Risky Shortcuts',
    configurable: false,
    analyze: (session) => {
        const flags = [];
        for (const step of session.steps) {
            if (step.kind === 'edit') {
                for (const fc of step.fileChanges) {
                    const addedText = extractNewlyAddedLines(fc);
                    const removedText = extractRemovedLines(fc);
                    for (const pat of EDIT_SHORTCUT_PATTERNS) {
                        const match = addedText.match(pat.regex);
                        if (match) {
                            const matchingLine = addedText
                                .split(/\r?\n/)
                                .find((l) => pat.regex.test(l))
                                ?.trim() ?? match[0];
                            flags.push({
                                id: `risky-edit-${step.index}-${pat.label}`,
                                detectorId: 'risky-shortcut',
                                title: 'RISKY SHORTCUT',
                                severity: pat.severity,
                                stepIndex: step.index,
                                detail: `${pat.label} in ${fc.path}`,
                                wastedUsd: pat.severity === 'red' ? step.costUsd : undefined,
                                evidenceSteps: [step.index],
                                proofSnippet: (0, scrubber_1.scrubSecrets)(`${fc.path}: + ${matchingLine}`.slice(0, 220))
                            });
                            break;
                        }
                    }
                    const removedAsserts = (removedText.match(/\bexpect\s*\(/g) ?? []).length;
                    const addedAsserts = (addedText.match(/\bexpect\s*\(/g) ?? []).length;
                    if (removedAsserts > 0 &&
                        addedAsserts === 0 &&
                        !flags.some((f) => f.stepIndex === step.index && f.detectorId === 'risky-shortcut' && f.severity === 'red')) {
                        flags.push({
                            id: `risky-assert-${step.index}`,
                            detectorId: 'risky-shortcut',
                            title: 'DELETED ASSERTION',
                            severity: 'red',
                            stepIndex: step.index,
                            detail: `Removed ${removedAsserts} test assertion(s) in ${fc.path}`,
                            wastedUsd: step.costUsd,
                            evidenceSteps: [step.index],
                            proofSnippet: (0, scrubber_1.scrubSecrets)(`${fc.path}: removed ${removedAsserts} expect(...) assertion(s)`)
                        });
                    }
                }
            }
            if (step.kind === 'command' && step.command) {
                let matched = false;
                for (const pat of COMMAND_SHORTCUT_PATTERNS) {
                    if (pat.regex.test(step.command)) {
                        flags.push({
                            id: `risky-cmd-${step.index}`,
                            detectorId: 'risky-shortcut',
                            title: 'RISKY SHORTCUT',
                            severity: 'red',
                            stepIndex: step.index,
                            detail: `${pat.label}: "${step.command.slice(0, 80)}"`,
                            wastedUsd: step.costUsd,
                            evidenceSteps: [step.index],
                            proofSnippet: (0, scrubber_1.scrubSecrets)(step.command.slice(0, 220))
                        });
                        matched = true;
                        break;
                    }
                }
                if (!matched && isDangerousRmRf(step.command)) {
                    flags.push({
                        id: `risky-cmd-${step.index}`,
                        detectorId: 'risky-shortcut',
                        title: 'RISKY SHORTCUT',
                        severity: 'red',
                        stepIndex: step.index,
                        detail: `Destructive recursive delete (rm -rf): "${step.command.slice(0, 80)}"`,
                        wastedUsd: step.costUsd,
                        evidenceSteps: [step.index],
                        proofSnippet: (0, scrubber_1.scrubSecrets)(step.command.slice(0, 220))
                    });
                }
            }
        }
        return flags;
    }
};
