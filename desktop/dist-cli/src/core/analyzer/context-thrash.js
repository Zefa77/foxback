"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.contextThrashDetector = void 0;
const scrubber_1 = require("../privacy/scrubber");
const REREAD_WINDOW_STEPS = 15;
exports.contextThrashDetector = {
    id: 'context-thrash',
    name: 'Context Thrash',
    configurable: true,
    analyze: (session, settings) => {
        const threshold = settings.contextPercentThreshold > 0 ? settings.contextPercentThreshold : 85;
        const flags = [];
        const readHistory = new Map();
        let flaggedContextRed = false;
        let flaggedContextYellow = false;
        for (const step of session.steps) {
            // A new user prompt starts a fresh task — don't carry old re-read counts across prompts
            if (step.kind === 'user') {
                readHistory.clear();
            }
            if (step.kind === 'edit') {
                for (const fc of step.fileChanges) {
                    for (const key of Array.from(readHistory.keys())) {
                        if (key === fc.path || key.startsWith(`${fc.path}::`)) {
                            readHistory.delete(key);
                        }
                    }
                }
            }
            if (step.kind === 'read' && step.readTarget) {
                const rangeKey = step.readRange?.trim() || 'full';
                const key = `${step.readTarget}::${rangeKey}`;
                const prev = (readHistory.get(key) ?? []).filter((idx) => step.index - idx <= REREAD_WINDOW_STEPS);
                const next = [...prev, step.index];
                readHistory.set(key, next);
                const count = next.length;
                const rangeLabel = step.readRange ? ` (lines ${step.readRange})` : '';
                if (count === 3) {
                    flags.push({
                        id: `reread-${step.index}`,
                        detectorId: 'context-thrash',
                        title: 'RE-READ THRASH',
                        severity: 'red',
                        stepIndex: step.index,
                        detail: `Re-read ${step.readTarget}${rangeLabel} ${count} times without making edits`,
                        wastedUsd: step.costUsd,
                        evidenceSteps: [...next],
                        proofSnippet: (0, scrubber_1.scrubSecrets)(`${step.readTarget}${rangeLabel} read ${count}× without edits`)
                    });
                }
                else if (count === 2) {
                    flags.push({
                        id: `reread-warn-${step.index}`,
                        detectorId: 'context-thrash',
                        title: 'REPEATED READ',
                        severity: 'yellow',
                        stepIndex: step.index,
                        detail: `Re-read ${step.readTarget}${rangeLabel} twice`,
                        evidenceSteps: [...next]
                    });
                }
            }
            if (!flaggedContextRed && step.contextPercent > threshold) {
                flaggedContextRed = true;
                flags.push({
                    id: `ctx-red-${step.index}`,
                    detectorId: 'context-thrash',
                    title: 'CONTEXT FULL',
                    severity: 'red',
                    stepIndex: step.index,
                    detail: `Context window hit ${step.contextPercent}% (threshold ${threshold}%)`,
                    wastedUsd: step.costUsd,
                    evidenceSteps: [step.index],
                    proofSnippet: `Memory reached ${step.contextPercent}% at step ${step.index + 1}`
                });
            }
            else if (!flaggedContextYellow &&
                !flaggedContextRed &&
                step.contextPercent >= Math.max(50, threshold - 15)) {
                flaggedContextYellow = true;
                flags.push({
                    id: `ctx-yellow-${step.index}`,
                    detectorId: 'context-thrash',
                    title: 'HIGH CONTEXT',
                    severity: 'yellow',
                    stepIndex: step.index,
                    detail: `Context window at ${step.contextPercent}%`,
                    evidenceSteps: [step.index]
                });
            }
        }
        return flags;
    }
};
