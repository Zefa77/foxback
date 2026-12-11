import { Session } from '../types';
import { scrubSecrets } from '../privacy/scrubber';

export interface RescuePromptOptions {
  mode: 'nudge' | 'fresh';
  steerNote?: string;
}

export function buildRescuePrompt(
  session: Session,
  rewindStepIndex: number,
  options: RescuePromptOptions
): string {
  const safeIdx = Math.max(0, Math.min(rewindStepIndex, Math.max(0, session.steps.length - 1)));
  const stepNum = safeIdx + 1;
  const priorSteps = session.steps.slice(0, safeIdx + 1);
  const laterFlags = session.flags.filter((f) => f.stepIndex >= safeIdx);
  const allRelevantFlags = laterFlags.length > 0 ? laterFlags : session.flags;

  const touchedFiles = Array.from(
    new Set(
      priorSteps.flatMap((s) => [
        ...s.fileChanges.map((fc) => fc.path),
        ...(s.readTarget ? [s.readTarget] : [])
      ])
    )
  ).slice(0, 10);

  const pitfalls = allRelevantFlags
    .filter((f) => f.severity === 'red')
    .slice(0, 5)
    .map((f) => `- Avoid: ${f.title} (${f.detail})`);

  const steer = options.steerNote?.trim();

  if (options.mode === 'nudge') {
    const lines: string[] = [
      `Stop and rewind your approach back to Step ${stepNum} (${priorSteps[safeIdx]?.toolName ?? 'previous checkpoint'}).`
    ];
    if (steer) {
      lines.push('', `Direction: ${steer}`);
    }
    if (pitfalls.length > 0) {
      lines.push('', 'Do not repeat these mistakes:', ...pitfalls);
    }
    lines.push('', 'Keep all existing tests intact and verify with a clean test run before finishing.');
    return scrubSecrets(lines.join('\n'));
  }

  // Fresh 0%-context session handoff
  const firstUserMsg = session.steps
    .flatMap((s) => s.messages)
    .find((m) => m.role === 'user')?.content;

  const lines: string[] = [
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

  lines.push('Start cleanly from the current repo state and verify your fix with tests.');
  return scrubSecrets(lines.join('\n'));
}
