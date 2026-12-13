#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const chat_view_1 = require("../src/core/chat-view");
const helpers_1 = require("../src/core/parsers/helpers");
const prompt_builder_1 = require("../src/core/rescue/prompt-builder");
const autostart_1 = require("./autostart");
const clipboard_1 = require("./clipboard");
const commands_1 = require("./commands");
const notify_1 = require("./notify");
const server_1 = require("./server");
const supervisor_1 = require("./supervisor");
const app_1 = require("./tui/app");
const DATA_DIR = node_path_1.default.join(node_os_1.default.homedir(), '.foxback');
const DAEMON_FILE = node_path_1.default.join(DATA_DIR, 'daemon.json');
function readDaemonRecord() {
    try {
        if (!node_fs_1.default.existsSync(DAEMON_FILE))
            return null;
        return JSON.parse(node_fs_1.default.readFileSync(DAEMON_FILE, 'utf8'));
    }
    catch {
        return null;
    }
}
function isPidAlive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch {
        return false;
    }
}
async function fetchHealth(url, timeoutMs = 3500) {
    try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch(`${url}/api/health`, { signal: controller.signal });
        clearTimeout(t);
        if (!res.ok)
            return null;
        return (await res.json());
    }
    catch {
        return null;
    }
}
async function ensureDaemonRunning() {
    (0, supervisor_1.clearIntentionalStop)(DATA_DIR);
    const existing = readDaemonRecord();
    if (existing) {
        const health = await fetchHealth(existing.url);
        if (health?.ok)
            return existing;
    }
    // On Windows, spawn the crash-restart supervisor; on macOS/Linux spawn detached --foreground
    const childArg = process.platform === 'win32' ? '--supervisor' : '--foreground';
    const child = (0, node_child_process_1.spawn)(process.execPath, [__filename, childArg], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: { ...process.env, FOXBACK_DAEMON: '1' }
    });
    child.unref();
    for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 100));
        const rec = readDaemonRecord();
        if (rec) {
            const health = await fetchHealth(rec.url);
            if (health?.ok)
                return rec;
        }
    }
    console.error('Foxback failed to start in the background. Try running: foxback --foreground');
    process.exit(1);
}
async function cmdStart() {
    const existing = readDaemonRecord();
    if (existing) {
        const health = await fetchHealth(existing.url);
        if (health?.ok) {
            console.log(`Foxback is already watching in the background (PID ${existing.pid}).`);
            return;
        }
    }
    const ready = await ensureDaemonRunning();
    const auto = (0, autostart_1.getAutostartStatus)();
    console.log('');
    console.log('  Foxback is watching in the background.');
    console.log(`  Auto-start : ${auto.enabled ? 'ON' : 'OFF (enable with: foxback autostart on)'}`);
    console.log('  Dashboard  : foxback');
    console.log('  Test popup : foxback test-alert');
    console.log('  Stop       : foxback stop');
    console.log('');
    void ready;
}
async function cmdTui() {
    const ready = await ensureDaemonRunning();
    await (0, app_1.runInteractiveTui)(ready.url);
}
async function cmdRescue() {
    const rec = readDaemonRecord();
    if (!rec) {
        console.log('Foxback is not running. Start it with: foxback start');
        return;
    }
    const health = await fetchHealth(rec.url);
    if (!health?.ok) {
        console.log('Foxback daemon is not reachable. Start it with: foxback start');
        return;
    }
    const res = await fetch(`${rec.url}/api/state`);
    if (!res.ok) {
        console.error('Could not read Foxback state.');
        process.exit(1);
    }
    const snap = (await res.json());
    const target = (0, commands_1.pickRescueTargetSession)(snap.sessions, snap.dismissedSessionIds);
    if (!target) {
        console.log('No active or recent meltdown found. Everything looks clean.');
        return;
    }
    const topFlag = target.flags.find((f) => f.severity === 'red') ?? target.flags[0];
    const prompt = (0, prompt_builder_1.buildRescuePrompt)(target, topFlag?.stepIndex ?? Math.max(0, target.steps.length - 1), {
        mode: 'nudge'
    });
    const clip = (0, clipboard_1.copyToClipboard)(prompt);
    if (clip.ok) {
        console.log(`Copied Rescue Prompt for ${target.agentLabel} (${(0, helpers_1.getSessionDisplayName)(target)}) to clipboard.`);
    }
    else {
        console.log(`Could not copy automatically (${clip.error}). Here is your Rescue Prompt:\n`);
        console.log(prompt);
    }
}
async function cmdExport(args) {
    const rec = readDaemonRecord();
    if (!rec) {
        console.log('Foxback is not running. Start it with: foxback start');
        return;
    }
    const health = await fetchHealth(rec.url);
    if (!health?.ok) {
        console.log('Foxback daemon is not reachable. Start it with: foxback start');
        return;
    }
    const res = await fetch(`${rec.url}/api/state`);
    if (!res.ok) {
        console.error('Could not read Foxback state.');
        process.exit(1);
    }
    const snap = (await res.json());
    const target = (0, commands_1.pickExportTargetSession)(snap.sessions, snap.dismissedSessionIds);
    if (!target) {
        console.log('No tracked sessions found to export yet.');
        return;
    }
    const hidePaths = args.includes('--anon') || args.includes('--hide-paths');
    const outputPath = args.find((a) => !a.startsWith('-'));
    const saved = (0, commands_1.writeIncidentReport)(target, { outputPath, hidePaths });
    console.log(`Saved scrubbed incident report for ${target.agentLabel} (${(0, helpers_1.getSessionDisplayName)(target)}):`);
    console.log(`  ${saved.filePath}`);
}
async function cmdAutostart(subArg) {
    const action = (subArg ?? 'status').toLowerCase();
    if (action === 'on' || action === 'enable') {
        const res = (0, autostart_1.enableAutostart)({ scriptPath: __filename });
        console.log(res.message);
        if (!res.ok)
            process.exit(1);
        return;
    }
    if (action === 'off' || action === 'disable') {
        const res = (0, autostart_1.disableAutostart)();
        console.log(res.message);
        if (!res.ok)
            process.exit(1);
        return;
    }
    const status = (0, autostart_1.getAutostartStatus)();
    console.log(`Auto-start on login : ${status.enabled ? 'ON' : 'OFF'} (${status.detail})`);
}
async function cmdTestAlert() {
    console.log('Sending test OS pop-up...');
    const res = await (0, notify_1.sendTestNotification)();
    if (res.ok) {
        console.log('Test pop-up sent! If you did not see it, check Windows Focus Assist / macOS Do Not Disturb.');
    }
    else {
        console.error(`Test pop-up failed: ${res.error}`);
        process.exit(1);
    }
}
async function cmdStatus() {
    const auto = (0, autostart_1.getAutostartStatus)();
    const rec = readDaemonRecord();
    if (!rec) {
        console.log('Foxback is not running. Start it with: foxback start');
        console.log(`Auto-start : ${auto.enabled ? 'ON' : 'OFF'}`);
        return;
    }
    const health = await fetchHealth(rec.url);
    if (!health?.ok) {
        if (isPidAlive(rec.pid)) {
            console.log(`Foxback : Starting up (PID ${rec.pid})`);
            return;
        }
        console.log('Foxback is not running (stale state cleaned). Start it with: foxback start');
        try {
            node_fs_1.default.unlinkSync(DAEMON_FILE);
        }
        catch {
            // ignore
        }
        return;
    }
    console.log(`Foxback    : Running (${health.paused ? 'Paused' : 'Watching'}) · PID ${health.pid}`);
    console.log(`Auto-start : ${auto.enabled ? 'ON' : 'OFF'} (${auto.detail})`);
    console.log(`Agents     : ${health.liveAgents} live · ${health.totalSessions} tracked · ${health.meltdownsCaught} red alerts`);
    try {
        const res = await fetch(`${rec.url}/api/state`);
        if (res.ok) {
            const snap = (await res.json());
            const flagged = snap.sessions.filter((s) => !s.isSample && s.flags.some((f) => f.severity === 'red'));
            const liveFlagged = flagged.filter((s) => s.isLive);
            const toShow = liveFlagged.length > 0 ? liveFlagged : flagged.slice(0, 5);
            console.log('');
            if (toShow.length === 0) {
                console.log('All clear — no active problems flagged.');
            }
            else {
                console.log(liveFlagged.length > 0 ? `Live problems (${liveFlagged.length}):` : `Recent flagged sessions (${toShow.length}):`);
                for (const sess of toShow) {
                    const liveTag = sess.isLive ? ' [LIVE]' : '';
                    for (const flag of sess.flags.filter((f) => f.severity === 'red')) {
                        const plain = (0, chat_view_1.explainFlagPlainly)(flag);
                        console.log(`  [RED]${liveTag} ${sess.agentLabel} · ${(0, helpers_1.getSessionDisplayName)(sess)} — ${plain.headline}`);
                        console.log(`       ${plain.explanation}`);
                    }
                }
            }
        }
    }
    catch {
        // Health already printed above
    }
}
async function cmdStop() {
    // Mark intentional stop first so crash supervisors exit cleanly on shutdown
    (0, supervisor_1.markIntentionalStop)(DATA_DIR);
    const rec = readDaemonRecord();
    if (!rec) {
        (0, autostart_1.stopOsManagedService)();
        console.log('Foxback is stopped and will stay stopped until you run `foxback start`.');
        return;
    }
    try {
        await fetch(`${rec.url}/api/shutdown`, { method: 'POST' });
        // Wait up to 3s for old daemon to actually exit before returning (prevents restart races)
        for (let i = 0; i < 30; i++) {
            await new Promise((r) => setTimeout(r, 100));
            const h = await fetchHealth(rec.url, 300);
            if (!h?.ok)
                break;
        }
        (0, autostart_1.stopOsManagedService)();
        console.log(`Stopped Foxback background watcher (PID ${rec.pid}).`);
    }
    catch {
        (0, autostart_1.stopOsManagedService)();
        try {
            process.kill(rec.pid);
            console.log(`Stopped Foxback background watcher (PID ${rec.pid}).`);
        }
        catch {
            console.log('Foxback was already stopped.');
        }
        try {
            if (node_fs_1.default.existsSync(DAEMON_FILE))
                node_fs_1.default.unlinkSync(DAEMON_FILE);
        }
        catch {
            // ignore
        }
    }
}
async function cmdForeground() {
    // Respect intentional stop across OS login reboots (macOS LaunchAgent / Linux systemd)
    if (process.env.FOXBACK_DAEMON === '1' && (0, supervisor_1.isIntentionallyStopped)(DATA_DIR)) {
        process.exit(0);
    }
    let port = Number(process.env.FOXBACK_PORT || 4310);
    let handle;
    try {
        handle = await (0, server_1.startFoxbackServer)({ port });
    }
    catch {
        handle = await (0, server_1.startFoxbackServer)({ port: 0 });
    }
    if (process.env.FOXBACK_DAEMON !== '1') {
        console.log(`Foxback running in foreground on port ${handle.port}`);
    }
    const shutdown = () => {
        void handle.close().then(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}
function printUsage() {
    console.log('');
    console.log('Foxback — Terminal-native AI coding agent watchdog');
    console.log('');
    console.log('Usage:');
    console.log('  foxback                      Open the live Telemetry Cockpit TUI');
    console.log('  foxback start                Start watching quietly in the background');
    console.log('  foxback rescue               Copy the latest Rescue Prompt to clipboard');
    console.log('  foxback export [file]        Save a scrubbed Markdown incident report (--anon hides paths)');
    console.log('  foxback autostart [on|off]   Start automatically on login (global install only)');
    console.log('  foxback test-alert           Send a test OS pop-up notification');
    console.log('  foxback status               Show watcher status and active problems');
    console.log('  foxback stop                 Stop Foxback (stays stopped until started again)');
    console.log('  foxback restart              Restart the background watcher');
    console.log('');
}
async function main() {
    const parsed = (0, commands_1.parseCliCommand)(process.argv.slice(2));
    switch (parsed.command) {
        case 'tui':
            await cmdTui();
            break;
        case 'start':
            await cmdStart();
            break;
        case 'rescue':
            await cmdRescue();
            break;
        case 'export':
            await cmdExport(parsed.args);
            break;
        case 'autostart':
            await cmdAutostart(parsed.args[0]);
            break;
        case 'test-alert':
            await cmdTestAlert();
            break;
        case 'status':
            await cmdStatus();
            break;
        case 'stop':
            await cmdStop();
            break;
        case 'restart':
            await cmdStop();
            await new Promise((r) => setTimeout(r, 300));
            await cmdStart();
            break;
        case 'foreground':
            await cmdForeground();
            break;
        case 'supervisor':
            await (0, supervisor_1.runSupervisorLoop)({ daemonScript: __filename, dataDir: DATA_DIR });
            break;
        default:
            printUsage();
            break;
    }
}
void main();
