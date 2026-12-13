import fs from 'node:fs';
import path from 'node:path';
import chokidar, { FSWatcher } from 'chokidar';
import { AgentId, AppSettings, MeltdownFlag, Session } from '../src/core/types';
import { AGENT_PLUGINS, parseSessionContent } from '../src/core/parsers/registry';
import { analyzeSession } from '../src/core/analyzer/registry';
import { getBuiltInSamples } from '../src/core/samples/built-in';
import { loadRuntimeState, saveRuntimeState } from './store';

const LIVE_WINDOW_MS = 1000 * 60 * 5;
export const FLAGGED_PIN_MS = 1000 * 60 * 30;
const MAX_FILES_PER_AGENT = 25;
const MAX_TAIL_BYTES = 512 * 1024;
const HEAD_TITLE_BYTES = 32 * 1024;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

export interface SessionWatcherOptions {
  homeDir: string;
  settings: AppSettings;
  statePath?: string;
  onAlert: (alert: { session: Session; flag: MeltdownFlag }) => void;
  onChange: () => void;
}

function collectJsonlFiles(
  rootDir: string,
  limit: number,
  agentId: AgentId
): Array<{ filePath: string; mtimeMs: number }> {
  const found: Array<{ filePath: string; mtimeMs: number }> = [];
  if (!rootDir || !fs.existsSync(rootDir)) return found;

  const stack = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'browser_sandbox') continue;
        stack.push(full);
      } else if (entry.isFile()) {
        const lower = entry.name.toLowerCase();
        const fullLower = full.replace(/\\/g, '/').toLowerCase();
        if (!lower.endsWith('.jsonl')) continue;
        if (agentId === 'antigravity' && lower !== 'transcript.jsonl') continue;
        if (agentId === 'gemini' && !fullLower.includes('/chats/')) continue;
        if (agentId === 'cursor' && !fullLower.includes('/agent-transcripts/')) continue;
        try {
          const stat = fs.statSync(full);
          if (stat.size === 0) continue;
          found.push({ filePath: full, mtimeMs: stat.mtimeMs });
        } catch {
          // ignore unreadable file
        }
      }
    }
  }

  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return found.slice(0, limit);
}

export class SessionWatcher {
  private homeDir: string;
  private settings: AppSettings;
  private statePath?: string;
  private onAlert: SessionWatcherOptions['onAlert'];
  private onChange: () => void;
  private sessions = new Map<string, Session>();
  private samples: Session[] = [];
  private watchers: FSWatcher[] = [];
  private notifiedIncidents = new Set<string>();
  private mutedSessions = new Set<string>();
  private dismissedSessions = new Set<string>();
  private paused = false;

  constructor(opts: SessionWatcherOptions) {
    this.homeDir = opts.homeDir;
    this.settings = opts.settings;
    this.statePath = opts.statePath;
    this.onAlert = opts.onAlert;
    this.onChange = opts.onChange;
    if (this.statePath) {
      const persisted = loadRuntimeState(this.statePath);
      this.mutedSessions = new Set(persisted.mutedSessionIds);
      this.dismissedSessions = new Set(persisted.dismissedSessionIds);
    }
    this.rebuildSamples();
  }

  private persistRuntimeState(): void {
    if (!this.statePath) return;
    try {
      saveRuntimeState(this.statePath, {
        mutedSessionIds: Array.from(this.mutedSessions),
        dismissedSessionIds: Array.from(this.dismissedSessions)
      });
    } catch {
      // best-effort persistence
    }
  }

  private rebuildSamples(): void {
    this.samples = getBuiltInSamples().map((s) => analyzeSession(s, this.settings.alerts));
  }

  getPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.onChange();
  }

  getMutedIds(): string[] {
    return Array.from(this.mutedSessions);
  }

  setMuted(sessionId: string, muted: boolean): void {
    if (muted) this.mutedSessions.add(sessionId);
    else this.mutedSessions.delete(sessionId);
    this.persistRuntimeState();
    this.onChange();
  }

  getDismissedIds(): string[] {
    return Array.from(this.dismissedSessions);
  }

  dismissSession(sessionId: string): void {
    this.dismissedSessions.add(sessionId);
    this.persistRuntimeState();
    this.onChange();
  }

  getVisibleSessions(now = Date.now()): Session[] {
    return this.getSessions()
      .filter((s) => !s.isSample)
      .filter((s) => {
        if (this.dismissedSessions.has(s.id)) return false;
        if (s.isLive) return true;
        const hasRed = s.flags.some((f) => f.severity === 'red');
        if (!hasRed) return false;
        const updatedMs = Date.parse(s.updatedAt) || 0;
        return now - updatedMs < FLAGGED_PIN_MS;
      });
  }

  updateSettings(settings: AppSettings): void {
    this.settings = settings;
    this.rebuildSamples();
    for (const [id, session] of this.sessions.entries()) {
      this.sessions.set(id, analyzeSession(session, this.settings.alerts));
    }
    this.onChange();
  }

  getSessions(): Session[] {
    const now = Date.now();
    const real = Array.from(this.sessions.values()).map((s) => {
      const updatedMs = Date.parse(s.updatedAt) || 0;
      const isLive = s.isLive && now - updatedMs < LIVE_WINDOW_MS;
      return isLive === s.isLive ? s : { ...s, isLive };
    });
    real.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return [...real, ...this.samples];
  }

  async scanOnce(): Promise<void> {
    for (const plugin of AGENT_PLUGINS) {
      const cfg = this.settings.watchers[plugin.id];
      if (cfg && !cfg.enabled) continue;
      const baseDir = (cfg?.customDir && cfg.customDir.trim()) || plugin.defaultBaseDir(this.homeDir);
      if (!fs.existsSync(baseDir)) continue;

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

  async start(): Promise<void> {
    await this.stop();
    await this.scanOnce();

    for (const plugin of AGENT_PLUGINS) {
      const cfg = this.settings.watchers[plugin.id];
      if (cfg && !cfg.enabled) continue;
      const baseDir = (cfg?.customDir && cfg.customDir.trim()) || plugin.defaultBaseDir(this.homeDir);
      if (!fs.existsSync(baseDir)) continue;

      const w = chokidar.watch(baseDir, {
        ignoreInitial: true,
        persistent: true,
        depth: 5,
        ignored: (filePath, stats) => {
          if (filePath.includes('node_modules') || filePath.includes('.git')) return true;
          if (stats?.isFile()) {
            const lower = filePath.replace(/\\/g, '/').toLowerCase();
            if (!lower.endsWith('.jsonl')) return true;
            if (plugin.id === 'antigravity' && !lower.endsWith('transcript.jsonl')) return true;
            if (plugin.id === 'gemini' && !lower.includes('/chats/')) return true;
            if (plugin.id === 'cursor' && !lower.includes('/agent-transcripts/')) return true;
          }
          return false;
        },
        awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 150 }
      });

      const handle = (filePath: string) => {
        if (this.paused) return;
        const lower = filePath.replace(/\\/g, '/').toLowerCase();
        if (!lower.endsWith('.jsonl')) return;
        if (plugin.id === 'antigravity' && !lower.endsWith('transcript.jsonl')) return;
        if (plugin.id === 'gemini' && !lower.includes('/chats/')) return;
        if (plugin.id === 'cursor' && !lower.includes('/agent-transcripts/')) return;
        void this.ingestFile(filePath, plugin.id, true, true);
      };

      w.on('add', handle);
      w.on('change', handle);
      this.watchers.push(w);
    }
  }

  async stop(): Promise<void> {
    await Promise.all(this.watchers.map((w) => w.close().catch(() => {})));
    this.watchers = [];
  }

  async ingestFile(
    filePath: string,
    agentId: AgentId | undefined,
    emitAlerts: boolean,
    notifyChange = true
  ): Promise<Session | null> {
    let raw: string;
    let headRaw: string | undefined;
    let mtimeMs = Date.now();
    try {
      const stat = fs.statSync(filePath);
      mtimeMs = stat.mtimeMs;
      if (stat.size > MAX_TAIL_BYTES) {
        const fd = fs.openSync(filePath, 'r');
        try {
          const headBuf = Buffer.alloc(Math.min(HEAD_TITLE_BYTES, stat.size));
          fs.readSync(fd, headBuf, 0, headBuf.length, 0);
          headRaw = headBuf.toString('utf8');

          const buf = Buffer.alloc(MAX_TAIL_BYTES);
          fs.readSync(fd, buf, 0, buf.length, stat.size - buf.length);
          raw = buf.toString('utf8');
        } finally {
          fs.closeSync(fd);
        }
      } else {
        raw = fs.readFileSync(filePath, 'utf8');
      }
    } catch {
      return null;
    }

    const isLive = Date.now() - mtimeMs < LIVE_WINDOW_MS;
    const parsed = parseSessionContent(raw, filePath, { agentId, isLive });
    if (headRaw) {
      const headParsed = parseSessionContent(headRaw, filePath, { agentId, isLive });
      const headHasUserPrompt = headParsed.steps.some(
        (s) => s.kind === 'user' || s.messages.some((m) => m.role === 'user' && m.content.trim())
      );
      if (headHasUserPrompt && headParsed.title?.trim()) {
        parsed.title = headParsed.title.trim();
      }
    }
    const analyzed = analyzeSession(parsed, this.settings.alerts);

    if (!emitAlerts) {
      for (const flag of analyzed.flags) {
        if (flag.severity === 'red') {
          this.notifiedIncidents.add(`${analyzed.id}:${flag.detectorId}`);
        }
      }
    }

    this.sessions.set(analyzed.id, analyzed);

    if (
      emitAlerts &&
      !this.paused &&
      this.settings.alerts.notificationsEnabled &&
      !this.mutedSessions.has(analyzed.id)
    ) {
      for (const flag of analyzed.flags) {
        if (flag.severity !== 'red') continue;
        const incidentKey = `${analyzed.id}:${flag.detectorId}`;
        if (this.notifiedIncidents.has(incidentKey)) continue;
        this.notifiedIncidents.add(incidentKey);
        this.onAlert({ session: analyzed, flag });
      }
    }

    if (notifyChange) {
      this.onChange();
    }
    return analyzed;
  }

  importRaw(filename: string, raw: string): Session {
    const parsed = parseSessionContent(raw, filename, { isLive: false });
    const analyzed = analyzeSession(parsed, this.settings.alerts);
    this.sessions.set(analyzed.id, analyzed);
    this.onChange();
    return analyzed;
  }
}
