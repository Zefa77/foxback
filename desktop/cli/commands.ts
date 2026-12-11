import fs from 'node:fs';
import path from 'node:path';
import { buildMarkdownPostMortem } from '../src/core/export/markdown';
import { Session } from '../src/core/types';
import { FLAGGED_PIN_MS } from './watcher';

export type CliCommandName =
  | 'tui'
  | 'start'
  | 'rescue'
  | 'export'
  | 'autostart'
  | 'test-alert'
  | 'status'
  | 'stop'
  | 'restart'
  | 'foreground'
  | 'supervisor'
  | 'help';

export interface ParsedCliCommand {
  command: CliCommandName;
  args: string[];
}

export function parseCliCommand(argv: string[]): ParsedCliCommand {
  if (argv.length === 0) {
    return { command: 'tui', args: [] };
  }
  const first = argv[0].toLowerCase();
  const rest = argv.slice(1);

  switch (first) {
    case 'tui':
    case 'ui':
    case 'watch':
      return { command: 'tui', args: rest };
    case 'start':
    case 'run':
      return { command: 'start', args: rest };
    case 'rescue':
      return { command: 'rescue', args: rest };
    case 'export':
    case 'report':
      return { command: 'export', args: rest };
    case 'autostart':
      return { command: 'autostart', args: rest };
    case 'test-alert':
    case 'test-popup':
      return { command: 'test-alert', args: rest };
    case 'status':
    case 'alerts':
      return { command: 'status', args: rest };
    case 'stop':
      return { command: 'stop', args: rest };
    case 'restart':
      return { command: 'restart', args: rest };
    case '--foreground':
    case 'fg':
      return { command: 'foreground', args: rest };
    case '--supervisor':
      return { command: 'supervisor', args: rest };
    case '-h':
    case '--help':
    case 'help':
      return { command: 'help', args: rest };
    default:
      return { command: 'help', args: argv };
  }
}

/**
 * Picks the best target session for `foxback rescue`:
 * 1. Most recently updated LIVE session with a red flag
 * 2. Fallback: most recently updated red-flagged session within 30 minutes
 */
export function pickRescueTargetSession(
  sessions: Session[],
  dismissedIds: string[] = [],
  now = Date.now()
): Session | null {
  const dismissed = new Set(dismissedIds);
  const redFlagged = sessions
    .filter((s) => !s.isSample && !dismissed.has(s.id))
    .filter((s) => s.flags.some((f) => f.severity === 'red'))
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));

  const live = redFlagged.find((s) => s.isLive);
  if (live) return live;

  const recentPinned = redFlagged.find((s) => {
    const updatedMs = Date.parse(s.updatedAt) || 0;
    return now - updatedMs < FLAGGED_PIN_MS;
  });
  return recentPinned ?? null;
}

/**
 * Picks the best target session for `foxback export`:
 * 1. Live or recent red-flagged session
 * 2. Fallback: most recently updated real session
 */
export function pickExportTargetSession(
  sessions: Session[],
  dismissedIds: string[] = [],
  now = Date.now()
): Session | null {
  const flagged = pickRescueTargetSession(sessions, dismissedIds, now);
  if (flagged) return flagged;
  const dismissed = new Set(dismissedIds);
  const real = sessions
    .filter((s) => !s.isSample && !dismissed.has(s.id))
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
  return real[0] ?? null;
}

export function buildDefaultReportFilename(session: Session, now = new Date()): string {
  const slug = (session.workspaceName || session.agentId || 'session')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'session';
  const datePart = now.toISOString().slice(0, 10);
  return `foxback-report-${slug}-${datePart}.md`;
}

export function writeIncidentReport(
  session: Session,
  opts?: { outputPath?: string; cwd?: string; hidePaths?: boolean }
): { filePath: string; fileName: string; markdown: string } {
  const markdown = buildMarkdownPostMortem(session, { hidePaths: Boolean(opts?.hidePaths) });
  const baseDir = opts?.cwd ?? process.cwd();
  const rawTarget = opts?.outputPath?.trim();
  const filePath = rawTarget
    ? path.isAbsolute(rawTarget)
      ? rawTarget
      : path.resolve(baseDir, rawTarget)
    : path.join(baseDir, buildDefaultReportFilename(session));
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, markdown, 'utf8');
  return { filePath, fileName: path.basename(filePath), markdown };
}
