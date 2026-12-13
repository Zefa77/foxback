"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startFoxbackServer = startFoxbackServer;
const node_http_1 = __importDefault(require("node:http"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const types_1 = require("../src/core/types");
const chat_view_1 = require("../src/core/chat-view");
const helpers_1 = require("../src/core/parsers/helpers");
const store_1 = require("./store");
const watcher_1 = require("./watcher");
const notify_1 = require("./notify");
function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > 12 * 1024 * 1024) {
                reject(new Error('Body too large'));
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                const text = Buffer.concat(chunks).toString('utf8');
                resolve(text ? JSON.parse(text) : {});
            }
            catch {
                resolve({});
            }
        });
        req.on('error', reject);
    });
}
function sendJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(body);
}
async function startFoxbackServer(opts = {}) {
    const homeDir = opts.homeDir ?? node_os_1.default.homedir();
    const dataDir = opts.dataDir ?? node_path_1.default.join(homeDir, '.foxback');
    const enableOsNotifications = opts.enableOsNotifications ?? true;
    const requestedPort = opts.port ?? 4310;
    if (!node_fs_1.default.existsSync(dataDir)) {
        node_fs_1.default.mkdirSync(dataDir, { recursive: true });
    }
    const settingsPath = node_path_1.default.join(dataDir, 'settings.json');
    const statePath = node_path_1.default.join(dataDir, 'state.json');
    const daemonFile = node_path_1.default.join(dataDir, 'daemon.json');
    let settings = (0, store_1.loadSettings)(settingsPath);
    const sseClients = new Set();
    let broadcastTimer = null;
    const getSnapshot = () => ({
        sessions: watcher.getSessions(),
        settings,
        paused: watcher.getPaused(),
        mutedSessionIds: watcher.getMutedIds(),
        dismissedSessionIds: watcher.getDismissedIds(),
        homeDir
    });
    const pushSseImmediate = () => {
        if (sseClients.size === 0)
            return;
        const payload = `data: ${JSON.stringify(getSnapshot())}\n\n`;
        for (const client of Array.from(sseClients)) {
            try {
                client.write(payload);
            }
            catch {
                sseClients.delete(client);
            }
        }
    };
    const scheduleBroadcast = () => {
        if (broadcastTimer)
            return;
        broadcastTimer = setTimeout(() => {
            broadcastTimer = null;
            pushSseImmediate();
        }, 150);
    };
    const watcher = new watcher_1.SessionWatcher({
        homeDir,
        settings,
        statePath,
        onChange: scheduleBroadcast,
        onAlert: ({ session, flag }) => {
            if (!enableOsNotifications)
                return;
            const plain = (0, chat_view_1.explainFlagPlainly)(flag);
            (0, notify_1.sendOsNotification)(`Foxback · ${plain.headline} (${session.agentLabel})`, `${(0, helpers_1.getSessionDisplayName)(session)}: ${plain.explanation}`);
        }
    });
    let actualPort = requestedPort;
    let closing = false;
    const server = node_http_1.default.createServer(async (req, res) => {
        const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
        const pathname = reqUrl.pathname;
        if (pathname === '/api/health' && req.method === 'GET') {
            const sessions = watcher.getSessions();
            const real = sessions.filter((s) => !s.isSample);
            const live = real.filter((s) => s.isLive);
            const redCount = real.reduce((acc, s) => acc + s.flags.filter((f) => f.severity === 'red').length, 0);
            sendJson(res, 200, {
                ok: true,
                pid: process.pid,
                port: actualPort,
                paused: watcher.getPaused(),
                liveAgents: live.length,
                totalSessions: real.length,
                meltdownsCaught: redCount
            });
            return;
        }
        if (pathname === '/api/state' && req.method === 'GET') {
            sendJson(res, 200, getSnapshot());
            return;
        }
        if (pathname === '/api/events' && req.method === 'GET') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream; charset=utf-8',
                'Cache-Control': 'no-cache, no-transform',
                Connection: 'keep-alive'
            });
            res.write(`data: ${JSON.stringify(getSnapshot())}\n\n`);
            sseClients.add(res);
            req.on('close', () => {
                sseClients.delete(res);
            });
            return;
        }
        if (pathname === '/api/paused' && req.method === 'POST') {
            const body = await readJsonBody(req);
            watcher.setPaused(Boolean(body.paused));
            sendJson(res, 200, { ok: true, paused: watcher.getPaused() });
            return;
        }
        if (pathname === '/api/mute' && req.method === 'POST') {
            const body = await readJsonBody(req);
            if (typeof body.sessionId === 'string') {
                watcher.setMuted(body.sessionId, Boolean(body.muted));
            }
            sendJson(res, 200, { ok: true });
            return;
        }
        if (pathname === '/api/dismiss' && req.method === 'POST') {
            const body = await readJsonBody(req);
            if (typeof body.sessionId === 'string') {
                watcher.dismissSession(body.sessionId);
            }
            sendJson(res, 200, { ok: true });
            return;
        }
        if (pathname === '/api/settings' && req.method === 'POST') {
            const body = (await readJsonBody(req));
            const merged = {
                ...types_1.DEFAULT_SETTINGS,
                ...settings,
                ...body,
                watchers: {
                    ...types_1.DEFAULT_SETTINGS.watchers,
                    ...settings.watchers,
                    ...(body.watchers && typeof body.watchers === 'object' ? body.watchers : {})
                },
                alerts: {
                    ...types_1.DEFAULT_SETTINGS.alerts,
                    ...settings.alerts,
                    ...(body.alerts && typeof body.alerts === 'object' ? body.alerts : {})
                }
            };
            const watchersChanged = JSON.stringify(settings.watchers) !== JSON.stringify(merged.watchers);
            settings = merged;
            (0, store_1.saveSettings)(settingsPath, settings);
            watcher.updateSettings(settings);
            if (watchersChanged) {
                void watcher.start().then(() => pushSseImmediate());
            }
            sendJson(res, 200, { ok: true });
            return;
        }
        if (pathname === '/api/import' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const filename = typeof body.filename === 'string' ? body.filename : 'import.json';
            const raw = typeof body.raw === 'string' ? body.raw : '';
            const imported = watcher.importRaw(filename, raw);
            sendJson(res, 200, imported);
            return;
        }
        if (pathname === '/api/shutdown' && req.method === 'POST') {
            sendJson(res, 200, { ok: true });
            setTimeout(() => {
                void close().then(() => {
                    if (process.env.FOXBACK_DAEMON === '1') {
                        process.exit(0);
                    }
                });
            }, 50);
            return;
        }
        sendJson(res, 404, {
            ok: false,
            error: 'Foxback is terminal-native. Run `foxback` in your terminal to open the Telemetry Cockpit.'
        });
    });
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(requestedPort, '127.0.0.1', () => {
            const addr = server.address();
            actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;
            resolve();
        });
    });
    const url = `http://127.0.0.1:${actualPort}`;
    node_fs_1.default.writeFileSync(daemonFile, JSON.stringify({ pid: process.pid, port: actualPort, url, startedAt: new Date().toISOString() }, null, 2), 'utf8');
    // Start background log watching asynchronously so the server answers immediately
    void watcher.start().then(() => pushSseImmediate());
    const close = async () => {
        if (closing)
            return;
        closing = true;
        if (broadcastTimer)
            clearTimeout(broadcastTimer);
        for (const client of sseClients) {
            try {
                client.end();
            }
            catch {
                // ignore
            }
        }
        sseClients.clear();
        await watcher.stop();
        await new Promise((resolve) => server.close(() => resolve()));
        try {
            if (node_fs_1.default.existsSync(daemonFile)) {
                const info = JSON.parse(node_fs_1.default.readFileSync(daemonFile, 'utf8'));
                if (info.pid === process.pid) {
                    node_fs_1.default.unlinkSync(daemonFile);
                }
            }
        }
        catch {
            // ignore
        }
    };
    return { port: actualPort, url, close };
}
