"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.explainFlagPlainly = explainFlagPlainly;
exports.buildChatTurns = buildChatTurns;
const step_summary_1 = require("./step-summary");
/**
 * Translates a technical MeltdownFlag into plain, jargon-free English
 * explaining what actually went wrong.
 */
function explainFlagPlainly(flag) {
    const stepPrefix = flag.evidenceSteps && flag.evidenceSteps.length > 1
        ? `Steps ${flag.evidenceSteps.map((s) => s + 1).join(', ')}: `
        : '';
    const detail = flag.detail?.trim() ? `${stepPrefix}${flag.detail.trim()}` : '';
    switch (flag.detectorId) {
        case 'thinking-loop': {
            if (flag.severity === 'yellow') {
                return {
                    headline: 'Repeating itself in its thinking box',
                    explanation: detail || 'The agent is repeating the same reasoning across turns.'
                };
            }
            return {
                headline: 'Stuck in a thinking loop',
                explanation: detail || 'The agent is looping on the same reasoning in its thinking box without making progress.'
            };
        }
        case 'retry-loop': {
            if (flag.title === 'FILE EXEC LOOP') {
                return {
                    headline: 'Stuck re-running the same file',
                    explanation: detail || 'Kept executing the same script or file in a loop without resolving the issue.'
                };
            }
            if (flag.title === 'FILE THRASH') {
                return {
                    headline: 'Going in circles on a file',
                    explanation: detail || 'Kept editing the same file over and over without fixing the issue.'
                };
            }
            if (flag.severity === 'yellow') {
                return {
                    headline: 'Repeating a failing command',
                    explanation: detail || 'Ran the same failing command multiple times.'
                };
            }
            return {
                headline: 'Stuck in a loop',
                explanation: detail || 'Kept running the exact same failing command.'
            };
        }
        case 'risky-shortcut': {
            if (flag.title === 'DELETED ASSERTION') {
                return {
                    headline: 'Removed test checks',
                    explanation: detail || 'Deleted test assertions instead of fixing the underlying bug.'
                };
            }
            return {
                headline: 'Took a risky shortcut',
                explanation: detail || 'Used a shortcut (like skipping a test or forcing a command) instead of fixing the root cause.'
            };
        }
        case 'context-thrash': {
            if (flag.title === 'CONTEXT FULL') {
                return {
                    headline: 'Memory is getting full',
                    explanation: detail || 'The AI is running out of memory (context) and may start forgetting earlier instructions.'
                };
            }
            if (flag.title === 'HIGH CONTEXT') {
                return {
                    headline: 'Memory filling up',
                    explanation: detail || 'The AI context window is getting crowded.'
                };
            }
            return {
                headline: 'Re-reading without progress',
                explanation: detail || 'Kept reading the same file repeatedly without making changes.'
            };
        }
        case 'cost-spike': {
            if (flag.title === 'BUDGET CAP CROSSED') {
                return {
                    headline: 'Crossed your dollar limit',
                    explanation: detail || 'This session spent more than your configured dollar cap.'
                };
            }
            if (flag.title === 'APPROACHING CAP') {
                return {
                    headline: 'Close to your dollar limit',
                    explanation: detail || 'This session is approaching your configured dollar cap.'
                };
            }
            return {
                headline: 'Sudden token & cost spike',
                explanation: detail || 'One step used way more tokens and money than normal.'
            };
        }
        case 'mass-deletion': {
            if (flag.title === 'BIG BLAST RADIUS') {
                return {
                    headline: 'Changed many files at once',
                    explanation: detail || 'Modified a large number of files in a single turn.'
                };
            }
            return {
                headline: 'Deleted a large chunk of code',
                explanation: detail || 'Removed a large number of lines in one step.'
            };
        }
        default:
            return {
                headline: flag.title || 'Issue detected',
                explanation: detail || 'Something unexpected happened in this step.'
            };
    }
}
function summarizeActionsFallback(steps) {
    const edits = steps.filter((s) => s.kind === 'edit');
    const cmds = steps.filter((s) => s.kind === 'command');
    const reads = steps.filter((s) => s.kind === 'read');
    const parts = [];
    if (edits.length > 0) {
        const files = Array.from(new Set(edits.flatMap((s) => s.fileChanges.map((fc) => (0, step_summary_1.getBaseName)(fc.path))).filter(Boolean)));
        parts.push(files.length === 1
            ? `Edited ${files[0]}`
            : `Edited ${edits.length} ${edits.length === 1 ? 'file' : 'files'}`);
    }
    if (cmds.length > 0) {
        parts.push(`ran ${cmds.length} ${cmds.length === 1 ? 'command' : 'commands'}`);
    }
    if (reads.length > 0 && parts.length === 0) {
        parts.push(`checked ${reads.length} ${reads.length === 1 ? 'file' : 'files'}`);
    }
    if (parts.length === 0) {
        const thought = steps.find((s) => s.thought?.trim())?.thought?.trim();
        if (thought)
            return thought;
        return 'Working on your request…';
    }
    const joined = parts.join(' and ');
    return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
}
/**
 * Groups raw chronological steps into a ChatGPT/Claude-style list of
 * user and assistant turns, keeping behind-the-scenes actions tucked inside
 * the assistant turn.
 */
function buildChatTurns(steps) {
    const turns = [];
    let assistantBuffer = [];
    const flushAssistant = () => {
        if (assistantBuffer.length === 0)
            return;
        const responses = [];
        const actions = [];
        const flagMap = new Map();
        for (const s of assistantBuffer) {
            if (s.response && s.response.trim()) {
                const text = s.response.trim();
                if (responses[responses.length - 1] !== text) {
                    responses.push(text);
                }
            }
            // Anything with tool work (edit, command, read) or standalone thought is an inspectable detail
            if (s.kind === 'edit' || s.kind === 'command' || s.kind === 'read' || (!s.response && s.thought)) {
                actions.push(s);
            }
            for (const f of s.flags) {
                if (!flagMap.has(f.id)) {
                    flagMap.set(f.id, f);
                }
            }
        }
        const flags = Array.from(flagMap.values()).sort((a, b) => {
            if (a.severity === b.severity)
                return a.stepIndex - b.stepIndex;
            return a.severity === 'red' ? -1 : 1;
        });
        turns.push({
            role: 'assistant',
            id: `turn-ai-${assistantBuffer[0].index}-${assistantBuffer[assistantBuffer.length - 1].index}`,
            steps: assistantBuffer,
            responses,
            fallbackSummary: responses.length === 0 ? summarizeActionsFallback(assistantBuffer) : '',
            actions,
            flags,
            firstStepIndex: assistantBuffer[0].index,
            lastStepIndex: assistantBuffer[assistantBuffer.length - 1].index
        });
        assistantBuffer = [];
    };
    for (const step of steps) {
        if (step.kind === 'user') {
            flushAssistant();
            const text = step.response?.trim() ||
                step.messages.find((m) => m.role === 'user')?.content?.trim() ||
                'User message';
            turns.push({
                role: 'user',
                id: `turn-user-${step.index}`,
                step,
                text,
                stepIndex: step.index
            });
        }
        else {
            assistantBuffer.push(step);
        }
    }
    flushAssistant();
    return turns;
}
