"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRunningFromNpxCache = isRunningFromNpxCache;
exports.buildMacLaunchAgentPlist = buildMacLaunchAgentPlist;
exports.buildLinuxSystemdUnit = buildLinuxSystemdUnit;
exports.enableAutostart = enableAutostart;
exports.disableAutostart = disableAutostart;
exports.getAutostartStatus = getAutostartStatus;
exports.stopOsManagedService = stopOsManagedService;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const WIN_REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const WIN_REG_VALUE = 'Foxback';
const MAC_LABEL = 'com.foxback.daemon';
function isRunningFromNpxCache(execScriptPath) {
    const norm = execScriptPath.replace(/\\/g, '/').toLowerCase();
    if (norm.includes('/_npx/') || norm.includes('/npm-cache/') || norm.includes('/.npm/_npx/')) {
        return true;
    }
    if (norm.includes('/appdata/local/temp/') || norm.includes('/tmp/npx')) {
        return true;
    }
    return false;
}
function buildMacLaunchAgentPlist(nodePath, scriptPath) {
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
function buildLinuxSystemdUnit(nodePath, scriptPath) {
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
function getMacPlistPath(homeDir = node_os_1.default.homedir()) {
    return node_path_1.default.join(homeDir, 'Library', 'LaunchAgents', `${MAC_LABEL}.plist`);
}
function getLinuxUnitPath(homeDir = node_os_1.default.homedir()) {
    return node_path_1.default.join(homeDir, '.config', 'systemd', 'user', 'foxback.service');
}
function enableAutostart(opts) {
    const scriptPath = opts?.scriptPath ?? node_path_1.default.resolve(__dirname, 'foxback.js');
    const nodePath = opts?.nodePath ?? process.execPath;
    const platform = opts?.platform ?? process.platform;
    const homeDir = opts?.homeDir ?? node_os_1.default.homedir();
    if (isRunningFromNpxCache(scriptPath)) {
        return {
            ok: false,
            message: 'Autostart cannot be enabled from a temporary npx cache. Install Foxback globally first:\n' +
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
            (0, node_child_process_1.execFileSync)('reg.exe', ['add', WIN_REG_KEY, '/v', WIN_REG_VALUE, '/t', 'REG_SZ', '/d', cmd, '/f'], { stdio: 'ignore', windowsHide: true });
            return {
                ok: true,
                message: 'Auto-start on login enabled (Windows Registry Run + hidden crash-restart supervisor).'
            };
        }
        if (platform === 'darwin') {
            const plistPath = getMacPlistPath(homeDir);
            node_fs_1.default.mkdirSync(node_path_1.default.dirname(plistPath), { recursive: true });
            node_fs_1.default.writeFileSync(plistPath, buildMacLaunchAgentPlist(nodePath, scriptPath), 'utf8');
            try {
                (0, node_child_process_1.execFileSync)('launchctl', ['unload', plistPath], { stdio: 'ignore' });
            }
            catch {
                // ignore if not loaded yet
            }
            (0, node_child_process_1.execFileSync)('launchctl', ['load', plistPath], { stdio: 'ignore' });
            return {
                ok: true,
                message: `Auto-start on login enabled (${plistPath}).`
            };
        }
        const unitPath = getLinuxUnitPath(homeDir);
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(unitPath), { recursive: true });
        node_fs_1.default.writeFileSync(unitPath, buildLinuxSystemdUnit(nodePath, scriptPath), 'utf8');
        (0, node_child_process_1.execFileSync)('systemctl', ['--user', 'daemon-reload'], { stdio: 'ignore' });
        (0, node_child_process_1.execFileSync)('systemctl', ['--user', 'enable', '--now', 'foxback.service'], { stdio: 'ignore' });
        return {
            ok: true,
            message: `Auto-start on login enabled (${unitPath}).`
        };
    }
    catch (err) {
        return {
            ok: false,
            message: `Failed to enable auto-start: ${err instanceof Error ? err.message : String(err)}`
        };
    }
}
function disableAutostart(opts) {
    const platform = opts?.platform ?? process.platform;
    const homeDir = opts?.homeDir ?? node_os_1.default.homedir();
    try {
        if (platform === 'win32') {
            try {
                (0, node_child_process_1.execFileSync)('reg.exe', ['delete', WIN_REG_KEY, '/v', WIN_REG_VALUE, '/f'], {
                    stdio: 'ignore',
                    windowsHide: true
                });
            }
            catch {
                // already removed
            }
            return { ok: true, message: 'Auto-start on login disabled.' };
        }
        if (platform === 'darwin') {
            const plistPath = getMacPlistPath(homeDir);
            if (node_fs_1.default.existsSync(plistPath)) {
                try {
                    (0, node_child_process_1.execFileSync)('launchctl', ['unload', plistPath], { stdio: 'ignore' });
                }
                catch {
                    // ignore
                }
                node_fs_1.default.unlinkSync(plistPath);
            }
            return { ok: true, message: 'Auto-start on login disabled.' };
        }
        const unitPath = getLinuxUnitPath(homeDir);
        try {
            (0, node_child_process_1.execFileSync)('systemctl', ['--user', 'disable', '--now', 'foxback.service'], { stdio: 'ignore' });
        }
        catch {
            // ignore
        }
        if (node_fs_1.default.existsSync(unitPath)) {
            node_fs_1.default.unlinkSync(unitPath);
        }
        return { ok: true, message: 'Auto-start on login disabled.' };
    }
    catch (err) {
        return {
            ok: false,
            message: `Failed to disable auto-start: ${err instanceof Error ? err.message : String(err)}`
        };
    }
}
function getAutostartStatus(opts) {
    const platform = opts?.platform ?? process.platform;
    const homeDir = opts?.homeDir ?? node_os_1.default.homedir();
    try {
        if (platform === 'win32') {
            (0, node_child_process_1.execFileSync)('reg.exe', ['query', WIN_REG_KEY, '/v', WIN_REG_VALUE], {
                stdio: 'ignore',
                windowsHide: true
            });
            return { enabled: true, detail: 'Windows Registry Run (HKCU)' };
        }
        if (platform === 'darwin') {
            const plistPath = getMacPlistPath(homeDir);
            return node_fs_1.default.existsSync(plistPath)
                ? { enabled: true, detail: plistPath }
                : { enabled: false, detail: 'Not installed' };
        }
        const unitPath = getLinuxUnitPath(homeDir);
        return node_fs_1.default.existsSync(unitPath)
            ? { enabled: true, detail: unitPath }
            : { enabled: false, detail: 'Not installed' };
    }
    catch {
        return { enabled: false, detail: 'Not installed' };
    }
}
/**
 * Ensures macOS LaunchAgent / Linux systemd service does not immediately
 * respawn the daemon after `foxback stop`.
 */
function stopOsManagedService(opts) {
    const platform = opts?.platform ?? process.platform;
    const homeDir = opts?.homeDir ?? node_os_1.default.homedir();
    try {
        if (platform === 'darwin') {
            const plistPath = getMacPlistPath(homeDir);
            if (node_fs_1.default.existsSync(plistPath)) {
                (0, node_child_process_1.execFileSync)('launchctl', ['stop', MAC_LABEL], { stdio: 'ignore' });
            }
        }
        else if (platform === 'linux') {
            const unitPath = getLinuxUnitPath(homeDir);
            if (node_fs_1.default.existsSync(unitPath)) {
                (0, node_child_process_1.execFileSync)('systemctl', ['--user', 'stop', 'foxback.service'], { stdio: 'ignore' });
            }
        }
    }
    catch {
        // best-effort
    }
}
