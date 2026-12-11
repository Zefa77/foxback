import { DetectorPlugin, MeltdownFlag } from '../types';
import { scrubSecrets } from '../privacy/scrubber';

function normalizeErrorSignature(stderr?: string, stdout?: string, exitCode?: number): string {
  const raw = (stderr?.trim() || stdout?.trim() || '').slice(0, 1400);
  if (!raw) return `exit:${exitCode ?? 1}`;
  const meaningful = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\x1b\[[0-9;]*m/g, '').trim())
    .filter(Boolean)
    .filter((l) => !/^>\s/.test(l) && !/^run\s+v\d/i.test(l) && !/^npm\s+(?:err!|error)\s+code\b/i.test(l));
  const picked = (meaningful.length > 0 ? meaningful : raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
    .slice(0, 5)
    .join(' ');
  const normalized = picked
    .replace(/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, '')
    .replace(/\b\d+ms\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 240);
  return normalized || `exit:${exitCode ?? 1}`;
}

function extractProofSnippet(stderr?: string, stdout?: string): string | undefined {
  const raw = (stderr?.trim() || stdout?.trim() || '');
  if (!raw) return undefined;
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join('\n');
  return lines ? scrubSecrets(lines.slice(0, 220)) : undefined;
}

export const retryLoopDetector: DetectorPlugin = {
  id: 'retry-loop',
  name: 'Retry Loops',
  configurable: true,
  analyze: (session, settings) => {
    const threshold = Math.max(2, settings.retryLoopCount || 3);
    const flags: MeltdownFlag[] = [];
    const cmdStreaks = new Map<string, { sig: string; steps: number[]; cost: number }>();
    const recentFileEdits = new Map<string, number[]>();
    const recentFailSteps: number[] = [];
    const flaggedThrashFiles = new Set<string>();

    for (const step of session.steps) {
      if (step.kind === 'command' && step.command) {
        const key = step.command.trim().toLowerCase();
        if (step.exitCode !== undefined && step.exitCode !== 0) {
          recentFailSteps.push(step.index);
          const sig = normalizeErrorSignature(step.stderr, step.stdout, step.exitCode);
          const prev = cmdStreaks.get(key);
          const next =
            prev && prev.sig === sig
              ? { sig, steps: [...prev.steps, step.index], cost: prev.cost + (step.costUsd || 0) }
              : { sig, steps: [step.index], cost: step.costUsd || 0 };
          cmdStreaks.set(key, next);

          const count = next.steps.length;
          const proof = extractProofSnippet(step.stderr, step.stdout);
          if (count === threshold) {
            flags.push({
              id: `retry-cmd-${step.index}`,
              detectorId: 'retry-loop',
              title: 'RETRY LOOP',
              severity: 'red',
              stepIndex: step.index,
              detail: `Command failed ${count} times in a row with the same error: "${step.command.slice(0, 80)}"`,
              wastedUsd: Number(next.cost.toFixed(4)),
              evidenceSteps: [...next.steps],
              proofSnippet: proof
            });
          } else if (count === threshold - 1 && threshold >= 3) {
            flags.push({
              id: `retry-cmd-warn-${step.index}`,
              detectorId: 'retry-loop',
              title: 'REPEAT FAILURE',
              severity: 'yellow',
              stepIndex: step.index,
              detail: `Command failed ${count} times with the same error: "${step.command.slice(0, 80)}"`,
              evidenceSteps: [...next.steps],
              proofSnippet: proof
            });
          }
        } else if (step.exitCode === 0) {
          cmdStreaks.delete(key);
          recentFailSteps.length = 0;
        }
      }

      if (step.kind === 'edit') {
        const windowSize = Math.max(8, threshold * 2 + 2);
        for (const fc of step.fileChanges) {
          const history = (recentFileEdits.get(fc.path) ?? []).filter(
            (idx) => step.index - idx <= windowSize
          );
          history.push(step.index);
          recentFileEdits.set(fc.path, history);

          const hasRecentFail = recentFailSteps.some(
            (idx) => step.index - idx <= windowSize
          );
          if (
            history.length >= threshold + 1 &&
            hasRecentFail &&
            !flaggedThrashFiles.has(fc.path)
          ) {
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
              proofSnippet: scrubSecrets(fc.path)
            });
          }
        }
      }
    }

    return flags;
  }
};
