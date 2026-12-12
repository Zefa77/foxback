"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCliCommand = parseCliCommand;
exports.pickRescueTargetSession = pickRescueTargetSession;
exports.pickExportTargetSession = pickExportTargetSession;
exports.buildDefaultReportFilename = buildDefaultReportFilename;
exports.writeIncidentReport = writeIncidentReport;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const markdown_1 = require("../src/core/export/markdown");
const watcher_1 = require("./watcher");
function parseCliCommand(argv) {
    if (argv.length === 0) {
        return { command: 'tui', args: [] };
    }
    const first = argv[0].toLowerCase();
    const rest = argv.slice(1);
    switch (first) {
        case 'tui':
        case 'ui':
        case 'watch':
            return { command: 'tui', args: rest };
        case 'start':
        case 'run':
            return { command: 'start', args: rest };
        case 'rescue':
            return { command: 'rescue', args: rest };
        case 'export':
        case 'report':
            return { command: 'export', args: rest };
        case 'autostart':
            return { command: 'autostart', args: rest };
        case 'test-alert':
        case 'test-popup':
            return { command: 'test-alert', args: rest };
        case 'status':
        case 'alerts':
            return { command: 'status', args: rest };
        case 'stop':
            return { command: 'stop', args: rest };
        case 'restart':
            return { command: 'restart', args: rest };
        case '--foreground':
        case 'fg':
            return { command: 'foreground', args: rest };
        case '--supervisor':
            return { command: 'supervisor', args: rest };
        case '-h':
        case '--help':
        case 'help':
            return { command: 'help', args: rest };
        default:
            return { command: 'help', args: argv };
    }
}
/**
 * Picks the best target session for `foxback rescue`:
 * 1. Most recently updated LIVE session with a red flag
 * 2. Fallback: most recently updated red-flagged session within 30 minutes
 */
function pickRescueTargetSession(sessions, dismissedIds = [], now = Date.now()) {
    const dismissed = new Set(dismissedIds);
    const redFlagged = sessions
        .filter((s) => !s.isSample && !dismissed.has(s.id))
        .filter((s) => s.flags.some((f) => f.severity === 'red'))
        .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
    const live = redFlagged.find((s) => s.isLive);
    if (live)
        return live;
    const recentPinned = redFlagged.find((s) => {
        const updatedMs = Date.parse(s.updatedAt) || 0;
        return now - updatedMs < watcher_1.FLAGGED_PIN_MS;
    });
    return recentPinned ?? null;
}
/**
 * Picks the best target session for `foxback export`:
 * 1. Live or recent red-flagged session
 * 2. Fallback: most recently updated real session
 */
function pickExportTargetSession(sessions, dismissedIds = [], now = Date.now()) {
    const flagged = pickRescueTargetSession(sessions, dismissedIds, now);
    if (flagged)
        return flagged;
    const dismissed = new Set(dismissedIds);
    const real = sessions
        .filter((s) => !s.isSample && !dismissed.has(s.id))
        .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
    return real[0] ?? null;
}
function buildDefaultReportFilename(session, now = new Date()) {
    const slug = (session.workspaceName || session.agentId || 'session')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32) || 'session';
    const datePart = now.toISOString().slice(0, 10);
    return `foxback-report-${slug}-${datePart}.md`;
}
function writeIncidentReport(session, opts) {
    const markdown = (0, markdown_1.buildMarkdownPostMortem)(session, { hidePaths: Boolean(opts?.hidePaths) });
    const baseDir = opts?.cwd ?? process.cwd();
    const rawTarget = opts?.outputPath?.trim();
    const filePath = rawTarget
        ? node_path_1.default.isAbsolute(rawTarget)
            ? rawTarget
            : node_path_1.default.resolve(baseDir, rawTarget)
        : node_path_1.default.join(baseDir, buildDefaultReportFilename(session));
    const dir = node_path_1.default.dirname(filePath);
    if (!node_fs_1.default.existsSync(dir)) {
        node_fs_1.default.mkdirSync(dir, { recursive: true });
    }
    node_fs_1.default.writeFileSync(filePath, markdown, 'utf8');
    return { filePath, fileName: node_path_1.default.basename(filePath), markdown };
}
