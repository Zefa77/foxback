"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionWatcher = exports.FLAGGED_PIN_MS = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const chokidar_1 = __importDefault(require("chokidar"));
const registry_1 = require("../src/core/parsers/registry");
const registry_2 = require("../src/core/analyzer/registry");
const built_in_1 = require("../src/core/samples/built-in");
const store_1 = require("./store");
const LIVE_WINDOW_MS = 1000 * 60 * 5;
exports.FLAGGED_PIN_MS = 1000 * 60 * 30;
const MAX_FILES_PER_AGENT = 25;
const MAX_TAIL_BYTES = 512 * 1024;
const HEAD_TITLE_BYTES = 32 * 1024;
function yieldToEventLoop() {
    return new Promise((resolve) => setImmediate(resolve));
}
function collectJsonlFiles(rootDir, limit, agentId) {
    const found = [];
    if (!rootDir || !node_fs_1.default.existsSync(rootDir))
        return found;
    const stack = [rootDir];
    while (stack.length > 0) {
        const current = stack.pop();
        let entries;
        try {
            entries = node_fs_1.default.readdirSync(current, { withFileTypes: true });
        }
        catch {
            continue;
        }
        for (const entry of entries) {
            const full = node_path_1.default.join(current, entry.name);
            if (entry.isDirectory()) {
                if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'browser_sandbox')
                    continue;
                stack.push(full);
            }
            else if (entry.isFile()) {
                const lower = entry.name.toLowerCase();
                const fullLower = full.replace(/\\/g, '/').toLowerCase();
                if (!lower.endsWith('.jsonl'))
                    continue;
                if (agentId === 'antigravity' && lower !== 'transcript.jsonl')
                    continue;
                if (agentId === 'gemini' && !fullLower.includes('/chats/'))
                    continue;
                if (agentId === 'cursor' && !fullLower.includes('/agent-transcripts/'))
                    continue;
                try {
                    const stat = node_fs_1.default.statSync(full);
                    if (stat.size === 0)
                        continue;
                    found.push({ filePath: full, mtimeMs: stat.mtimeMs });
                }
                catch {
                    // ignore unreadable file
                }
            }
        }
    }
    found.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return found.slice(0, limit);
}
class SessionWatcher {
    homeDir;
    settings;
    statePath;
    onAlert;
    onChange;
    sessions = new Map();
    samples = [];
    watchers = [];
    notifiedIncidents = new Set();
    mutedSessions = new Set();
    dismissedSessions = new Set();
    paused = false;
    constructor(opts) {
        this.homeDir = opts.homeDir;
        this.settings = opts.settings;
        this.statePath = opts.statePath;
        this.onAlert = opts.onAlert;
        this.onChange = opts.onChange;
        if (this.statePath) {
            const persisted = (0, store_1.loadRuntimeState)(this.statePath);
            this.mutedSessions = new Set(persisted.mutedSessionIds);
            this.dismissedSessions = new Set(persisted.dismissedSessionIds);
        }
        this.rebuildSamples();
    }
    persistRuntimeState() {
        if (!this.statePath)
            return;
        try {
            (0, store_1.saveRuntimeState)(this.statePath, {
                mutedSessionIds: Array.from(this.mutedSessions),
                dismissedSessionIds: Array.from(this.dismissedSessions)
            });
        }
        catch {
            // best-effort persistence
        }
    }
    rebuildSamples() {
        this.samples = (0, built_in_1.getBuiltInSamples)().map((s) => (0, registry_2.analyzeSession)(s, this.settings.alerts));
    }
    getPaused() {
        return this.paused;
    }
    setPaused(paused) {
        this.paused = paused;
        this.onChange();
    }
    getMutedIds() {
        return Array.from(this.mutedSessions);
    }
    setMuted(sessionId, muted) {
        if (muted)
            this.mutedSessions.add(sessionId);
        else
            this.mutedSessions.delete(sessionId);
        this.persistRuntimeState();
        this.onChange();
    }
    getDismissedIds() {
        return Array.from(this.dismissedSessions);
    }
    dismissSession(sessionId) {
        this.dismissedSessions.add(sessionId);
        this.persistRuntimeState();
        this.onChange();
    }
    getVisibleSessions(now = Date.now()) {
        return this.getSessions()
            .filter((s) => !s.isSample)
            .filter((s) => {
            if (this.dismissedSessions.has(s.id))
                return false;
            if (s.isLive)
                return true;
            const hasRed = s.flags.some((f) => f.severity === 'red');
            if (!hasRed)
                return false;
            const updatedMs = Date.parse(s.updatedAt) || 0;
            return now - updatedMs < exports.FLAGGED_PIN_MS;
        });
    }
    updateSettings(settings) {
        this.settings = settings;
        this.rebuildSamples();
        for (const [id, session] of this.sessions.entries()) {
            this.sessions.set(id, (0, registry_2.analyzeSession)(session, this.settings.alerts));
        }
        this.onChange();
    }
    getSessions() {
        const now = Date.now();
        const real = Array.from(this.sessions.values()).map((s) => {
            const updatedMs = Date.parse(s.updatedAt) || 0;
            const isLive = s.isLive && now - updatedMs < LIVE_WINDOW_MS;
            return isLive === s.isLive ? s : { ...s, isLive };
        });
        real.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        return [...real, ...this.samples];
    }
    async scanOnce() {
        for (const plugin of registry_1.AGENT_PLUGINS) {
            const cfg = this.settings.watchers[plugin.id];
            if (cfg && !cfg.enabled)
                continue;
            const baseDir = (cfg?.customDir && cfg.customDir.trim()) || plugin.defaultBaseDir(this.homeDir);
            if (!node_fs_1.default.existsSync(baseDir))
                continue;
            const files = collectJsonlFiles(baseDir, MAX_FILES_PER_AGENT, plugin.id);
            for (let i = 0; i < files.length; i++) {
                await this.ingestFile(files[i].filePath, plugin.id, false, false);
                await yieldToEventLoop();
                if (i % 5 === 4) {
                    this.onChange();
                }
            }
        }
        this.onChange();
    }
    async start() {
        await this.stop();
        await this.scanOnce();
        for (const plugin of registry_1.AGENT_PLUGINS) {
            const cfg = this.settings.watchers[plugin.id];
            if (cfg && !cfg.enabled)
                continue;
            const baseDir = (cfg?.customDir && cfg.customDir.trim()) || plugin.defaultBaseDir(this.homeDir);
            if (!node_fs_1.default.existsSync(baseDir))
                continue;
            const w = chokidar_1.default.watch(baseDir, {
                ignoreInitial: true,
                persistent: true,
                depth: 5,
                ignored: (filePath, stats) => {
                    if (filePath.includes('node_modules') || filePath.includes('.git'))
                        return true;
                    if (stats?.isFile()) {
                        const lower = filePath.replace(/\\/g, '/').toLowerCase();
                        if (!lower.endsWith('.jsonl'))
                            return true;
                        if (plugin.id === 'antigravity' && !lower.endsWith('transcript.jsonl'))
                            return true;
                        if (plugin.id === 'gemini' && !lower.includes('/chats/'))
                            return true;
                        if (plugin.id === 'cursor' && !lower.includes('/agent-transcripts/'))
                            return true;
                    }
                    return false;
                },
                awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 150 }
            });
            const handle = (filePath) => {
                if (this.paused)
                    return;
                const lower = filePath.replace(/\\/g, '/').toLowerCase();
                if (!lower.endsWith('.jsonl'))
                    return;
                if (plugin.id === 'antigravity' && !lower.endsWith('transcript.jsonl'))
                    return;
                if (plugin.id === 'gemini' && !lower.includes('/chats/'))
                    return;
                if (plugin.id === 'cursor' && !lower.includes('/agent-transcripts/'))
                    return;
                void this.ingestFile(filePath, plugin.id, true, true);
            };
            w.on('add', handle);
            w.on('change', handle);
            this.watchers.push(w);
        }
    }
    async stop() {
        await Promise.all(this.watchers.map((w) => w.close().catch(() => { })));
        this.watchers = [];
    }
    async ingestFile(filePath, agentId, emitAlerts, notifyChange = true) {
        let raw;
        let headRaw;
        let mtimeMs = Date.now();
        try {
            const stat = node_fs_1.default.statSync(filePath);
            mtimeMs = stat.mtimeMs;
            if (stat.size > MAX_TAIL_BYTES) {
                const fd = node_fs_1.default.openSync(filePath, 'r');
                try {
                    const headBuf = Buffer.alloc(Math.min(HEAD_TITLE_BYTES, stat.size));
                    node_fs_1.default.readSync(fd, headBuf, 0, headBuf.length, 0);
                    headRaw = headBuf.toString('utf8');
                    const buf = Buffer.alloc(MAX_TAIL_BYTES);
                    node_fs_1.default.readSync(fd, buf, 0, buf.length, stat.size - buf.length);
                    raw = buf.toString('utf8');
                }
                finally {
                    node_fs_1.default.closeSync(fd);
                }
            }
            else {
                raw = node_fs_1.default.readFileSync(filePath, 'utf8');
            }
        }
        catch {
            return null;
        }
        const isLive = Date.now() - mtimeMs < LIVE_WINDOW_MS;
        const parsed = (0, registry_1.parseSessionContent)(raw, filePath, { agentId, isLive });
        if (headRaw) {
            const headParsed = (0, registry_1.parseSessionContent)(headRaw, filePath, { agentId, isLive });
            const headHasUserPrompt = headParsed.steps.some((s) => s.kind === 'user' || s.messages.some((m) => m.role === 'user' && m.content.trim()));
            if (headHasUserPrompt && headParsed.title?.trim()) {
                parsed.title = headParsed.title.trim();
            }
        }
        const analyzed = (0, registry_2.analyzeSession)(parsed, this.settings.alerts);
        if (!emitAlerts) {
            for (const flag of analyzed.flags) {
                if (flag.severity === 'red') {
                    this.notifiedIncidents.add(`${analyzed.id}:${flag.detectorId}`);
                }
            }
        }
        this.sessions.set(analyzed.id, analyzed);
        if (emitAlerts &&
            !this.paused &&
            this.settings.alerts.notificationsEnabled &&
            !this.mutedSessions.has(analyzed.id)) {
            for (const flag of analyzed.flags) {
                if (flag.severity !== 'red')
                    continue;
                const incidentKey = `${analyzed.id}:${flag.detectorId}`;
                if (this.notifiedIncidents.has(incidentKey))
                    continue;
                this.notifiedIncidents.add(incidentKey);
                this.onAlert({ session: analyzed, flag });
            }
        }
        if (notifyChange) {
            this.onChange();
        }
        return analyzed;
    }
    importRaw(filename, raw) {
        const parsed = (0, registry_1.parseSessionContent)(raw, filename, { isLive: false });
        const analyzed = (0, registry_2.analyzeSession)(parsed, this.settings.alerts);
        this.sessions.set(analyzed.id, analyzed);
        this.onChange();
        return analyzed;
    }
}
exports.SessionWatcher = SessionWatcher;
