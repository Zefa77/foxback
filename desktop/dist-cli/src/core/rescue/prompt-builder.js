"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGitUndoCommand = buildGitUndoCommand;
exports.buildRescuePrompt = buildRescuePrompt;
const scrubber_1 = require("../privacy/scrubber");
function quoteShellArg(filePath) {
    const clean = filePath.replace(/[\r\n\0]+/g, '').trim();
    if (/^[a-zA-Z0-9._/@:-]+$/.test(clean))
        return clean;
    return `"${clean.replace(/(["\\$`])/g, '\\$1')}"`;
}
/**
 * Builds a safe, secret-scrubbed `git checkout -- <files>` command to undo
 * files edited by the agent from `fromStepIndex` onward (falling back to all
 * edited files in the session if none were edited at/after `fromStepIndex`).
 */
function buildGitUndoCommand(session, fromStepIndex) {
    const collectFrom = (startIdx) => {
        const seen = new Set();
        const out = [];
        for (let i = Math.max(0, startIdx); i < session.steps.length; i++) {
            for (const fc of session.steps[i].fileChanges) {
                const p = fc.path?.trim();
                if (!p || seen.has(p))
                    continue;
                seen.add(p);
                out.push(p);
                if (out.length >= 20)
                    return out;
            }
        }
        return out;
    };
    let startIdx = fromStepIndex;
    if (startIdx === undefined) {
        const firstRed = session.flags.find((f) => f.severity === 'red');
        startIdx = firstRed ? firstRed.stepIndex : 0;
    }
    let files = collectFrom(startIdx);
    if (files.length === 0 && startIdx > 0) {
        files = collectFrom(0);
    }
    if (files.length === 0)
        return null;
    const args = files.map(quoteShellArg).join(' ');
    return {
        command: (0, scrubber_1.scrubSecrets)(`git checkout -- ${args}`),
        files
    };
}
function buildRescuePrompt(session, rewindStepIndex, options) {
    const safeIdx = Math.max(0, Math.min(rewindStepIndex, Math.max(0, session.steps.length - 1)));
    const stepNum = safeIdx + 1;
    const priorSteps = session.steps.slice(0, safeIdx + 1);
    const laterFlags = session.flags.filter((f) => f.stepIndex >= safeIdx);
    const allRelevantFlags = laterFlags.length > 0 ? laterFlags : session.flags;
    const touchedFiles = Array.from(new Set(priorSteps.flatMap((s) => [
        ...s.fileChanges.map((fc) => fc.path),
        ...(s.readTarget ? [s.readTarget] : [])
    ]))).slice(0, 10);
    const redFlags = allRelevantFlags.filter((f) => f.severity === 'red').slice(0, 5);
    const hasLoopFlag = redFlags.some((f) => f.detectorId === 'retry-loop' ||
        f.detectorId === 'thinking-loop' ||
        f.title === 'RE-READ THRASH');
    const pitfalls = redFlags.map((f) => {
        const proof = f.proofSnippet?.replace(/\s+/g, ' ').trim().slice(0, 160);
        return proof
            ? `- Avoid: ${f.title} (${f.detail})\n  Evidence: ${proof}`
            : `- Avoid: ${f.title} (${f.detail})`;
    });
    const steer = options.steerNote?.trim();
    if (options.mode === 'nudge') {
        const lines = [
            `Stop and rewind your approach back to Step ${stepNum} (${priorSteps[safeIdx]?.toolName ?? 'previous checkpoint'}).`
        ];
        if (steer) {
            lines.push('', `Direction: ${steer}`);
        }
        if (pitfalls.length > 0) {
            lines.push('', 'Do not repeat these mistakes:', ...pitfalls);
        }
        if (hasLoopFlag) {
            lines.push('', 'Break the loop: stop repeating the same command/edit cycle. Inspect the actual error or runtime state first, test a different root-cause hypothesis, and only edit once you know why the previous attempt failed.');
        }
        lines.push('', 'Keep all existing tests intact and verify with a clean test run before finishing.');
        return (0, scrubber_1.scrubSecrets)(lines.join('\n'));
    }
    // Fresh 0%-context session handoff
    const firstUserMsg = session.steps
        .flatMap((s) => s.messages)
        .find((m) => m.role === 'user')?.content;
    const lines = [
        `# Fresh Session Handoff (Rewound to Step ${stepNum} of ${session.steps.length})`,
        '',
        firstUserMsg ? `**Original Goal:** ${firstUserMsg}` : `**Workspace:** ${session.workspaceName}`,
        '',
        '**Files Touched So Far:**',
        ...(touchedFiles.length > 0 ? touchedFiles.map((f) => `- \`${f}\``) : ['- None yet']),
        ''
    ];
    if (steer) {
        lines.push(`**New Direction:** ${steer}`, '');
    }
    if (pitfalls.length > 0) {
        lines.push('**Pitfalls from Previous Run (Do Not Repeat):**', ...pitfalls, '');
    }
    if (hasLoopFlag) {
        lines.push('**How to Avoid Getting Stuck Again:** Start by inspecting the actual failing output or runtime state and try a different root-cause hypothesis instead of repeating the failed loop above.', '');
    }
    lines.push('Start cleanly from the current repo state and verify your fix with tests.');
    return (0, scrubber_1.scrubSecrets)(lines.join('\n'));
}
