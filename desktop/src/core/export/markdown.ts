import { Session } from '../types';
import { anonymizePaths, scrubSecrets } from '../privacy/scrubber';

export interface ExportOptions {
  hidePaths?: boolean;
}

export function buildMarkdownPostMortem(session: Session, options: ExportOptions = {}): string {
  const hide = Boolean(options.hidePaths);
  const title = hide ? `${session.agentLabel} Session` : `${session.agentLabel} · ${session.workspaceName}`;
  const redFlags = session.flags.filter((f) => f.severity === 'red');
  const yellowFlags = session.flags.filter((f) => f.severity === 'yellow');

  const lines: string[] = [
    `# Foxback Post-Mortem — ${title}`,
    '',
    `- **Agent:** ${session.agentLabel}`,
    `- **Steps:** ${session.steps.length} (${session.wastedSteps} wasted)`,
    `- **Estimated Spend:** ~$${session.totalCostUsd.toFixed(2)} (~$${session.wastedCostUsd.toFixed(2)} wasted)`,
    `- **Peak Context:** ${session.peakContextPercent}%`,
    `- **Meltdowns Caught:** ${redFlags.length} red · ${yellowFlags.length} yellow`,
    ''
  ];

  if (redFlags.length > 0) {
    lines.push('## Meltdown Flags', '');
    for (const f of redFlags) {
      const detail = hide ? anonymizePaths(f.detail, session.workspaceName) : f.detail;
      lines.push(`- **Step ${f.stepIndex + 1} · ${f.title}:** ${detail}`);
    }
    lines.push('');
  }

  lines.push('## Timeline Summary', '', '| Step | Tool | Cost | Context | Flags |', '|---:|---|---:|---:|---|');
  for (const step of session.steps) {
    const flagSummary = step.flags.map((f) => f.title).join(', ') || '—';
    lines.push(
      `| ${step.index + 1} | ${step.toolName} | ~$${step.costUsd.toFixed(2)} | ${step.contextPercent}% | ${flagSummary} |`
    );
  }
  lines.push('', '_Generated 100% locally with Foxback._');

  return scrubSecrets(lines.join('\n'));
}
