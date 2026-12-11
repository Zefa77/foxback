import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  parseCliCommand,
  pickExportTargetSession,
  pickRescueTargetSession,
  writeIncidentReport
} from '../cli/commands';
import { DEFAULT_SETTINGS, Session } from '../src/core/types';
import { analyzeSession } from '../src/core/analyzer/registry';

function makeSession(opts: {
  id: string;
  isLive: boolean;
  minutesAgo: number;
  flagged: boolean;
}): Session {
  const ts = new Date(Date.now() - opts.minutesAgo * 60_000).toISOString();
  const steps = opts.flagged
    ? [0, 1, 2].map((i) => ({
        index: i,
        timestamp: ts,
        kind: 'command' as const,
        toolName: 'Bash',
        command: 'npm test',
        exitCode: 1,
        stderr: 'FAIL auth',
        fileChanges: [],
        messages: [],
        inputTokens: 1000,
        cacheReadTokens: 0,
        outputTokens: 100,
        costUsd: 0.2,
        contextPercent: 50,
        durationMs: 1000,
        flags: []
      }))
    : [
        {
          index: 0,
          timestamp: ts,
          kind: 'command' as const,
          toolName: 'Bash',
          command: 'npm test',
          exitCode: 0,
          fileChanges: [],
          messages: [],
          inputTokens: 1000,
          cacheReadTokens: 0,
          outputTokens: 100,
          costUsd: 0.05,
          contextPercent: 20,
          durationMs: 1000,
          flags: []
        }
      ];

  return analyzeSession(
    {
      id: opts.id,
      agentId: 'claude',
      agentLabel: 'Claude Code',
      workspaceName: opts.id,
      sourcePath: `/tmp/${opts.id}.jsonl`,
      startedAt: ts,
      updatedAt: ts,
      isLive: opts.isLive,
      steps,
      flags: [],
      totalCostUsd: 0.6,
      totalTokens: 3300,
      wastedCostUsd: 0,
      wastedSteps: 0,
      wastedDurationMs: 0,
      peakContextPercent: 50,
      fileHeat: {}
    },
    DEFAULT_SETTINGS.alerts
  );
}

describe('CLI command routing & rescue target selection', () => {
  it('routes default foxback to tui, supports rescue/autostart/test-alert/stop, and rejects removed open', () => {
    expect(parseCliCommand([])).toEqual({ command: 'tui', args: [] });
    expect(parseCliCommand(['start'])).toEqual({ command: 'start', args: [] });
    expect(parseCliCommand(['rescue'])).toEqual({ command: 'rescue', args: [] });
    expect(parseCliCommand(['export', '--anon'])).toEqual({ command: 'export', args: ['--anon'] });
    expect(parseCliCommand(['report', 'out.md'])).toEqual({ command: 'export', args: ['out.md'] });
    expect(parseCliCommand(['autostart', 'on'])).toEqual({ command: 'autostart', args: ['on'] });
    expect(parseCliCommand(['test-alert'])).toEqual({ command: 'test-alert', args: [] });
    expect(parseCliCommand(['status'])).toEqual({ command: 'status', args: [] });
    expect(parseCliCommand(['stop'])).toEqual({ command: 'stop', args: [] });
    expect(parseCliCommand(['restart'])).toEqual({ command: 'restart', args: [] });
    expect(parseCliCommand(['--supervisor'])).toEqual({ command: 'supervisor', args: [] });
    expect(parseCliCommand(['--foreground'])).toEqual({ command: 'foreground', args: [] });
    expect(parseCliCommand(['open'])).toEqual({ command: 'help', args: ['open'] });
  });

  it('picks live flagged session first, falls back to recent flagged within 30m, and ignores expired or healthy sessions', () => {
    const expired = makeSession({ id: 'old-flagged', isLive: false, minutesAgo: 45, flagged: true });
    const recentPinned = makeSession({ id: 'pinned-flagged', isLive: false, minutesAgo: 12, flagged: true });
    const liveHealthy = makeSession({ id: 'live-ok', isLive: true, minutesAgo: 1, flagged: false });
    const liveFlagged = makeSession({ id: 'live-bad', isLive: true, minutesAgo: 1, flagged: true });

    expect(pickRescueTargetSession([expired, liveHealthy])?.id).toBeUndefined();
    expect(pickRescueTargetSession([expired, recentPinned, liveHealthy])?.id).toBe('pinned-flagged');
    expect(pickRescueTargetSession([recentPinned, liveFlagged])?.id).toBe('live-bad');
  });

  it('picks export target session and writes a scrubbed Markdown incident report', () => {
    const liveHealthy = makeSession({ id: 'live-ok', isLive: true, minutesAgo: 1, flagged: false });
    const liveFlagged = makeSession({ id: 'live-bad', isLive: true, minutesAgo: 2, flagged: true });

    expect(pickExportTargetSession([liveHealthy])?.id).toBe('live-ok');
    expect(pickExportTargetSession([liveHealthy, liveFlagged])?.id).toBe('live-bad');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'foxback-export-'));
    try {
      const saved = writeIncidentReport(liveFlagged, { cwd: tmpDir, hidePaths: true });
      expect(saved.fileName).toMatch(/^foxback-report-live-bad-\d{4}-\d{2}-\d{2}\.md$/);
      expect(fs.existsSync(saved.filePath)).toBe(true);
      const diskContent = fs.readFileSync(saved.filePath, 'utf8');
      expect(diskContent).toContain('# Foxback Post-Mortem');
      expect(diskContent).toContain('## Meltdown Flags');
      expect(diskContent).toContain('## Timeline Summary');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
