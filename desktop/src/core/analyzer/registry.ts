import { AlertSettings, DEFAULT_SETTINGS, DetectorPlugin, MeltdownFlag, Session } from '../types';
import { thinkingLoopDetector } from './thinking-loop';
import { retryLoopDetector } from './retry-loop';
import { costSpikeDetector } from './cost-spike';
import { riskyShortcutDetector } from './risky-shortcut';
import { contextThrashDetector } from './context-thrash';
import { massDeletionDetector } from './mass-deletion';

export const DETECTOR_PLUGINS: DetectorPlugin[] = [
  thinkingLoopDetector,
  retryLoopDetector,
  costSpikeDetector,
  riskyShortcutDetector,
  contextThrashDetector,
  massDeletionDetector
];

export function analyzeSession(
  session: Session,
  settings: AlertSettings = DEFAULT_SETTINGS.alerts
): Session {
  // Clone steps cleanly so analyzeSession is pure and idempotent
  const steps = session.steps.map((s) => ({ ...s, flags: [] as MeltdownFlag[] }));
  const working: Session = {
    ...session,
    steps,
    flags: [],
    fileHeat: {}
  };

  let peakContextPercent = 0;
  for (const step of steps) {
    if (step.contextPercent > peakContextPercent) peakContextPercent = step.contextPercent;
    for (const fc of step.fileChanges) {
      working.fileHeat[fc.path] = (working.fileHeat[fc.path] || 0) + 1;
    }
  }
  working.peakContextPercent = peakContextPercent;

  const allFlags: MeltdownFlag[] = [];
  for (const detector of DETECTOR_PLUGINS) {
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
