import { AgentId, AgentPlugin, Session } from '../types';
import { claudePlugin } from './claude';
import { codexPlugin } from './codex';
import { antigravityPlugin } from './antigravity';
import { geminiPlugin } from './gemini';
import { cursorPlugin } from './cursor';
import { parseOpenJson } from './open-json';
import { hashId } from './helpers';

export const AGENT_PLUGINS: AgentPlugin[] = [
  claudePlugin,
  codexPlugin,
  antigravityPlugin,
  geminiPlugin,
  cursorPlugin
];

export function getAgentPlugin(id: AgentId): AgentPlugin | undefined {
  return AGENT_PLUGINS.find((p) => p.id === id);
}

export function parseSessionContent(
  raw: string,
  sourcePath: string,
  opts?: { id?: string; agentId?: AgentId; workspaceName?: string; isLive?: boolean }
): Session {
  const id = opts?.id ?? `sess-${hashId(sourcePath)}`;
  const meta = {
    id,
    sourcePath,
    workspaceName: opts?.workspaceName,
    isLive: opts?.isLive
  };

  if (opts?.agentId) {
    const plugin = getAgentPlugin(opts.agentId);
    if (plugin) return plugin.parseJsonl(raw, meta);
  }

  const trimmed = raw.trim();
  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? '';

  for (const plugin of AGENT_PLUGINS) {
    if (plugin.canParse(sourcePath, firstLine)) {
      return plugin.parseJsonl(raw, meta);
    }
  }

  if (sourcePath.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseOpenJson(raw, meta);
  }

  return claudePlugin.parseJsonl(raw, meta);
}
