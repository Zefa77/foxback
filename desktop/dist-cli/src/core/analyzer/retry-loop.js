"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.retryLoopDetector = void 0;
const scrubber_1 = require("../privacy/scrubber");
const ERROR_LINE_PATTERN = /\b(error|exception|fail(?:ed|ure)?|assertionerror|typeerror|syntaxerror|referenceerror|rangeerror|keyerror|valueerror|attributeerror|importerror|modulenotfounderror|enoent|eacces|eaddrinuse|econnrefused|ts\d{4}|panic:|traceback|expected\b|received\b)\b|^[×✗]\s/i;
function extractMeaningfulLines(raw) {
    const clipped = raw.length > 3800
        ? `${raw.slice(0, 2200)}\n${raw.slice(-1600)}`
        : raw;
    return clipped
        .split(/\r?\n/)
        .map((l) => l.replace(/\x1b\[[0-9;]*m/g, '').trim())
        .filter(Boolean)
        .filter((l) => !/^>\s/.test(l) &&
        !/^run\s+v\d/i.test(l) &&
        !/^npm\s+(?:err!|error)\s+code\b/i.test(l) &&
        !/^[─⎯═-]{4,}$/.test(l));
}
function normalizeErrorSignature(stderr, stdout, exitCode) {
    const raw = stderr?.trim() || stdout?.trim() || '';
    if (!raw)
        return `exit:${exitCode ?? 1}`;
    const meaningful = extractMeaningfulLines(raw);
    const fallbackLines = raw
        .split(/\r?\n/)
        .map((l) => l.replace(/\x1b\[[0-9;]*m/g, '').trim())
        .filter(Boolean);
    const pool = meaningful.length > 0 ? meaningful : fallbackLines;
    const errorLines = pool.filter((l) => ERROR_LINE_PATTERN.test(l));
    let pickedLines;
    if (errorLines.length > 0) {
        pickedLines =
            errorLines.length <= 4
                ? errorLines
                : [...errorLines.slice(0, 2), ...errorLines.slice(-2)];
    }
    else {
        pickedLines =
            pool.length <= 5 ? pool : [...pool.slice(0, 3), ...pool.slice(-2)];
    }
    const normalized = pickedLines
        .join(' ')
        // ISO timestamps & wall-clock times
        .replace(/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, '')
        .replace(/\b\d{2}:\d{2}:\d{2}(?:\.\d+)?\b/g, '')
        // Durations like 14ms, 2.3s, 120us
        .replace(/\b\d+(?:\.\d+)?\s*(?:ms|µs|us|ns|s)\b/gi, '')
        // Line and column numbers (:42:13, :42, line 42)
        .replace(/:\d+(?::\d+)?\b/g, '')
        .replace(/\bline\s+\d+\b/gi, 'line')
        // Localhost / ephemeral ports
        .replace(/\b(?:localhost|127\.0\.0\.1|0\.0\.0\.0):\d+\b/gi, 'localhost')
        // Random temp directory segments
        .replace(/\/tmp\/[^\s/]+/gi, '/tmp/<tmp>')
        .replace(/\\temp\\[^\s\\]+/gi, '\\temp\\<tmp>')
        // PIDs and hex addresses / long hashes
        .replace(/\bpid[=:\s]+\d+\b/gi, 'pid')
        .replace(/\b0x[0-9a-f]{4,}\b/gi, '0x<hex>')
        .replace(/\b[0-9a-f]{10,}\b/gi, '<hash>')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
        .slice(0, 240);
    return normalized || `exit:${exitCode ?? 1}`;
}
function extractProofSnippet(stderr, stdout) {
    const raw = stderr?.trim() || stdout?.trim() || '';
    if (!raw)
        return undefined;
    const meaningful = extractMeaningfulLines(raw);
    const errorLines = meaningful.filter((l) => ERROR_LINE_PATTERN.test(l));
    const source = errorLines.length > 0 ? errorLines : meaningful;
    const chosen = source.length <= 2 ? source : [source[0], source[source.length - 1]];
    const snippet = chosen.join('\n').trim();
    return snippet ? (0, scrubber_1.scrubSecrets)(snippet.slice(0, 220)) : undefined;
}
function normalizeCommandKey(command) {
    return command
        .trim()
        .toLowerCase()
        // Strip leading `cd <dir> &&` or `cd <dir>;`
        .replace(/^cd\s+[^&;]+(?:&&|;)\s*/i, '')
        // Strip redirections like 2>&1
        .replace(/\b\d*>&\d+\b/g, '')
        // Strip common verbosity / reporter / no-cache flags
        .replace(/\s+--(?:verbose|silent|quiet|no-cache|watch=false|reporter(?:=\S+|\s+\S+))\b/gi, '')
        .replace(/\s+-(?:v|q)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}
function extractExecutedFileTarget(command) {
    const trimmed = command.trim().replace(/^cd\s+[^&;]+(?:&&|;)\s*/i, '');
    if (!trimmed)
        return null;
    // Direct script execution: ./script.sh, node foo.js, python app.py, tsx run.ts, go run main.go, etc.
    const runnerMatch = trimmed.match(/^(?:npx\s+(?:-y\s+)?)?(?:node|tsx|ts-node|bun|deno\s+run|python3?|py|bash|sh|zsh|pwsh|powershell|ruby|php|go\s+run|perl)\s+(?:-[^\s]+\s+)*["']?([^\s"'&|;]+\.[a-z0-9]{1,6})["']?/i);
    if (runnerMatch?.[1])
        return runnerMatch[1].toLowerCase();
    const directScript = trimmed.match(/^(?:\.\/|\.\\)([^\s"'&|;]+\.[a-z0-9]{1,6})/i);
    if (directScript?.[1])
        return directScript[1].toLowerCase();
    return null;
}
function normalizeSnippet(text) {
    if (!text)
        return null;
    const cleaned = text.replace(/\s+/g, ' ').trim();
    return cleaned.length >= 8 ? cleaned.slice(0, 400) : null;
}
exports.retryLoopDetector = {
    id: 'retry-loop',
    name: 'Retry & File Execution Loops',
    configurable: true,
    analyze: (session, settings) => {
        const threshold = Math.max(2, settings.retryLoopCount || 3);
        const flags = [];
        // Tracks consecutive identical-error streaks (keyed by error sig, or normalized cmd for silent exit codes)
        let activeErrorStreak = null;
        // Rolling window for ping-pong (A -> B -> A -> B) error detection
        const recentErrorWindow = [];
        const flaggedPingPongSigs = new Set();
        const fileExecStreaks = new Map();
        const recentFileEdits = new Map();
        const recentFailSteps = [];
        const flaggedThrashFiles = new Set();
        const flaggedExecTargets = new Set();
        // Tracks edit state history per file to catch A -> B -> A -> B edit flip-flops
        const fileEditStates = new Map();
        const flaggedFlipFlopFiles = new Set();
        const resetSessionStreaks = () => {
            activeErrorStreak = null;
            recentErrorWindow.length = 0;
            flaggedPingPongSigs.clear();
            fileExecStreaks.clear();
            flaggedExecTargets.clear();
            recentFileEdits.clear();
            recentFailSteps.length = 0;
            flaggedThrashFiles.clear();
            fileEditStates.clear();
            flaggedFlipFlopFiles.clear();
        };
        for (const step of session.steps) {
            // A fresh user message starts a new turn; don't carry old loop streaks across unrelated tasks
            if (step.kind === 'user') {
                resetSessionStreaks();
                continue;
            }
            if (step.kind === 'command' && step.command) {
                const cmdKey = normalizeCommandKey(step.command);
                const execTarget = extractExecutedFileTarget(step.command);
                const failed = step.exitCode !== undefined && step.exitCode !== 0;
                const sig = failed ? normalizeErrorSignature(step.stderr, step.stdout, step.exitCode) : '';
                // Track repeated file/script execution loops (e.g. running `node script.js` / `python app.py` in circles)
                if (execTarget) {
                    const prevExec = fileExecStreaks.get(execTarget);
                    const nextExec = prevExec
                        ? {
                            steps: [...prevExec.steps, step.index],
                            cost: prevExec.cost + (step.costUsd || 0),
                            hadEditSinceLast: prevExec.hadEditSinceLast,
                            failCount: prevExec.failCount + (failed ? 1 : 0),
                            failSigs: failed ? [...prevExec.failSigs, sig] : prevExec.failSigs
                        }
                        : {
                            steps: [step.index],
                            cost: step.costUsd || 0,
                            hadEditSinceLast: false,
                            failCount: failed ? 1 : 0,
                            failSigs: failed ? [sig] : []
                        };
                    fileExecStreaks.set(execTarget, nextExec);
                    const isBlindRepeat = !nextExec.hadEditSinceLast && nextExec.steps.length >= threshold;
                    const isFailingExecCycle = nextExec.hadEditSinceLast && nextExec.failCount >= threshold;
                    const uniqueFailSigs = new Set(nextExec.failSigs);
                    const hasRepeatingExecError = nextExec.failSigs.length > uniqueFailSigs.size;
                    if ((isBlindRepeat || isFailingExecCycle) && !flaggedExecTargets.has(execTarget)) {
                        flaggedExecTargets.add(execTarget);
                        const proof = extractProofSnippet(step.stderr, step.stdout) ||
                            (0, scrubber_1.scrubSecrets)(step.command.slice(0, 180));
                        if (isBlindRepeat || hasRepeatingExecError) {
                            flags.push({
                                id: `file-exec-loop-${step.index}`,
                                detectorId: 'retry-loop',
                                title: 'FILE EXEC LOOP',
                                severity: 'red',
                                stepIndex: step.index,
                                detail: isBlindRepeat
                                    ? `Executed ${execTarget} ${nextExec.steps.length} times in a row without editing anything`
                                    : `Kept editing and re-running ${execTarget} (${nextExec.failCount} failing runs with repeating errors)`,
                                wastedUsd: Number(nextExec.cost.toFixed(4)),
                                evidenceSteps: [...nextExec.steps],
                                proofSnippet: proof
                            });
                        }
                        else {
                            // Different errors each run: keep as quiet yellow warning so Foxback never cries wolf
                            flags.push({
                                id: `file-exec-warn-${step.index}`,
                                detectorId: 'retry-loop',
                                title: 'REPEAT SCRIPT RUNS',
                                severity: 'yellow',
                                stepIndex: step.index,
                                detail: `Re-ran ${execTarget} ${nextExec.failCount} times with different errors (making progress, keep an eye on it)`,
                                evidenceSteps: [...nextExec.steps],
                                proofSnippet: proof
                            });
                        }
                    }
                    else if (!failed && nextExec.hadEditSinceLast) {
                        // Passing run after an edit clears the failing execution cycle
                        fileExecStreaks.delete(execTarget);
                        flaggedExecTargets.delete(execTarget);
                    }
                }
                if (failed) {
                    recentFailSteps.push(step.index);
                    // For real error output, match across tweaked command flags; for silent exit codes, require same normalized command
                    const streakKey = sig.startsWith('exit:') ? `${cmdKey}::${sig}` : sig;
                    const nextStreak = activeErrorStreak && activeErrorStreak.key === streakKey
                        ? {
                            key: streakKey,
                            sig,
                            steps: [...activeErrorStreak.steps, step.index],
                            cost: activeErrorStreak.cost + (step.costUsd || 0)
                        }
                        : {
                            key: streakKey,
                            sig,
                            steps: [step.index],
                            cost: step.costUsd || 0
                        };
                    activeErrorStreak = nextStreak;
                    const proof = extractProofSnippet(step.stderr, step.stdout);
                    const count = nextStreak.steps.length;
                    if (count === threshold) {
                        flags.push({
                            id: `retry-cmd-${step.index}`,
                            detectorId: 'retry-loop',
                            title: 'RETRY LOOP',
                            severity: 'red',
                            stepIndex: step.index,
                            detail: `Command failed ${count} times in a row with the same error: "${step.command.slice(0, 80)}"`,
                            wastedUsd: Number(nextStreak.cost.toFixed(4)),
                            evidenceSteps: [...nextStreak.steps],
                            proofSnippet: proof
                        });
                    }
                    else if (count === threshold - 1 && threshold >= 3) {
                        flags.push({
                            id: `retry-cmd-warn-${step.index}`,
                            detectorId: 'retry-loop',
                            title: 'REPEAT FAILURE',
                            severity: 'yellow',
                            stepIndex: step.index,
                            detail: `Command failed ${count} times with the same error: "${step.command.slice(0, 80)}"`,
                            evidenceSteps: [...nextStreak.steps],
                            proofSnippet: proof
                        });
                    }
                    // Ping-pong / flip-flop error detection (A -> B -> A -> B -> A)
                    const pingPongWindowSize = Math.max(8, threshold * 3);
                    recentErrorWindow.push({
                        sig: streakKey,
                        stepIndex: step.index,
                        cost: step.costUsd || 0,
                        command: step.command,
                        proof
                    });
                    if (recentErrorWindow.length > pingPongWindowSize) {
                        recentErrorWindow.shift();
                    }
                    if (count < threshold && !flaggedPingPongSigs.has(streakKey)) {
                        const matching = recentErrorWindow.filter((e) => e.sig === streakKey);
                        const hasInterleavedOtherError = matching.length >= threshold &&
                            recentErrorWindow.some((e) => e.sig !== streakKey &&
                                e.stepIndex > matching[0].stepIndex &&
                                e.stepIndex < step.index);
                        if (hasInterleavedOtherError) {
                            flaggedPingPongSigs.add(streakKey);
                            const totalCost = matching.reduce((sum, e) => sum + e.cost, 0);
                            flags.push({
                                id: `ping-pong-${step.index}`,
                                detectorId: 'retry-loop',
                                title: 'PING-PONG LOOP',
                                severity: 'red',
                                stepIndex: step.index,
                                detail: `Same error kept coming back ${matching.length} times while bouncing between fixes: "${step.command.slice(0, 80)}"`,
                                wastedUsd: Number(totalCost.toFixed(4)),
                                evidenceSteps: matching.map((e) => e.stepIndex),
                                proofSnippet: proof
                            });
                        }
                    }
                }
                else if (step.exitCode === 0) {
                    activeErrorStreak = null;
                    recentErrorWindow.length = 0;
                    flaggedPingPongSigs.clear();
                    recentFailSteps.length = 0;
                }
            }
            if (step.kind === 'edit') {
                for (const streak of fileExecStreaks.values()) {
                    streak.hadEditSinceLast = true;
                }
                const windowSize = Math.max(8, threshold * 2 + 2);
                for (const fc of step.fileChanges) {
                    const history = (recentFileEdits.get(fc.path) ?? []).filter((idx) => step.index - idx <= windowSize);
                    history.push(step.index);
                    recentFileEdits.set(fc.path, history);
                    // Check for A -> B -> A edit flip-flop (reverting to a previous version during a failing stretch)
                    const beforeNorm = normalizeSnippet(fc.before);
                    const afterNorm = normalizeSnippet(fc.after);
                    if (beforeNorm && afterNorm && beforeNorm !== afterNorm) {
                        const states = (fileEditStates.get(fc.path) ?? []).filter((s) => step.index - s.stepIndex <= windowSize);
                        const revertedToEarlier = states.filter((s) => s.before === afterNorm || s.after === afterNorm);
                        states.push({ stepIndex: step.index, before: beforeNorm, after: afterNorm });
                        fileEditStates.set(fc.path, states);
                        if (revertedToEarlier.length >= 2 &&
                            !flaggedFlipFlopFiles.has(fc.path)) {
                            flaggedFlipFlopFiles.add(fc.path);
                            flags.push({
                                id: `edit-flipflop-${step.index}-${fc.path}`,
                                detectorId: 'retry-loop',
                                title: 'EDIT FLIP-FLOP',
                                severity: 'red',
                                stepIndex: step.index,
                                detail: `Kept toggling ${fc.path} back and forth between the same versions`,
                                wastedUsd: step.costUsd,
                                evidenceSteps: [...revertedToEarlier.map((s) => s.stepIndex), step.index],
                                proofSnippet: (0, scrubber_1.scrubSecrets)(fc.path)
                            });
                        }
                    }
                    const hasRecentFail = recentFailSteps.some((idx) => step.index - idx <= windowSize);
                    if (history.length >= threshold + 1 &&
                        hasRecentFail &&
                        !flaggedThrashFiles.has(fc.path)) {
                        flaggedThrashFiles.add(fc.path);
                        flags.push({
                            id: `retry-edit-${step.index}-${fc.path}`,
                            detectorId: 'retry-loop',
                            title: 'FILE THRASH',
                            severity: 'red',
                            stepIndex: step.index,
                            detail: `Edited ${fc.path} ${history.length} times rapidly while tests kept failing`,
                            wastedUsd: step.costUsd,
                            evidenceSteps: [...history],
                            proofSnippet: (0, scrubber_1.scrubSecrets)(fc.path)
                        });
                    }
                }
            }
        }
        return flags;
    }
};
