"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.costSpikeDetector = void 0;
exports.costSpikeDetector = {
    id: 'cost-spike',
    name: 'Cost & Budget Spikes',
    configurable: true,
    analyze: (session, settings) => {
        const capEnabled = Boolean(settings.dollarCapEnabled);
        const cap = settings.dollarCapUsd > 0 ? settings.dollarCapUsd : 2.0;
        const flags = [];
        let runningCost = 0;
        let warnedCap = false;
        let crossedCap = false;
        const priorNonZeroCosts = [];
        for (let i = 0; i < session.steps.length; i++) {
            const step = session.steps[i];
            const stepCost = Number.isFinite(step.costUsd) ? step.costUsd : 0;
            runningCost += stepCost;
            if (capEnabled) {
                if (!crossedCap && runningCost >= cap) {
                    crossedCap = true;
                    flags.push({
                        id: `cost-cap-${step.index}`,
                        detectorId: 'cost-spike',
                        title: 'BUDGET CAP CROSSED',
                        severity: 'red',
                        stepIndex: step.index,
                        detail: `Session spend reached ~$${runningCost.toFixed(2)} (cap $${cap.toFixed(2)})`,
                        wastedUsd: stepCost,
                        evidenceSteps: [step.index],
                        proofSnippet: `Step ${step.index + 1} (${step.toolName}): +$${stepCost.toFixed(2)} -> total $${runningCost.toFixed(2)}`
                    });
                }
                else if (!warnedCap && !crossedCap && runningCost >= cap * 0.8) {
                    warnedCap = true;
                    flags.push({
                        id: `cost-warn-${step.index}`,
                        detectorId: 'cost-spike',
                        title: 'APPROACHING CAP',
                        severity: 'yellow',
                        stepIndex: step.index,
                        detail: `Session spend at ~$${runningCost.toFixed(2)} (80% of $${cap.toFixed(2)} cap)`,
                        evidenceSteps: [step.index]
                    });
                }
            }
            if (i >= 5 && priorNonZeroCosts.length >= 3) {
                const sorted = [...priorNonZeroCosts].sort((a, b) => a - b);
                const median = sorted[Math.floor(sorted.length / 2)];
                if (median > 0 && stepCost >= 0.5 && stepCost >= median * 4) {
                    flags.push({
                        id: `cost-spike-${step.index}`,
                        detectorId: 'cost-spike',
                        title: 'COST SPIKE',
                        severity: 'red',
                        stepIndex: step.index,
                        detail: `Single step cost ~$${stepCost.toFixed(2)} (${(stepCost / median).toFixed(1)}× normal step median)`,
                        wastedUsd: stepCost,
                        evidenceSteps: [step.index],
                        proofSnippet: `Step ${step.index + 1} (${step.toolName}): $${stepCost.toFixed(2)} vs $${median.toFixed(2)} median`
                    });
                }
            }
            if (stepCost > 0) {
                priorNonZeroCosts.push(stepCost);
            }
        }
        return flags;
    }
};
