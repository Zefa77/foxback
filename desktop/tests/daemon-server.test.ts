import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startFoxbackServer, FoxbackServerHandle } from '../cli/server';

const handles: FoxbackServerHandle[] = [];
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foxback-daemon-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (handles.length > 0) {
    await handles.pop()!.close();
  }
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('foxback background daemon server', () => {
  it('serves health, state, settings updates, mute, pause, and Open JSON import over localhost', async () => {
    const dir = makeTempDir();
    const server = await startFoxbackServer({
      port: 0,
      homeDir: dir,
      dataDir: path.join(dir, '.foxback'),
      enableOsNotifications: false
    });
    handles.push(server);

    const base = `http://127.0.0.1:${server.port}`;

    const healthRes = await fetch(`${base}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; pid: number };
    expect(health.ok).toBe(true);
    expect(health.pid).toBe(process.pid);

    const stateRes = await fetch(`${base}/api/state`);
    expect(stateRes.status).toBe(200);
    const state = (await stateRes.json()) as { sessions: unknown[]; paused: boolean };
    expect(state.sessions.length).toBeGreaterThanOrEqual(2); // built-in samples
    expect(state.paused).toBe(false);

    // Pause toggle
    await fetch(`${base}/api/paused`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paused: true })
    });
    const afterPause = (await (await fetch(`${base}/api/state`)).json()) as { paused: boolean };
    expect(afterPause.paused).toBe(true);

    // Import Open JSON
    const importRes = await fetch(`${base}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'demo.json',
        raw: JSON.stringify({
          workspaceName: 'daemon-import',
          steps: [{ toolName: 'Bash', command: 'npm test', exitCode: 0 }]
        })
      })
    });
    expect(importRes.status).toBe(200);
    const imported = (await importRes.json()) as { workspaceName: string };
    expect(imported.workspaceName).toBe('daemon-import');

    // Dismiss endpoint
    const dismissRes = await fetch(`${base}/api/dismiss`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 'sess-123' })
    });
    expect(dismissRes.status).toBe(200);
    const afterDismiss = (await (await fetch(`${base}/api/state`)).json()) as {
      dismissedSessionIds: string[];
    };
    expect(afterDismiss.dismissedSessionIds).toContain('sess-123');

    // Local web UI static serving is removed -> root returns 404 JSON
    const rootRes = await fetch(`${base}/`);
    expect(rootRes.status).toBe(404);
    expect(rootRes.headers.get('content-type')).toContain('application/json');

    // Partial POST /api/settings merges safely with defaults instead of crashing
    const partialRes = await fetch(`${base}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alerts: { dollarCapEnabled: true } })
    });
    expect(partialRes.status).toBe(200);
    const afterSettings = (await (await fetch(`${base}/api/state`)).json()) as {
      settings: { alerts: { dollarCapEnabled: boolean; retryLoopCount: number }; watchers: Record<string, unknown> };
    };
    expect(afterSettings.settings.alerts.dollarCapEnabled).toBe(true);
    expect(afterSettings.settings.alerts.retryLoopCount).toBe(3);
    expect(afterSettings.settings.watchers).toBeDefined();
  });
});
