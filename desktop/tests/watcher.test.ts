import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadSettings, saveSettings } from '../cli/store';
import { SessionWatcher } from '../cli/watcher';
import { DEFAULT_SETTINGS, MeltdownFlag, Session } from '../src/core/types';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foxback-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('settings store & passive session watcher', () => {
  it('loads default settings when file is missing or corrupt and round-trips saved settings', () => {
    const dir = makeTempDir();
    const cfgPath = path.join(dir, 'settings.json');
    expect(loadSettings(cfgPath)).toEqual(DEFAULT_SETTINGS);

    fs.writeFileSync(cfgPath, '{corrupt json', 'utf8');
    expect(loadSettings(cfgPath)).toEqual(DEFAULT_SETTINGS);

    const custom = {
      ...DEFAULT_SETTINGS,
      theme: 'light' as const,
      alerts: { ...DEFAULT_SETTINGS.alerts, dollarCapUsd: 4.5 }
    };
    saveSettings(cfgPath, custom);
    expect(loadSettings(cfgPath)).toEqual(custom);
  });

  it('ignores non-existent agent dirs, discovers jsonl files, and deduplicates/respects mute on OS alerts', async () => {
    const dir = makeTempDir();
    const codexDir = path.join(dir, 'codex-logs');
    fs.mkdirSync(codexDir, { recursive: true });

    const logFile = path.join(codexDir, 'run-1.jsonl');
    const failLine = (ord: number) =>
      JSON.stringify({
        timestamp: new Date().toISOString(),
        ordinal: ord,
        type: 'exec_command',
        payload: { command: 'npm test', exit_code: 1, stderr: 'FAIL' },
        metadata: { workspace: 'payments', model: 'o3-mini', input_tokens: 4000, output_tokens: 100 }
      });

    // Start with 2 failures (Yellow Warning only — must NOT fire OS alert)
    fs.writeFileSync(logFile, [failLine(1), failLine(2)].join('\n') + '\n', 'utf8');

    const alerts: Array<{ session: Session; flag: MeltdownFlag }> = [];
    const settings = {
      ...DEFAULT_SETTINGS,
      watchers: {
        claude: { enabled: true, customDir: path.join(dir, 'does-not-exist-claude') },
        codex: { enabled: true, customDir: codexDir },
        antigravity: { enabled: false, customDir: '' }
      }
    };

    const watcher = new SessionWatcher({
      homeDir: dir,
      settings,
      onAlert: (a) => alerts.push(a),
      onChange: () => {}
    });

    await watcher.scanOnce();
    const realSessions = watcher.getSessions().filter((s) => !s.isSample);
    expect(realSessions).toHaveLength(1);
    expect(realSessions[0].workspaceName).toBe('payments');
    expect(alerts).toHaveLength(0); // Yellow warning never triggers OS notification

    // Append 3rd failure -> triggers 1 Red Alert
    fs.appendFileSync(logFile, failLine(3) + '\n', 'utf8');
    await watcher.ingestFile(logFile, 'codex', true);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].flag.severity).toBe('red');

    // Re-ingest same file -> must NOT spam duplicate notification
    await watcher.ingestFile(logFile, 'codex', true);
    expect(alerts).toHaveLength(1);

    // Mute session and append destructive command -> 0 new alerts, but flag is recorded
    watcher.setMuted(realSessions[0].id, true);
    fs.appendFileSync(
      logFile,
      JSON.stringify({
        timestamp: new Date().toISOString(),
        ordinal: 4,
        type: 'exec_command',
        payload: { command: 'rm -rf ./src', exit_code: 0 },
        metadata: { workspace: 'payments' }
      }) + '\n',
      'utf8'
    );
    await watcher.ingestFile(logFile, 'codex', true);
    expect(alerts).toHaveLength(1);
    const updated = watcher.getSessions().find((s) => s.id === realSessions[0].id)!;
    expect(updated.flags.some((f) => f.detectorId === 'risky-shortcut')).toBe(true);

    await watcher.stop();
  });

  it('pins red-flagged sessions for 30 minutes and persists mutes and dismissals across restarts', async () => {
    const dir = makeTempDir();
    const codexDir = path.join(dir, '.codex', 'sessions');
    fs.mkdirSync(codexDir, { recursive: true });
    const statePath = path.join(dir, '.foxback', 'state.json');

    const flaggedFile = path.join(codexDir, 'flagged.jsonl');
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const lines = [1, 2, 3].map((i) =>
      JSON.stringify({
        timestamp: fifteenMinAgo,
        ordinal: i,
        type: 'exec_command',
        payload: { command: 'npm test', exit_code: 1, stderr: 'FAIL same error' },
        metadata: { workspace: 'pinned-repo' }
      })
    );
    fs.writeFileSync(flaggedFile, lines.join('\n') + '\n', 'utf8');
    const oldTime = new Date(Date.now() - 15 * 60 * 1000);
    fs.utimesSync(flaggedFile, oldTime, oldTime);

    const healthyFile = path.join(codexDir, 'healthy.jsonl');
    fs.writeFileSync(
      healthyFile,
      JSON.stringify({
        timestamp: fifteenMinAgo,
        ordinal: 1,
        type: 'exec_command',
        payload: { command: 'npm test', exit_code: 0 },
        metadata: { workspace: 'idle-repo' }
      }) + '\n',
      'utf8'
    );
    fs.utimesSync(healthyFile, oldTime, oldTime);

    const settings = {
      ...DEFAULT_SETTINGS,
      watchers: {
        claude: { enabled: false, customDir: '' },
        codex: { enabled: true, customDir: codexDir },
        antigravity: { enabled: false, customDir: '' }
      }
    };

    const watcher = new SessionWatcher({
      homeDir: dir,
      settings,
      statePath,
      onAlert: () => {},
      onChange: () => {}
    });

    await watcher.scanOnce();
    const visible = watcher.getVisibleSessions();
    expect(visible.map((s) => s.workspaceName)).toEqual(['pinned-repo']);

    const pinnedId = visible[0].id;
    watcher.setMuted(pinnedId, true);
    watcher.dismissSession(pinnedId);
    expect(watcher.getVisibleSessions()).toHaveLength(0);
    await watcher.stop();

    // Restart watcher with same statePath -> mute & dismissal persist
    const watcher2 = new SessionWatcher({
      homeDir: dir,
      settings,
      statePath,
      onAlert: () => {},
      onChange: () => {}
    });
    await watcher2.scanOnce();
    expect(watcher2.getMutedIds()).toContain(pinnedId);
    expect(watcher2.getDismissedIds()).toContain(pinnedId);
    expect(watcher2.getVisibleSessions()).toHaveLength(0);
    await watcher2.stop();
  });

  it('preserves the opening chat title even when a transcript exceeds the 512KB tail window', async () => {
    const dir = makeTempDir();
    const brainLogsDir = path.join(dir, 'brain', '8c0e49e5-498f-471a-86b2-c90bdf406f91', '.system_generated', 'logs');
    fs.mkdirSync(brainLogsDir, { recursive: true });
    const transcriptFile = path.join(brainLogsDir, 'transcript.jsonl');

    const now = new Date().toISOString();
    const firstLine = JSON.stringify({
      created_at: now,
      type: 'USER_INPUT',
      source: 'USER_EXPLICIT',
      content: '<USER_REQUEST>\nRefactor payment webhook retries\n</USER_REQUEST>'
    });
    const fillerPayload = 'x'.repeat(20_000);
    const fillerLine = JSON.stringify({
      created_at: now,
      type: 'PLANNER_RESPONSE',
      content: fillerPayload,
      input_tokens: 1000,
      output_tokens: 50
    });
    // Write > 600KB so watcher tails the last 512KB and must recover title from the head
    const lines = [firstLine, ...Array.from({ length: 32 }, () => fillerLine)];
    fs.writeFileSync(transcriptFile, lines.join('\n') + '\n', 'utf8');

    const settings = {
      ...DEFAULT_SETTINGS,
      watchers: {
        claude: { enabled: false, customDir: '' },
        codex: { enabled: false, customDir: '' },
        antigravity: { enabled: true, customDir: path.join(dir, 'brain') },
        gemini: { enabled: false, customDir: '' },
        cursor: { enabled: false, customDir: '' }
      }
    };

    const watcher = new SessionWatcher({
      homeDir: dir,
      settings,
      onAlert: () => {},
      onChange: () => {}
    });

    await watcher.scanOnce();
    const real = watcher.getSessions().filter((s) => !s.isSample);
    expect(real).toHaveLength(1);
    expect(real[0].workspaceName).toBe('agy-8c0e49e5');
    expect(real[0].title).toBe('Refactor payment webhook retries');
    await watcher.stop();
  });
});
