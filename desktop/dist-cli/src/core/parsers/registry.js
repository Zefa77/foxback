"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AGENT_PLUGINS = void 0;
exports.getAgentPlugin = getAgentPlugin;
exports.parseSessionContent = parseSessionContent;
const claude_1 = require("./claude");
const codex_1 = require("./codex");
const antigravity_1 = require("./antigravity");
const gemini_1 = require("./gemini");
const cursor_1 = require("./cursor");
const open_json_1 = require("./open-json");
const helpers_1 = require("./helpers");
exports.AGENT_PLUGINS = [
    claude_1.claudePlugin,
    codex_1.codexPlugin,
    antigravity_1.antigravityPlugin,
    gemini_1.geminiPlugin,
    cursor_1.cursorPlugin
];
function getAgentPlugin(id) {
    return exports.AGENT_PLUGINS.find((p) => p.id === id);
}
function parseSessionContent(raw, sourcePath, opts) {
    const id = opts?.id ?? `sess-${(0, helpers_1.hashId)(sourcePath)}`;
    const meta = {
        id,
        sourcePath,
        workspaceName: opts?.workspaceName,
        isLive: opts?.isLive
    };
    if (opts?.agentId) {
        const plugin = getAgentPlugin(opts.agentId);
        if (plugin)
            return plugin.parseJsonl(raw, meta);
    }
    const trimmed = raw.trim();
    const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? '';
    for (const plugin of exports.AGENT_PLUGINS) {
        if (plugin.canParse(sourcePath, firstLine)) {
            return plugin.parseJsonl(raw, meta);
        }
    }
    if (sourcePath.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
        return (0, open_json_1.parseOpenJson)(raw, meta);
    }
    return claude_1.claudePlugin.parseJsonl(raw, meta);
}
