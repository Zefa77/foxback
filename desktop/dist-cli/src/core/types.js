"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SETTINGS = void 0;
exports.DEFAULT_SETTINGS = {
    watchers: {
        claude: { enabled: true, customDir: '' },
        codex: { enabled: true, customDir: '' },
        antigravity: { enabled: true, customDir: '' },
        gemini: { enabled: true, customDir: '' },
        cursor: { enabled: true, customDir: '' }
    },
    alerts: {
        notificationsEnabled: true,
        dollarCapEnabled: false,
        dollarCapUsd: 2.0,
        contextPercentThreshold: 85,
        retryLoopCount: 3,
        massDeletionLines: 100
    },
    theme: 'dark',
    primaryMetric: 'dollars',
    autoHideTrivial: true,
    launchAtLogin: false,
    dismissedFirstRunBanner: false
};
