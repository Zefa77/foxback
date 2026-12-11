import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface AutostartResult {
  ok: boolean;
  message: string;
}

export interface AutostartStatus {
  enabled: boolean;
  detail: string;
}

const WIN_REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const WIN_REG_VALUE = 'Foxback';
const MAC_LABEL = 'com.foxback.daemon';

export function isRunningFromNpxCache(execScriptPath: string): boolean {
  const norm = execScriptPath.replace(/\\/g, '/').toLowerCase();
  if (norm.includes('/_npx/') || norm.includes('/npm-cache/') || norm.includes('/.npm/_npx/')) {
    return true;
  }
  if (norm.includes('/appdata/local/temp/') || norm.includes('/tmp/npx')) {
    return true;
  }
  return false;
}

export function buildMacLaunchAgentPlist(nodePath: string, scriptPath: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${MAC_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${nodePath}</string>
    <string>${scriptPath}</string>
    <string>--foreground</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>FOXBACK_DAEMON</key>
    <string>1</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
</dict>
</plist>
`;
}

export function buildLinuxSystemdUnit(nodePath: string, scriptPath: string): string {
  return `[Unit]
Description=Foxback AI Agent Background Watchdog
After=default.target

[Service]
Type=simple
Environment=FOXBACK_DAEMON=1
ExecStart="${nodePath}" "${scriptPath}" --foreground
Restart=on-failure
RestartSec=2

[Install]
WantedBy=default.target
`;
}

function getMacPlistPath(homeDir = os.homedir()): string {
  return path.join(homeDir, 'Library', 'LaunchAgents', `${MAC_LABEL}.plist`);
}

function getLinuxUnitPath(homeDir = os.homedir()): string {
  return path.join(homeDir, '.config', 'systemd', 'user', 'foxback.service');
}

export function enableAutostart(opts?: {
  scriptPath?: string;
  nodePath?: string;
  platform?: NodeJS.Platform;
  homeDir?: string;
}): AutostartResult {
  const scriptPath = opts?.scriptPath ?? path.resolve(__dirname, 'foxback.js');
  const nodePath = opts?.nodePath ?? process.execPath;
  const platform = opts?.platform ?? process.platform;
  const homeDir = opts?.homeDir ?? os.homedir();

  if (isRunningFromNpxCache(scriptPath)) {
    return {
      ok: false,
      message:
        'Autostart cannot be enabled from a temporary npx cache. Install Foxback globally first:\n' +
        '  npm install -g foxback\n' +
        'Then run:\n' +
        '  foxback autostart on'
    };
  }

  try {
    if (platform === 'win32') {
      const escapedNode = nodePath.replace(/'/g, "''");
      const escapedScript = scriptPath.replace(/'/g, "''");
      const psCmd = `Start-Process -WindowStyle Hidden -FilePath '${escapedNode}' -ArgumentList '\"${escapedScript}\"','--supervisor'`;
      const cmd = `powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -Command "${psCmd}"`;
      execFileSync(
        'reg.exe',
        ['add', WIN_REG_KEY, '/v', WIN_REG_VALUE, '/t', 'REG_SZ', '/d', cmd, '/f'],
        { stdio: 'ignore', windowsHide: true }
      );
      return {
        ok: true,
        message: 'Auto-start on login enabled (Windows Registry Run + hidden crash-restart supervisor).'
      };
    }

    if (platform === 'darwin') {
      const plistPath = getMacPlistPath(homeDir);
      fs.mkdirSync(path.dirname(plistPath), { recursive: true });
      fs.writeFileSync(plistPath, buildMacLaunchAgentPlist(nodePath, scriptPath), 'utf8');
      try {
        execFileSync('launchctl', ['unload', plistPath], { stdio: 'ignore' });
      } catch {
        // ignore if not loaded yet
      }
      execFileSync('launchctl', ['load', plistPath], { stdio: 'ignore' });
      return {
        ok: true,
        message: `Auto-start on login enabled (${plistPath}).`
      };
    }

    const unitPath = getLinuxUnitPath(homeDir);
    fs.mkdirSync(path.dirname(unitPath), { recursive: true });
    fs.writeFileSync(unitPath, buildLinuxSystemdUnit(nodePath, scriptPath), 'utf8');
    execFileSync('systemctl', ['--user', 'daemon-reload'], { stdio: 'ignore' });
    execFileSync('systemctl', ['--user', 'enable', '--now', 'foxback.service'], { stdio: 'ignore' });
    return {
      ok: true,
      message: `Auto-start on login enabled (${unitPath}).`
    };
  } catch (err) {
    return {
      ok: false,
      message: `Failed to enable auto-start: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}

export function disableAutostart(opts?: {
  platform?: NodeJS.Platform;
  homeDir?: string;
}): AutostartResult {
  const platform = opts?.platform ?? process.platform;
  const homeDir = opts?.homeDir ?? os.homedir();

  try {
    if (platform === 'win32') {
      try {
        execFileSync('reg.exe', ['delete', WIN_REG_KEY, '/v', WIN_REG_VALUE, '/f'], {
          stdio: 'ignore',
          windowsHide: true
        });
      } catch {
        // already removed
      }
      return { ok: true, message: 'Auto-start on login disabled.' };
    }

    if (platform === 'darwin') {
      const plistPath = getMacPlistPath(homeDir);
      if (fs.existsSync(plistPath)) {
        try {
          execFileSync('launchctl', ['unload', plistPath], { stdio: 'ignore' });
        } catch {
          // ignore
        }
        fs.unlinkSync(plistPath);
      }
      return { ok: true, message: 'Auto-start on login disabled.' };
    }

    const unitPath = getLinuxUnitPath(homeDir);
    try {
      execFileSync('systemctl', ['--user', 'disable', '--now', 'foxback.service'], { stdio: 'ignore' });
    } catch {
      // ignore
    }
    if (fs.existsSync(unitPath)) {
      fs.unlinkSync(unitPath);
    }
    return { ok: true, message: 'Auto-start on login disabled.' };
  } catch (err) {
    return {
      ok: false,
      message: `Failed to disable auto-start: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}

export function getAutostartStatus(opts?: {
  platform?: NodeJS.Platform;
  homeDir?: string;
}): AutostartStatus {
  const platform = opts?.platform ?? process.platform;
  const homeDir = opts?.homeDir ?? os.homedir();

  try {
    if (platform === 'win32') {
      execFileSync('reg.exe', ['query', WIN_REG_KEY, '/v', WIN_REG_VALUE], {
        stdio: 'ignore',
        windowsHide: true
      });
      return { enabled: true, detail: 'Windows Registry Run (HKCU)' };
    }
    if (platform === 'darwin') {
      const plistPath = getMacPlistPath(homeDir);
      return fs.existsSync(plistPath)
        ? { enabled: true, detail: plistPath }
        : { enabled: false, detail: 'Not installed' };
    }
    const unitPath = getLinuxUnitPath(homeDir);
    return fs.existsSync(unitPath)
      ? { enabled: true, detail: unitPath }
      : { enabled: false, detail: 'Not installed' };
  } catch {
    return { enabled: false, detail: 'Not installed' };
  }
}

/**
 * Ensures macOS LaunchAgent / Linux systemd service does not immediately
 * respawn the daemon after `foxback stop`.
 */
export function stopOsManagedService(opts?: {
  platform?: NodeJS.Platform;
  homeDir?: string;
}): void {
  const platform = opts?.platform ?? process.platform;
  const homeDir = opts?.homeDir ?? os.homedir();
  try {
    if (platform === 'darwin') {
      const plistPath = getMacPlistPath(homeDir);
      if (fs.existsSync(plistPath)) {
        execFileSync('launchctl', ['stop', MAC_LABEL], { stdio: 'ignore' });
      }
    } else if (platform === 'linux') {
      const unitPath = getLinuxUnitPath(homeDir);
      if (fs.existsSync(unitPath)) {
        execFileSync('systemctl', ['--user', 'stop', 'foxback.service'], { stdio: 'ignore' });
      }
    }
  } catch {
    // best-effort
  }
}
