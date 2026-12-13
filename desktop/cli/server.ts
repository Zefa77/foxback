import http, { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AppSettings, DEFAULT_SETTINGS, FoxbackStateSnapshot } from '../src/core/types';
import { explainFlagPlainly } from '../src/core/chat-view';
import { getSessionDisplayName } from '../src/core/parsers/helpers';
import { loadSettings, saveSettings } from './store';
import { SessionWatcher } from './watcher';
import { sendOsNotification } from './notify';

export interface StartServerOptions {
  port?: number;
  homeDir?: string;
  dataDir?: string;
  enableOsNotifications?: boolean;
}

export interface FoxbackServerHandle {
  port: number;
  url: string;
  close: () => Promise<void>;
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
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
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

export async function startFoxbackServer(opts: StartServerOptions = {}): Promise<FoxbackServerHandle> {
  const homeDir = opts.homeDir ?? os.homedir();
  const dataDir = opts.dataDir ?? path.join(homeDir, '.foxback');
  const enableOsNotifications = opts.enableOsNotifications ?? true;
  const requestedPort = opts.port ?? 4310;

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const settingsPath = path.join(dataDir, 'settings.json');
  const statePath = path.join(dataDir, 'state.json');
  const daemonFile = path.join(dataDir, 'daemon.json');
  let settings: AppSettings = loadSettings(settingsPath);

  const sseClients = new Set<ServerResponse>();
  let broadcastTimer: ReturnType<typeof setTimeout> | null = null;

  const getSnapshot = (): FoxbackStateSnapshot => ({
    sessions: watcher.getSessions(),
    settings,
    paused: watcher.getPaused(),
    mutedSessionIds: watcher.getMutedIds(),
    dismissedSessionIds: watcher.getDismissedIds(),
    homeDir
  });

  const pushSseImmediate = () => {
    if (sseClients.size === 0) return;
    const payload = `data: ${JSON.stringify(getSnapshot())}\n\n`;
    for (const client of Array.from(sseClients)) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  const scheduleBroadcast = () => {
    if (broadcastTimer) return;
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null;
      pushSseImmediate();
    }, 150);
  };

  const watcher = new SessionWatcher({
    homeDir,
    settings,
    statePath,
    onChange: scheduleBroadcast,
    onAlert: ({ session, flag }) => {
      if (!enableOsNotifications) return;
      const plain = explainFlagPlainly(flag);
      sendOsNotification(
        `Foxback · ${plain.headline} (${session.agentLabel})`,
        `${getSessionDisplayName(session)}: ${plain.explanation}`
      );
    }
  });

  let actualPort = requestedPort;
  let closing = false;

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    if (pathname === '/api/health' && req.method === 'GET') {
      const sessions = watcher.getSessions();
      const real = sessions.filter((s) => !s.isSample);
      const live = real.filter((s) => s.isLive);
      const redCount = real.reduce(
        (acc, s) => acc + s.flags.filter((f) => f.severity === 'red').length,
        0
      );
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
      const body = (await readJsonBody(req)) as Partial<AppSettings>;
      const merged: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...settings,
        ...body,
        watchers: {
          ...DEFAULT_SETTINGS.watchers,
          ...settings.watchers,
          ...(body.watchers && typeof body.watchers === 'object' ? body.watchers : {})
        },
        alerts: {
          ...DEFAULT_SETTINGS.alerts,
          ...settings.alerts,
          ...(body.alerts && typeof body.alerts === 'object' ? body.alerts : {})
        }
      };
      const watchersChanged = JSON.stringify(settings.watchers) !== JSON.stringify(merged.watchers);
      settings = merged;
      saveSettings(settingsPath, settings);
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

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, '127.0.0.1', () => {
      const addr = server.address();
      actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;
      resolve();
    });
  });

  const url = `http://127.0.0.1:${actualPort}`;
  fs.writeFileSync(
    daemonFile,
    JSON.stringify({ pid: process.pid, port: actualPort, url, startedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );

  // Start background log watching asynchronously so the server answers immediately
  void watcher.start().then(() => pushSseImmediate());

  const close = async (): Promise<void> => {
    if (closing) return;
    closing = true;
    if (broadcastTimer) clearTimeout(broadcastTimer);
    for (const client of sseClients) {
      try {
        client.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    await watcher.stop();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    try {
      if (fs.existsSync(daemonFile)) {
        const info = JSON.parse(fs.readFileSync(daemonFile, 'utf8')) as { pid?: number };
        if (info.pid === process.pid) {
          fs.unlinkSync(daemonFile);
        }
      }
    } catch {
      // ignore
    }
  };

  return { port: actualPort, url, close };
}
