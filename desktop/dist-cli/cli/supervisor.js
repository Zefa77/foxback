"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.markIntentionalStop = markIntentionalStop;
exports.clearIntentionalStop = clearIntentionalStop;
exports.isIntentionallyStopped = isIntentionallyStopped;
exports.runSupervisorLoop = runSupervisorLoop;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
function stoppedFilePath(dataDir) {
    return node_path_1.default.join(dataDir, 'stopped');
}
function markIntentionalStop(dataDir) {
    if (!node_fs_1.default.existsSync(dataDir)) {
        node_fs_1.default.mkdirSync(dataDir, { recursive: true });
    }
    node_fs_1.default.writeFileSync(stoppedFilePath(dataDir), new Date().toISOString(), 'utf8');
}
function clearIntentionalStop(dataDir) {
    const fp = stoppedFilePath(dataDir);
    try {
        if (node_fs_1.default.existsSync(fp))
            node_fs_1.default.unlinkSync(fp);
    }
    catch {
        // ignore
    }
}
function isIntentionallyStopped(dataDir) {
    return node_fs_1.default.existsSync(stoppedFilePath(dataDir));
}
function defaultRunChild(daemonScript) {
    return new Promise((resolve) => {
        const child = (0, node_child_process_1.spawn)(process.execPath, [daemonScript, '--foreground'], {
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
async function runSupervisorLoop(opts) {
    const backoff = opts.backoffMs ?? [1000, 2000, 5000, 15000];
    const maxRapidCrashes = opts.maxRapidCrashes ?? 5;
    const runChild = opts.runChild ?? (() => defaultRunChild(opts.daemonScript));
    const crashTimestamps = [];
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
