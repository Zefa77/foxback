"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadSettings = loadSettings;
exports.saveSettings = saveSettings;
exports.loadRuntimeState = loadRuntimeState;
exports.saveRuntimeState = saveRuntimeState;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const types_1 = require("../src/core/types");
function loadSettings(filePath) {
    try {
        if (!node_fs_1.default.existsSync(filePath))
            return structuredClone(types_1.DEFAULT_SETTINGS);
        const raw = node_fs_1.default.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        return {
            ...types_1.DEFAULT_SETTINGS,
            ...parsed,
            watchers: {
                ...types_1.DEFAULT_SETTINGS.watchers,
                ...(parsed.watchers ?? {})
            },
            alerts: {
                ...types_1.DEFAULT_SETTINGS.alerts,
                ...(parsed.alerts ?? {})
            }
        };
    }
    catch {
        return structuredClone(types_1.DEFAULT_SETTINGS);
    }
}
function saveSettings(filePath, settings) {
    const dir = node_path_1.default.dirname(filePath);
    if (!node_fs_1.default.existsSync(dir)) {
        node_fs_1.default.mkdirSync(dir, { recursive: true });
    }
    node_fs_1.default.writeFileSync(filePath, JSON.stringify(settings, null, 2), 'utf8');
}
function loadRuntimeState(filePath) {
    try {
        if (!node_fs_1.default.existsSync(filePath)) {
            return { mutedSessionIds: [], dismissedSessionIds: [] };
        }
        const raw = node_fs_1.default.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        return {
            mutedSessionIds: Array.isArray(parsed.mutedSessionIds)
                ? parsed.mutedSessionIds.filter((x) => typeof x === 'string')
                : [],
            dismissedSessionIds: Array.isArray(parsed.dismissedSessionIds)
                ? parsed.dismissedSessionIds.filter((x) => typeof x === 'string')
                : []
        };
    }
    catch {
        return { mutedSessionIds: [], dismissedSessionIds: [] };
    }
}
function saveRuntimeState(filePath, state) {
    const dir = node_path_1.default.dirname(filePath);
    if (!node_fs_1.default.existsSync(dir)) {
        node_fs_1.default.mkdirSync(dir, { recursive: true });
    }
    node_fs_1.default.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
}
