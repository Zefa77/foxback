import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function stoppedFilePath(dataDir: string): string {
  return path.join(dataDir, 'stopped');
}

export function markIntentionalStop(dataDir: string): void {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(stoppedFilePath(dataDir), new Date().toISOString(), 'utf8');
}

export function clearIntentionalStop(dataDir: string): void {
  const fp = stoppedFilePath(dataDir);
  try {
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch {
    // ignore
  }
}

export function isIntentionallyStopped(dataDir: string): boolean {
  return fs.existsSync(stoppedFilePath(dataDir));
}

export interface SupervisorOptions {
  daemonScript: string;
  dataDir: string;
  backoffMs?: number[];
  maxRapidCrashes?: number;
  runChild?: () => Promise<number>;
}

function defaultRunChild(daemonScript: string): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [daemonScript, '--foreground'], {
      stdio: 'ignore',
      windowsHide: true,
      env: { ...process.env, FOXBACK_DAEMON: '1' }
    });
    child.on('exit', (code) => resolve(code ?? 1));
    child.on('error', () => resolve(1));
  });
}

/**
 * Lightweight crash-restart supervisor (used on Windows).
 * Restarts the daemon if it crashes (non-zero exit), and exits cleanly
 * without restarting when `foxback stop` writes the stopped marker or
 * the daemon exits with code 0.
 */
export async function runSupervisorLoop(opts: SupervisorOptions): Promise<void> {
  const backoff = opts.backoffMs ?? [1000, 2000, 5000, 15000];
  const maxRapidCrashes = opts.maxRapidCrashes ?? 5;
  const runChild = opts.runChild ?? (() => defaultRunChild(opts.daemonScript));
  const crashTimestamps: number[] = [];

  while (!isIntentionallyStopped(opts.dataDir)) {
    const exitCode = await runChild();
    if (exitCode === 0 || isIntentionallyStopped(opts.dataDir)) {
      return;
    }

    const now = Date.now();
    crashTimestamps.push(now);
    const recent = crashTimestamps.filter((t) => now - t < 60_000);
    crashTimestamps.length = 0;
    crashTimestamps.push(...recent);

    if (crashTimestamps.length > maxRapidCrashes) {
      return;
    }

    const delay = backoff[Math.min(crashTimestamps.length - 1, backoff.length - 1)] ?? 2000;
    await new Promise((r) => setTimeout(r, delay));
  }
}
