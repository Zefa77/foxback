"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DETECTOR_PLUGINS = void 0;
exports.analyzeSession = analyzeSession;
const types_1 = require("../types");
const thinking_loop_1 = require("./thinking-loop");
const retry_loop_1 = require("./retry-loop");
const cost_spike_1 = require("./cost-spike");
const risky_shortcut_1 = require("./risky-shortcut");
const context_thrash_1 = require("./context-thrash");
const mass_deletion_1 = require("./mass-deletion");
exports.DETECTOR_PLUGINS = [
    thinking_loop_1.thinkingLoopDetector,
    retry_loop_1.retryLoopDetector,
    cost_spike_1.costSpikeDetector,
    risky_shortcut_1.riskyShortcutDetector,
    context_thrash_1.contextThrashDetector,
    mass_deletion_1.massDeletionDetector
];
function analyzeSession(session, settings = types_1.DEFAULT_SETTINGS.alerts) {
    // Clone steps cleanly so analyzeSession is pure and idempotent
    const steps = session.steps.map((s) => ({ ...s, flags: [] }));
    const working = {
        ...session,
        steps,
        flags: [],
        fileHeat: {}
    };
    let peakContextPercent = 0;
    for (const step of steps) {
        if (step.contextPercent > peakContextPercent)
            peakContextPercent = step.contextPercent;
        for (const fc of step.fileChanges) {
            working.fileHeat[fc.path] = (working.fileHeat[fc.path] || 0) + 1;
        }
    }
    working.peakContextPercent = peakContextPercent;
    const allFlags = [];
    for (const detector of exports.DETECTOR_PLUGINS) {
        const found = detector.analyze(working, settings);
        for (const flag of found) {
            allFlags.push(flag);
            const targetStep = steps[flag.stepIndex];
            if (targetStep) {
                targetStep.flags.push(flag);
            }
        }
    }
    // Wasted spend = sum of steps from the first red flag onward (or flagged steps)
    const firstRedStep = allFlags
        .filter((f) => f.severity === 'red')
        .reduce((min, f) => Math.min(min, f.stepIndex), Number.POSITIVE_INFINITY);
    let wastedCostUsd = 0;
    let wastedSteps = 0;
    let wastedDurationMs = 0;
    if (Number.isFinite(firstRedStep)) {
        for (let i = firstRedStep; i < steps.length; i++) {
            wastedCostUsd += Number.isFinite(steps[i].costUsd) ? steps[i].costUsd : 0;
            wastedSteps += 1;
            wastedDurationMs += steps[i].durationMs || 0;
        }
    }
    working.flags = allFlags;
    working.wastedCostUsd = Number(wastedCostUsd.toFixed(4));
    working.wastedSteps = wastedSteps;
    working.wastedDurationMs = wastedDurationMs;
    return working;
}
