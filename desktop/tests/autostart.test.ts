import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  isRunningFromNpxCache,
  enableAutostart,
  buildMacLaunchAgentPlist,
  buildLinuxSystemdUnit
} from '../cli/autostart';
import {
  markIntentionalStop,
  clearIntentionalStop,
  isIntentionallyStopped,
  runSupervisorLoop
} from '../cli/supervisor';

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foxback-autostart-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('autostart & crash-restart supervisor', () => {
  it('detects npx cache and temp paths and refuses autostart with global install instructions', () => {
    expect(
      isRunningFromNpxCache(
        'C:\\Users\\me\\AppData\\Local\\npm-cache\\_npx\\abc123\\node_modules\\foxback\\dist-cli\\cli\\foxback.js'
      )
    ).toBe(true);
    expect(
      isRunningFromNpxCache('/Users/me/.npm/_npx/999/node_modules/foxback/dist-cli/cli/foxback.js')
    ).toBe(true);
    expect(
      isRunningFromNpxCache('/usr/local/lib/node_modules/foxback/dist-cli/cli/foxback.js')
    ).toBe(false);
    expect(
      isRunningFromNpxCache('C:\\Users\\me\\AppData\\Roaming\\npm\\node_modules\\foxback\\dist-cli\\cli\\foxback.js')
    ).toBe(false);

    const res = enableAutostart({
      scriptPath: 'C:\\Users\\me\\AppData\\Local\\npm-cache\\_npx\\abc\\node_modules\\foxback\\dist-cli\\cli\\foxback.js'
    });
    expect(res.ok).toBe(false);
    expect(res.message).toContain('npm install -g foxback');
  });

  it('generates macOS LaunchAgent and Linux systemd units that restart on crash only', () => {
    const plist = buildMacLaunchAgentPlist('/usr/local/bin/node', '/usr/local/lib/node_modules/foxback/dist-cli/cli/foxback.js');
    expect(plist).toContain('<key>SuccessfulExit</key>');
    expect(plist).toContain('<false/>');
    expect(plist).toContain('--foreground');

    const unit = buildLinuxSystemdUnit('/usr/bin/node', '/usr/lib/node_modules/foxback/dist-cli/cli/foxback.js');
    expect(unit).toContain('Restart=on-failure');
    expect(unit).toContain('--foreground');
  });

  it('restarts crashed daemon in Windows supervisor loop and stays stopped after foxback stop', async () => {
    const dataDir = makeTempDir();
    expect(isIntentionallyStopped(dataDir)).toBe(false);

    let launches = 0;
    await runSupervisorLoop({
      daemonScript: 'fake.js',
      dataDir,
      backoffMs: [1, 1, 1],
      runChild: async () => {
        launches++;
        if (launches === 1) return 1; // simulated crash -> must restart
        if (launches === 2) {
          markIntentionalStop(dataDir);
          return 0; // clean stop -> must NOT restart
        }
        return 0;
      }
    });

    expect(launches).toBe(2);
    expect(isIntentionallyStopped(dataDir)).toBe(true);

    // Starting supervisor while stop marker is present must exit immediately with 0 launches
    let launchesWhileStopped = 0;
    await runSupervisorLoop({
      daemonScript: 'fake.js',
      dataDir,
      backoffMs: [1],
      runChild: async () => {
        launchesWhileStopped++;
        return 0;
      }
    });
    expect(launchesWhileStopped).toBe(0);

    clearIntentionalStop(dataDir);
    expect(isIntentionallyStopped(dataDir)).toBe(false);
  });
});
