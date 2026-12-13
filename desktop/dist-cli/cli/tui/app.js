"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runInteractiveTui = runInteractiveTui;
const types_1 = require("../../src/core/types");
const prompt_builder_1 = require("../../src/core/rescue/prompt-builder");
const clipboard_1 = require("../clipboard");
const commands_1 = require("../commands");
const autostart_1 = require("../autostart");
const render_1 = require("./render");
const splash_1 = require("./splash");
const ENTER_ALT_SCREEN = '\x1b[?1049h\x1b[?25l';
const EXIT_ALT_SCREEN = '\x1b[?25h\x1b[?1049l';
const ENABLE_MOUSE_CLICK = '\x1b[?1000h\x1b[?1006h';
const DISABLE_MOUSE_CLICK = '\x1b[?1006l\x1b[?1000l';
const CURSOR_HOME = '\x1b[H';
const CLEAR_TO_END = '\x1b[J';
async function postJson(url, body) {
    try {
        await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
    }
    catch {
        // daemon reconnect handled by SSE loop
    }
}
async function runInteractiveTui(daemonUrl) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
        console.log('Foxback TUI requires an interactive terminal. Use `foxback status` or `foxback rescue` in non-TTY scripts.');
        return;
    }
    let snapshot = {
        sessions: [],
        settings: structuredClone(types_1.DEFAULT_SETTINGS),
        paused: false,
        mutedSessionIds: [],
        dismissedSessionIds: [],
        homeDir: ''
    };
    const ui = {
        selectedIndex: 0,
        settingsOpen: false,
        settingsCursor: 0,
        inspectorOpen: false,
        inspectorCursor: 0,
        steerPrompt: null,
        showDemo: false,
        autostartEnabled: (0, autostart_1.getAutostartStatus)().enabled,
        toast: null
    };
    let toastTimer = null;
    let splashActive = true;
    let splashTick = 0;
    let splashTimer = null;
    let exited = false;
    const sseAbort = new AbortController();
    const stopSplashAnimation = () => {
        if (splashTimer) {
            clearInterval(splashTimer);
            splashTimer = null;
        }
    };
    const dismissSplash = () => {
        if (!splashActive)
            return;
        splashActive = false;
        stopSplashAnimation();
        process.stdout.write(DISABLE_MOUSE_CLICK);
        draw();
    };
    const draw = () => {
        if (exited)
            return;
        const cols = process.stdout.columns || 100;
        const rows = process.stdout.rows || 28;
        const frame = splashActive
            ? (0, splash_1.renderSplashScreen)(snapshot, cols, rows, splashTick)
            : (0, render_1.renderCockpit)(snapshot, ui, cols, rows);
        process.stdout.write(CURSOR_HOME + frame + CLEAR_TO_END);
    };
    const showToast = (msg, ms = 2400) => {
        ui.toast = msg;
        if (toastTimer)
            clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            ui.toast = null;
            draw();
        }, ms);
        draw();
    };
    const saveSettingsUpdate = (next) => {
        snapshot = { ...snapshot, settings: next };
        void postJson(`${daemonUrl}/api/settings`, next);
        draw();
    };
    const applySettingAction = (delta) => {
        const rows = (0, render_1.getSettingsRows)(snapshot, ui.autostartEnabled);
        const row = rows[ui.settingsCursor];
        if (!row)
            return;
        const next = structuredClone(snapshot.settings);
        switch (row.id) {
            case 'autostart': {
                const res = ui.autostartEnabled ? (0, autostart_1.disableAutostart)() : (0, autostart_1.enableAutostart)();
                ui.autostartEnabled = (0, autostart_1.getAutostartStatus)().enabled;
                showToast(res.ok ? res.message.split('\n')[0] : 'Global install needed: npm install -g foxback', 3200);
                return;
            }
            case 'notifications':
                next.alerts.notificationsEnabled = !next.alerts.notificationsEnabled;
                saveSettingsUpdate(next);
                return;
            case 'dollarCapEnabled':
                next.alerts.dollarCapEnabled = !next.alerts.dollarCapEnabled;
                saveSettingsUpdate(next);
                return;
            case 'dollarCapUsd':
                next.alerts.dollarCapUsd = Math.max(0.5, Number((next.alerts.dollarCapUsd + (delta || 0.5) * 0.5).toFixed(2)));
                saveSettingsUpdate(next);
                return;
            case 'retryLoopCount':
                next.alerts.retryLoopCount = Math.max(2, Math.min(10, next.alerts.retryLoopCount + (delta || 1)));
                saveSettingsUpdate(next);
                return;
            case 'contextPercent':
                next.alerts.contextPercentThreshold = Math.max(50, Math.min(98, next.alerts.contextPercentThreshold + (delta || 1) * 5));
                saveSettingsUpdate(next);
                return;
            case 'massDeletion':
                next.alerts.massDeletionLines = Math.max(30, Math.min(1000, next.alerts.massDeletionLines + (delta || 1) * 25));
                saveSettingsUpdate(next);
                return;
            case 'claude':
            case 'codex':
            case 'antigravity':
            case 'gemini':
            case 'cursor': {
                const cur = next.watchers[row.id] ?? { enabled: true, customDir: '' };
                next.watchers[row.id] = { ...cur, enabled: !cur.enabled };
                saveSettingsUpdate(next);
                return;
            }
        }
    };
    const cleanup = () => {
        if (exited)
            return;
        exited = true;
        sseAbort.abort();
        stopSplashAnimation();
        if (toastTimer)
            clearTimeout(toastTimer);
        if (process.stdin.isTTY) {
            try {
                process.stdin.setRawMode(false);
            }
            catch {
                // ignore
            }
            process.stdin.pause();
        }
        process.stdout.write(DISABLE_MOUSE_CLICK + EXIT_ALT_SCREEN);
        console.log('Foxback hidden — still watching in the background. Run `foxback stop` to turn it off.');
    };
    process.stdout.write(ENTER_ALT_SCREEN + ENABLE_MOUSE_CLICK);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    splashTimer = setInterval(() => {
        if (!splashActive || exited) {
            stopSplashAnimation();
            return;
        }
        splashTick = (splashTick + 1) % 10000;
        draw();
    }, 85);
    const onResize = () => draw();
    process.stdout.on('resize', onResize);
    const exitPromise = new Promise((resolve) => {
        const finish = () => {
            process.stdout.off('resize', onResize);
            process.stdin.off('data', onKey);
            cleanup();
            resolve();
        };
        const onKey = (chunk) => {
            if (chunk === '\u0003') {
                finish();
                return;
            }
            if (splashActive) {
                dismissSplash();
                return;
            }
            // Ignore any trailing SGR mouse release packet after dismissing splash
            if (chunk.startsWith('\x1b[<')) {
                return;
            }
            if (ui.settingsOpen) {
                const rows = (0, render_1.getSettingsRows)(snapshot, ui.autostartEnabled);
                if (chunk === '\x1b' || chunk === 's' || chunk === 'S' || chunk === 'q') {
                    ui.settingsOpen = false;
                    draw();
                    return;
                }
                if (chunk === '\x1b[A' || chunk === 'k') {
                    ui.settingsCursor = (ui.settingsCursor - 1 + rows.length) % rows.length;
                    draw();
                    return;
                }
                if (chunk === '\x1b[B' || chunk === 'j') {
                    ui.settingsCursor = (ui.settingsCursor + 1) % rows.length;
                    draw();
                    return;
                }
                if (chunk === '\x1b[D' || chunk === '-') {
                    applySettingAction(-1);
                    return;
                }
                if (chunk === '\x1b[C' || chunk === '+' || chunk === '=') {
                    applySettingAction(1);
                    return;
                }
                if (chunk === ' ' || chunk === '\r' || chunk === '\n') {
                    applySettingAction(0);
                    return;
                }
                return;
            }
            const sessions = (0, render_1.getDisplaySessions)(snapshot, ui.showDemo);
            const selected = sessions[Math.max(0, Math.min(ui.selectedIndex, Math.max(0, sessions.length - 1)))];
            if (ui.steerPrompt) {
                if (chunk === '\x1b') {
                    ui.steerPrompt = null;
                    draw();
                    return;
                }
                if (chunk === '\r' || chunk === '\n') {
                    const pending = ui.steerPrompt;
                    ui.steerPrompt = null;
                    if (selected) {
                        const note = pending.text.trim();
                        const prompt = (0, prompt_builder_1.buildRescuePrompt)(selected, pending.stepIndex, {
                            mode: pending.mode,
                            steerNote: note || undefined
                        });
                        const res = (0, clipboard_1.copyToClipboard)(prompt);
                        const label = pending.mode === 'nudge' ? 'Rescue Prompt' : 'Fresh Handoff';
                        showToast(res.ok
                            ? note
                                ? `Copied ${label} with note`
                                : `Copied ${label} to clipboard`
                            : `Clipboard error: ${res.error}`);
                    }
                    else {
                        draw();
                    }
                    return;
                }
                if (chunk === '\x7f' || chunk === '\b') {
                    ui.steerPrompt = { ...ui.steerPrompt, text: ui.steerPrompt.text.slice(0, -1) };
                    draw();
                    return;
                }
                // Ignore ANSI escape sequences (arrow keys, etc.) while typing
                if (chunk.startsWith('\x1b'))
                    return;
                const printable = chunk.replace(/[\x00-\x1f\x7f]/g, '');
                if (printable.length > 0) {
                    ui.steerPrompt = {
                        ...ui.steerPrompt,
                        text: (ui.steerPrompt.text + printable).slice(0, 160)
                    };
                    draw();
                }
                return;
            }
            const copyGitUndo = (fromStepIndex) => {
                if (!selected)
                    return;
                const undo = (0, prompt_builder_1.buildGitUndoCommand)(selected, fromStepIndex);
                if (!undo) {
                    showToast('No edited files to undo in this session');
                    return;
                }
                const res = (0, clipboard_1.copyToClipboard)(undo.command);
                showToast(res.ok
                    ? `Copied git undo for ${undo.files.length} file${undo.files.length === 1 ? '' : 's'}`
                    : `Clipboard error: ${res.error}`, 3200);
            };
            const exportSelectedReport = () => {
                if (!selected)
                    return;
                try {
                    const saved = (0, commands_1.writeIncidentReport)(selected);
                    showToast(`Saved report: ${saved.fileName}`, 3200);
                }
                catch (err) {
                    showToast(`Export error: ${err instanceof Error ? err.message : String(err)}`, 3200);
                }
            };
            if (ui.inspectorOpen) {
                const stepCount = selected?.steps.length ?? 0;
                if (chunk === '\x1b' || chunk === 'i' || chunk === 'I' || chunk === 'q' || chunk === '\x7f' || chunk === '\b') {
                    ui.inspectorOpen = false;
                    draw();
                    return;
                }
                if ((chunk === '\x1b[A' || chunk === 'k') && stepCount > 0) {
                    ui.inspectorCursor = Math.max(0, (ui.inspectorCursor ?? 0) - 1);
                    draw();
                    return;
                }
                if ((chunk === '\x1b[B' || chunk === 'j') && stepCount > 0) {
                    ui.inspectorCursor = Math.min(stepCount - 1, (ui.inspectorCursor ?? 0) + 1);
                    draw();
                    return;
                }
                if ((chunk === 'n' || chunk === 'N') && stepCount > 0) {
                    const nextIdx = (0, render_1.findAdjacentFlagStep)(selected, ui.inspectorCursor ?? 0, 1);
                    if (nextIdx === null) {
                        showToast('No flagged problems in this session');
                    }
                    else {
                        ui.inspectorCursor = nextIdx;
                        draw();
                    }
                    return;
                }
                if ((chunk === 'p' || chunk === 'P') && stepCount > 0) {
                    const prevIdx = (0, render_1.findAdjacentFlagStep)(selected, ui.inspectorCursor ?? 0, -1);
                    if (prevIdx === null) {
                        showToast('No flagged problems in this session');
                    }
                    else {
                        ui.inspectorCursor = prevIdx;
                        draw();
                    }
                    return;
                }
                if ((chunk === 'r' || chunk === 'R') && selected) {
                    ui.steerPrompt = {
                        mode: 'nudge',
                        stepIndex: ui.inspectorCursor ?? Math.max(0, stepCount - 1),
                        text: ''
                    };
                    draw();
                    return;
                }
                if ((chunk === 'h' || chunk === 'H') && selected) {
                    ui.steerPrompt = {
                        mode: 'fresh',
                        stepIndex: ui.inspectorCursor ?? Math.max(0, stepCount - 1),
                        text: ''
                    };
                    draw();
                    return;
                }
                if ((chunk === 'u' || chunk === 'U') && selected) {
                    copyGitUndo(ui.inspectorCursor ?? 0);
                    return;
                }
                if (chunk === 'e' || chunk === 'E') {
                    exportSelectedReport();
                    return;
                }
                return;
            }
            if (chunk === 'q' || chunk === 'Q') {
                finish();
                return;
            }
            if ((chunk === '\r' || chunk === '\n' || chunk === 'i' || chunk === 'I') && selected) {
                const topFlag = selected.flags.find((f) => f.severity === 'red') ?? selected.flags[0];
                ui.inspectorCursor = topFlag?.stepIndex ?? Math.max(0, selected.steps.length - 1);
                ui.inspectorOpen = true;
                draw();
                return;
            }
            if ((chunk === 'e' || chunk === 'E') && selected) {
                exportSelectedReport();
                return;
            }
            if (chunk === 's' || chunk === 'S') {
                ui.autostartEnabled = (0, autostart_1.getAutostartStatus)().enabled;
                ui.settingsOpen = true;
                ui.settingsCursor = 0;
                draw();
                return;
            }
            if (chunk === 'p' || chunk === 'P') {
                const nextPaused = !snapshot.paused;
                snapshot = { ...snapshot, paused: nextPaused };
                void postJson(`${daemonUrl}/api/paused`, { paused: nextPaused });
                showToast(nextPaused ? 'Watching paused' : 'Watching resumed');
                return;
            }
            if (chunk === 'd' || chunk === 'D') {
                ui.showDemo = !ui.showDemo;
                ui.selectedIndex = 0;
                showToast(ui.showDemo ? 'Showing built-in demo meltdown' : 'Demo hidden');
                return;
            }
            if (chunk === '\x1b[A' || chunk === 'k') {
                if (sessions.length > 0) {
                    ui.selectedIndex = (ui.selectedIndex - 1 + sessions.length) % sessions.length;
                    draw();
                }
                return;
            }
            if (chunk === '\x1b[B' || chunk === 'j') {
                if (sessions.length > 0) {
                    ui.selectedIndex = (ui.selectedIndex + 1) % sessions.length;
                    draw();
                }
                return;
            }
            if ((chunk === 'r' || chunk === 'R') && selected) {
                const topFlag = selected.flags.find((f) => f.severity === 'red') ?? selected.flags[0];
                ui.steerPrompt = {
                    mode: 'nudge',
                    stepIndex: topFlag?.stepIndex ?? Math.max(0, selected.steps.length - 1),
                    text: ''
                };
                draw();
                return;
            }
            if ((chunk === 'h' || chunk === 'H') && selected) {
                const topFlag = selected.flags.find((f) => f.severity === 'red') ?? selected.flags[0];
                ui.steerPrompt = {
                    mode: 'fresh',
                    stepIndex: topFlag?.stepIndex ?? Math.max(0, selected.steps.length - 1),
                    text: ''
                };
                draw();
                return;
            }
            if ((chunk === 'u' || chunk === 'U') && selected) {
                const topFlag = selected.flags.find((f) => f.severity === 'red') ?? selected.flags[0];
                copyGitUndo(topFlag?.stepIndex);
                return;
            }
            if ((chunk === 'm' || chunk === 'M') && selected && !selected.isSample) {
                const alreadyMuted = snapshot.mutedSessionIds.includes(selected.id);
                void postJson(`${daemonUrl}/api/mute`, { sessionId: selected.id, muted: !alreadyMuted });
                showToast(alreadyMuted ? `Unmuted ${selected.workspaceName}` : `Muted alerts for ${selected.workspaceName}`);
                return;
            }
            if ((chunk === 'c' || chunk === 'C') && selected && !selected.isSample) {
                void postJson(`${daemonUrl}/api/dismiss`, { sessionId: selected.id });
                showToast(`Cleared ${selected.workspaceName}`);
            }
        };
        process.stdin.on('data', onKey);
    });
    // Initial fetch + SSE live stream with automatic reconnect on transient daemon restart
    const streamTask = (async () => {
        while (!exited) {
            try {
                const res = await fetch(`${daemonUrl}/api/events`, { signal: sseAbort.signal });
                if (!res.ok || !res.body) {
                    await new Promise((r) => setTimeout(r, 1000));
                    continue;
                }
                const reader = res.body.getReader();
                const decoder = new TextDecoder();
                let buf = '';
                while (!exited) {
                    const { done, value } = await reader.read();
                    if (done)
                        break;
                    buf += decoder.decode(value, { stream: true });
                    let idx;
                    while ((idx = buf.indexOf('\n\n')) !== -1) {
                        const chunk = buf.slice(0, idx);
                        buf = buf.slice(idx + 2);
                        for (const line of chunk.split('\n')) {
                            if (!line.startsWith('data: '))
                                continue;
                            try {
                                snapshot = JSON.parse(line.slice(6));
                                draw();
                            }
                            catch {
                                // ignore malformed SSE frame
                            }
                        }
                    }
                }
            }
            catch {
                if (exited)
                    break;
                await new Promise((r) => setTimeout(r, 1000));
            }
        }
    })();
    draw();
    try {
        await exitPromise;
    }
    finally {
        cleanup();
    }
    await streamTask;
}
