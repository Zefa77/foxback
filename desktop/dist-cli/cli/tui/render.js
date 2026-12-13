"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripAnsi = void 0;
exports.findAdjacentFlagStep = findAdjacentFlagStep;
exports.getDisplaySessions = getDisplaySessions;
exports.getSettingsRows = getSettingsRows;
exports.renderCockpit = renderCockpit;
const chat_view_1 = require("../../src/core/chat-view");
const helpers_1 = require("../../src/core/parsers/helpers");
const step_summary_1 = require("../../src/core/step-summary");
const prompt_builder_1 = require("../../src/core/rescue/prompt-builder");
const watcher_1 = require("../watcher");
const braille_1 = require("./braille");
const logo_1 = require("./logo");
Object.defineProperty(exports, "stripAnsi", { enumerable: true, get: function () { return logo_1.stripAnsi; } });
const mascot_1 = require("./mascot");
/**
 * Finds the next (`direction = 1`) or previous (`direction = -1`) flagged step
 * index in a session, wrapping around cleanly. Returns null if no steps have flags.
 */
function findAdjacentFlagStep(session, currentIndex, direction) {
    if (!session || session.steps.length === 0)
        return null;
    const flaggedIndices = session.steps
        .map((s, idx) => (s.flags.length > 0 ? idx : -1))
        .filter((idx) => idx >= 0);
    if (flaggedIndices.length === 0)
        return null;
    if (direction === 1) {
        const next = flaggedIndices.find((idx) => idx > currentIndex);
        return next !== undefined ? next : flaggedIndices[0];
    }
    for (let i = flaggedIndices.length - 1; i >= 0; i--) {
        if (flaggedIndices[i] < currentIndex)
            return flaggedIndices[i];
    }
    return flaggedIndices[flaggedIndices.length - 1];
}
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
// Watermark Zen palette (true-color, transparent-terminal friendly)
const C_WHITE = '\x1b[38;2;236;239;246m';
const C_SUB = '\x1b[38;2;138;146;170m';
const C_DIM = '\x1b[38;2;78;86;110m';
const C_LINE = '\x1b[38;2;42;47;62m';
const C_ORANGE = '\x1b[38;2;249;115;22m';
const C_RED = '\x1b[38;2;244;96;116m';
const C_GREEN = '\x1b[38;2;134;212;148m';
const C_YELLOW = '\x1b[38;2;224;175;104m';
const C_CYAN = '\x1b[38;2;125;207;255m';
// Subtle centered background mascot tones (like fastfetch monochrome/warm Braille)
const C_FOX_BG_FUR = '\x1b[38;2;86;64;52m';
const C_FOX_BG_GLOW = '\x1b[38;2;182;166;152m';
// Brighter hero mascot tones for narrow stacked layout (no overlapping text)
const C_FOX_HERO_FUR = '\x1b[38;2;218;116;48m';
const C_FOX_HERO_GLOW = '\x1b[38;2;248;232;212m';
const BG_TOAST = '\x1b[48;2;24;43;30m\x1b[38;2;158;206;106m\x1b[1m';
const BG_INPUT = '\x1b[48;2;32;37;52m\x1b[38;2;236;239;246m';
class TerminalCanvas {
    width;
    height;
    grid;
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.grid = Array.from({ length: height }, () => Array.from({ length: width }, () => ({ ch: ' ', style: '' })));
    }
    setCell(row, col, ch, style) {
        if (row < 0 || row >= this.height || col < 0 || col >= this.width)
            return;
        this.grid[row][col] = { ch, style };
    }
    stampMascot(mascot, startRow, startCol, furStyle, glowStyle) {
        for (let r = 0; r < mascot.height; r++) {
            const rowData = mascot.rows[r];
            if (!rowData)
                continue;
            const gr = startRow + r;
            if (gr < 0 || gr >= this.height)
                continue;
            for (let c = 0; c < mascot.width; c++) {
                const tag = rowData.tags[c];
                if (!tag || tag === ' ')
                    continue;
                const gc = startCol + c;
                if (gc < 0 || gc >= this.width)
                    continue;
                this.grid[gr][gc] = {
                    ch: rowData.chars[c] ?? ' ',
                    style: tag === 'g' ? glowStyle : furStyle
                };
            }
        }
    }
    /**
     * Writes plain text with a clean 1-cell breathing margin on left/right so
     * background Braille dots never collide with readable text.
     */
    putText(row, col, text, style, maxCols) {
        if (row < 0 || row >= this.height || !text)
            return;
        const limit = maxCols !== undefined ? Math.min(text.length, Math.max(0, maxCols)) : text.length;
        if (limit <= 0)
            return;
        // 1-cell breathing margin on left if inside canvas
        if (col - 1 >= 0 && col - 1 < this.width && text[0] !== ' ') {
            const prev = this.grid[row][col - 1];
            if (prev.style === C_FOX_BG_FUR || prev.style === C_FOX_BG_GLOW) {
                this.grid[row][col - 1] = { ch: ' ', style: '' };
            }
        }
        let lastWritten = col;
        for (let i = 0; i < limit; i++) {
            const c = col + i;
            if (c < 0)
                continue;
            if (c >= this.width)
                break;
            this.grid[row][c] = { ch: text[i], style };
            lastWritten = c;
        }
        // 1-cell breathing margin on right if inside canvas
        if (lastWritten + 1 < this.width && text[limit - 1] !== ' ') {
            const next = this.grid[row][lastWritten + 1];
            if (next.style === C_FOX_BG_FUR || next.style === C_FOX_BG_GLOW) {
                this.grid[row][lastWritten + 1] = { ch: ' ', style: '' };
            }
        }
    }
    putAnsi(row, col, ansiStr, maxCols) {
        if (row < 0 || row >= this.height)
            return;
        let curStyle = '';
        let i = 0;
        let written = 0;
        const limit = maxCols ?? this.width - col;
        while (i < ansiStr.length && written < limit) {
            if (ansiStr[i] === '\x1b' && ansiStr[i + 1] === '[') {
                const end = ansiStr.indexOf('m', i);
                if (end !== -1) {
                    const seq = ansiStr.slice(i, end + 1);
                    curStyle = seq === RESET ? '' : curStyle + seq;
                    i = end + 1;
                    continue;
                }
            }
            const c = col + written;
            if (c >= 0 && c < this.width) {
                this.grid[row][c] = { ch: ansiStr[i], style: curStyle };
            }
            written++;
            i++;
        }
    }
    drawHairline(row, colStart, colEnd) {
        if (row < 0 || row >= this.height)
            return;
        const s = Math.max(0, colStart);
        const e = Math.min(this.width - 1, colEnd);
        for (let c = s; c <= e; c++) {
            this.grid[row][c] = { ch: '─', style: C_LINE };
        }
    }
    toAnsiString() {
        const out = [];
        for (let r = 0; r < this.height; r++) {
            let line = '';
            let activeStyle = '';
            for (let c = 0; c < this.width; c++) {
                const cell = this.grid[r][c];
                if (cell.style !== activeStyle) {
                    line += activeStyle ? RESET : '';
                    line += cell.style;
                    activeStyle = cell.style;
                }
                line += cell.ch;
            }
            if (activeStyle)
                line += RESET;
            out.push(line);
        }
        return out.join('\n');
    }
}
function wrapPlain(text, maxWidth, maxLines) {
    const safeW = Math.max(10, maxWidth);
    const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
        if (!cur) {
            cur = w.slice(0, safeW);
        }
        else if (cur.length + 1 + w.length <= safeW) {
            cur += ' ' + w;
        }
        else {
            lines.push(cur);
            if (lines.length >= maxLines)
                return lines;
            cur = w.slice(0, safeW);
        }
    }
    if (cur && lines.length < maxLines)
        lines.push(cur);
    return lines;
}
function truncateText(text, maxWidth) {
    if (maxWidth <= 0)
        return '';
    if (text.length <= maxWidth)
        return text;
    if (maxWidth <= 1)
        return text.slice(0, maxWidth);
    return text.slice(0, maxWidth - 1) + '…';
}
function getDisplaySessions(snapshot, showDemo, now = Date.now()) {
    const dismissed = new Set(snapshot.dismissedSessionIds ?? []);
    const liveOrPinned = snapshot.sessions
        .filter((s) => !s.isSample)
        .filter((s) => {
        if (dismissed.has(s.id))
            return false;
        if (s.isLive)
            return true;
        const hasRed = s.flags.some((f) => f.severity === 'red');
        if (!hasRed)
            return false;
        const updatedMs = Date.parse(s.updatedAt) || 0;
        return now - updatedMs < watcher_1.FLAGGED_PIN_MS;
    });
    if (liveOrPinned.length > 0)
        return liveOrPinned;
    if (showDemo) {
        return snapshot.sessions.filter((s) => s.isSample);
    }
    return [];
}
function getTopFlag(session) {
    const reds = session.flags.filter((f) => f.severity === 'red');
    if (reds.length > 0)
        return reds[reds.length - 1];
    const yellows = session.flags.filter((f) => f.severity === 'yellow');
    return yellows[yellows.length - 1];
}
function getSettingsRows(snapshot, autostartEnabled) {
    const a = snapshot.settings.alerts;
    return [
        { id: 'autostart', label: 'Auto-start on Login', value: autostartEnabled ? 'ON' : 'OFF' },
        { id: 'notifications', label: 'OS Pop-ups', value: a.notificationsEnabled ? 'ON' : 'OFF' },
        {
            id: 'dollarCapEnabled',
            label: 'Dollar Cap',
            value: a.dollarCapEnabled ? `ON ($${a.dollarCapUsd.toFixed(2)})` : 'OFF'
        },
        { id: 'dollarCapUsd', label: 'Dollar Cap Amount', value: `$${a.dollarCapUsd.toFixed(2)}` },
        { id: 'retryLoopCount', label: 'Retry Loop Count', value: `${a.retryLoopCount}×` },
        { id: 'contextPercent', label: 'Context Memory Limit', value: `${a.contextPercentThreshold}%` },
        { id: 'massDeletion', label: 'Mass Deletion Lines', value: `${a.massDeletionLines} lines` },
        {
            id: 'claude',
            label: 'Watch Claude Code',
            value: snapshot.settings.watchers.claude?.enabled !== false ? 'ON' : 'OFF'
        },
        {
            id: 'codex',
            label: 'Watch Codex CLI',
            value: snapshot.settings.watchers.codex?.enabled !== false ? 'ON' : 'OFF'
        },
        {
            id: 'antigravity',
            label: 'Watch Antigravity',
            value: snapshot.settings.watchers.antigravity?.enabled !== false ? 'ON' : 'OFF'
        },
        {
            id: 'gemini',
            label: 'Watch Gemini CLI',
            value: snapshot.settings.watchers.gemini?.enabled !== false ? 'ON' : 'OFF'
        },
        {
            id: 'cursor',
            label: 'Watch Cursor',
            value: snapshot.settings.watchers.cursor?.enabled !== false ? 'ON' : 'OFF'
        }
    ];
}
function renderTopHeader(canvas, snapshot, sessions, liveCount) {
    const w = canvas.width;
    const watching = !snapshot.paused;
    const popupsOn = snapshot.settings.alerts.notificationsEnabled;
    const totalSpend = sessions.reduce((acc, s) => acc + (s.totalCostUsd || 0), 0);
    canvas.putText(0, 1, 'foxback', `${BOLD}${C_ORANGE}`);
    const statusTxt = watching ? '● watching' : '● paused';
    canvas.putText(0, 11, statusTxt, watching ? C_GREEN : C_YELLOW);
    const meta = `·  ${liveCount} live  ·  pop-ups ${popupsOn ? 'on' : 'off'}`;
    const spendStr = `$${totalSpend.toFixed(2)} today`;
    const metaStart = 11 + statusTxt.length + 2;
    const maxMeta = w - spendStr.length - metaStart - 3;
    if (maxMeta > 6) {
        canvas.putText(0, metaStart, truncateText(meta, maxMeta), C_SUB);
    }
    if (w >= 46) {
        canvas.putText(0, w - spendStr.length - 1, spendStr, C_SUB);
    }
    canvas.drawHairline(1, 1, w - 2);
}
function renderBottomFooter(canvas, ui, hasAlert) {
    const w = canvas.width;
    const hrRow = canvas.height - 2;
    const footRow = canvas.height - 1;
    canvas.drawHairline(hrRow, 1, w - 2);
    if (ui.steerPrompt) {
        const label = ui.steerPrompt.mode === 'nudge' ? 'Rescue note: ' : 'Handoff note: ';
        const hint = ' [↵ copy · esc cancel]';
        const maxInput = Math.max(8, w - label.length - hint.length - 4);
        const typed = ui.steerPrompt.text;
        const shown = typed.length > maxInput ? '…' + typed.slice(-(maxInput - 1)) : typed;
        const placeholder = typed.length === 0 ? '(optional) ' : '';
        canvas.putText(footRow, 1, label, `${BOLD}${C_ORANGE}`);
        const inputStart = 1 + label.length;
        if (typed.length === 0) {
            canvas.putText(footRow, inputStart, placeholder, C_DIM, maxInput);
            canvas.putText(footRow, inputStart + Math.min(placeholder.length, maxInput), '█', C_ORANGE);
        }
        else {
            canvas.putText(footRow, inputStart, `${shown}█`, BG_INPUT, maxInput + 1);
        }
        if (w >= label.length + hint.length + 10) {
            canvas.putText(footRow, w - hint.length - 1, hint, C_DIM);
        }
        return;
    }
    if (ui.toast) {
        canvas.putText(footRow, 1, ` ${truncateText(ui.toast, w - 4)} `, BG_TOAST);
        return;
    }
    const leftHints = ui.inspectorOpen
        ? '↑↓ step   n/p problem   r rescue   h handoff   u undo   e export   esc back'
        : hasAlert
            ? '↑↓ switch   ↵ inspect   r rescue   h handoff   u undo   e export   q hide'
            : '↑↓ switch   ↵ inspect   u undo   e export   d demo   s settings   q hide';
    const rightTag = '100% local';
    if (w >= leftHints.length + rightTag.length + 5) {
        canvas.putText(footRow, 1, leftHints, C_DIM);
        canvas.putText(footRow, w - rightTag.length - 1, rightTag, C_DIM);
    }
    else {
        canvas.putText(footRow, 1, truncateText(leftHints, w - 2), C_DIM);
    }
}
function renderSettingsOverlay(canvas, snapshot, ui) {
    const rows = getSettingsRows(snapshot, ui.autostartEnabled);
    const colW = Math.min(54, canvas.width - 6);
    const startCol = Math.max(2, Math.floor((canvas.width - colW) / 2));
    const startRow = Math.max(3, Math.floor((canvas.height - rows.length - 6) / 2));
    canvas.putText(startRow, startCol, 'Settings', `${BOLD}${C_ORANGE}`);
    canvas.putText(startRow, startCol + 11, '↑↓ select · space toggle · ←→ adjust', C_DIM, colW - 11);
    canvas.drawHairline(startRow + 1, startCol, startCol + colW - 1);
    for (let i = 0; i < rows.length; i++) {
        const r = startRow + 3 + i;
        if (r >= canvas.height - 3)
            break;
        const row = rows[i];
        const isSel = i === ui.settingsCursor;
        canvas.setCell(r, startCol, isSel ? '█' : '▎', isSel ? C_ORANGE : C_LINE);
        const labelMax = Math.max(8, colW - row.value.length - 4);
        canvas.putText(r, startCol + 2, truncateText(row.label, labelMax), isSel ? `${BOLD}${C_WHITE}` : C_SUB);
        const valCol = startCol + colW - row.value.length;
        const valStyle = isSel
            ? `${BOLD}${C_ORANGE}`
            : row.value.startsWith('ON')
                ? C_GREEN
                : row.value === 'OFF'
                    ? C_DIM
                    : C_WHITE;
        canvas.putText(r, valCol, row.value, valStyle);
    }
    const closeRow = Math.min(canvas.height - 3, startRow + 4 + rows.length);
    canvas.putText(closeRow, startCol + 2, 'Close Settings', C_SUB);
    canvas.putText(closeRow, startCol + colW - 7, 'esc / s', C_ORANGE);
}
function renderStepInspectorOverlay(canvas, session, ui) {
    const col = 2;
    const colW = canvas.width - 4;
    const maxRow = canvas.height - 3;
    if (!session || session.steps.length === 0) {
        canvas.putText(3, col, 'Step Inspector', `${BOLD}${C_ORANGE}`);
        canvas.drawHairline(4, col, col + colW - 1);
        canvas.putText(6, col, 'No steps recorded for this session yet.', C_SUB, colW);
        return;
    }
    const steps = session.steps;
    const cursor = Math.max(0, Math.min(ui.inspectorCursor ?? steps.length - 1, steps.length - 1));
    const activeStep = steps[cursor];
    const headerTitle = `Steps · ${(0, helpers_1.getSessionDisplayName)(session)} (${session.agentLabel})`;
    const headerMeta = `${steps.length} steps · $${session.totalCostUsd.toFixed(2)}`;
    canvas.putText(2, col, truncateText(headerTitle, Math.max(12, colW - headerMeta.length - 2)), `${BOLD}${C_ORANGE}`);
    canvas.putText(2, col + colW - headerMeta.length, headerMeta, C_DIM);
    canvas.drawHairline(3, col, col + colW - 1);
    // Split vertical space: scrollable step list on top, selected step detail below
    const totalBodyRows = Math.max(6, maxRow - 4);
    const listHeight = Math.max(3, Math.min(steps.length, Math.floor(totalBodyRows * 0.52)));
    const half = Math.floor(listHeight / 2);
    let winStart = Math.max(0, cursor - half);
    if (winStart + listHeight > steps.length) {
        winStart = Math.max(0, steps.length - listHeight);
    }
    const winEnd = Math.min(steps.length, winStart + listHeight);
    let r = 4;
    for (let i = winStart; i < winEnd; i++) {
        if (r >= maxRow)
            break;
        const step = steps[i];
        const isSel = i === cursor;
        const hasRed = step.flags.some((f) => f.severity === 'red');
        const hasYellow = step.flags.some((f) => f.severity === 'yellow');
        const desc = (0, step_summary_1.describeStep)(step);
        const numStr = `#${String(i + 1).padStart(2, ' ')}`;
        const badge = hasRed ? ' [RED]' : hasYellow ? ' [WARN]' : '';
        const rightMeta = `$${step.costUsd.toFixed(2)}  ${step.contextPercent}%`;
        const mainMax = Math.max(10, colW - numStr.length - rightMeta.length - badge.length - 6);
        const summaryText = desc.subtitle ? `${desc.title}: ${desc.subtitle}` : desc.title;
        canvas.setCell(r, col, isSel ? '█' : '▎', isSel ? C_ORANGE : hasRed ? C_RED : C_LINE);
        canvas.putText(r, col + 2, numStr, isSel ? `${BOLD}${C_ORANGE}` : C_DIM);
        const bodyCol = col + 2 + numStr.length + 1;
        canvas.putText(r, bodyCol, truncateText(summaryText, mainMax), isSel ? `${BOLD}${C_WHITE}` : hasRed ? C_RED : C_SUB);
        if (badge) {
            const badgeCol = Math.min(col + colW - rightMeta.length - badge.length - 1, bodyCol + Math.min(summaryText.length, mainMax));
            canvas.putText(r, badgeCol, badge, hasRed ? `${BOLD}${C_RED}` : C_YELLOW);
        }
        canvas.putText(r, col + colW - rightMeta.length, rightMeta, isSel ? C_WHITE : C_DIM);
        r += 1;
    }
    if (r + 1 < maxRow) {
        canvas.drawHairline(r, col, col + colW - 1);
        r += 1;
    }
    // Detail pane for activeStep
    if (r < maxRow) {
        const desc = (0, step_summary_1.describeStep)(activeStep);
        const stepHeader = `STEP ${cursor + 1} · ${activeStep.toolName.toUpperCase()} · ${desc.title}`;
        canvas.putText(r++, col, truncateText(stepHeader, colW), `${BOLD}${C_WHITE}`);
    }
    const topStepFlag = activeStep.flags.find((f) => f.severity === 'red') ?? activeStep.flags[0];
    if (topStepFlag && r < maxRow) {
        const plain = (0, chat_view_1.explainFlagPlainly)(topStepFlag);
        canvas.putText(r++, col, truncateText(`! ${plain.headline}`, colW), topStepFlag.severity === 'red' ? `${BOLD}${C_RED}` : C_YELLOW);
        for (const line of wrapPlain(plain.explanation, colW, 2)) {
            if (r >= maxRow)
                break;
            canvas.putText(r++, col, line, C_SUB);
        }
    }
    if (activeStep.command && r < maxRow) {
        canvas.putText(r++, col, truncateText(`$ ${activeStep.command}`, colW), C_CYAN);
    }
    if (activeStep.stderr && r < maxRow) {
        for (const line of wrapPlain(`stderr: ${activeStep.stderr}`, colW, 3)) {
            if (r >= maxRow)
                break;
            canvas.putText(r++, col, line, C_RED);
        }
    }
    else if (activeStep.stdout && r < maxRow) {
        for (const line of wrapPlain(`stdout: ${activeStep.stdout}`, colW, 2)) {
            if (r >= maxRow)
                break;
            canvas.putText(r++, col, line, C_SUB);
        }
    }
    if (activeStep.fileChanges.length > 0 && r < maxRow) {
        const fc = activeStep.fileChanges[0];
        canvas.putText(r++, col, truncateText(`edit: ${fc.path} (+${fc.linesAdded} / -${fc.linesRemoved})`, colW), C_GREEN);
    }
    if (activeStep.readTarget && r < maxRow) {
        const range = activeStep.readRange ? `:${activeStep.readRange}` : '';
        canvas.putText(r++, col, truncateText(`read: ${activeStep.readTarget}${range}`, colW), C_SUB);
    }
    const note = activeStep.thought || activeStep.response;
    if (note && r < maxRow) {
        for (const line of wrapPlain(note, colW, Math.max(1, maxRow - r))) {
            if (r >= maxRow)
                break;
            canvas.putText(r++, col, line, C_DIM);
        }
    }
}
function renderActionRow(canvas, row, col, colW, label, key, primary = false) {
    if (row >= canvas.height - 2)
        return;
    canvas.putText(row, col, truncateText(label, Math.max(6, colW - key.length - 2)), primary ? `${BOLD}${C_WHITE}` : C_SUB);
    canvas.putText(row, col + colW - key.length, key, primary ? `${BOLD}${C_ORANGE}` : C_ORANGE);
}
function renderLeftRail(canvas, sessions, selectedIdx, selected, mutedSet, startRow, col, colW) {
    canvas.putText(startRow, col, 'AGENTS', `${BOLD}${C_DIM}`);
    let curRow = startRow + 2;
    if (sessions.length === 0) {
        canvas.setCell(curRow, col, '▎', C_LINE);
        canvas.putText(curRow, col + 2, 'No live agents', C_SUB, colW - 2);
        canvas.putText(curRow + 1, col + 2, 'Press d for demo', C_DIM, colW - 2);
        curRow += 4;
    }
    else {
        const maxAgents = Math.max(1, Math.min(3, Math.floor((canvas.height - curRow - 7) / 3)));
        const visible = sessions.slice(0, maxAgents);
        for (let i = 0; i < visible.length; i++) {
            const s = visible[i];
            const isSel = i === selectedIdx;
            const topFlag = getTopFlag(s);
            const isRed = topFlag?.severity === 'red';
            const isMuted = mutedSet.has(s.id);
            const costStr = `$${s.totalCostUsd.toFixed(2)}`;
            const nameMax = Math.max(6, colW - costStr.length - 4);
            const barCh = isSel ? '█' : '▎';
            const barStyle = isSel ? C_ORANGE : C_LINE;
            canvas.setCell(curRow, col, barCh, barStyle);
            canvas.setCell(curRow + 1, col, barCh, barStyle);
            canvas.putText(curRow, col + 2, truncateText((0, helpers_1.getSessionDisplayName)(s), nameMax), isSel ? `${BOLD}${C_WHITE}` : C_SUB);
            canvas.putText(curRow, col + colW - costStr.length, costStr, isSel ? `${BOLD}${C_ORANGE}` : C_DIM);
            const stateWord = isMuted
                ? 'Muted'
                : isRed
                    ? topFlag.title === 'RETRY LOOP'
                        ? 'Looping'
                        : 'Alert'
                    : 'Healthy';
            const subText = `${s.agentLabel} · ${stateWord} · ${s.peakContextPercent}%`;
            const subStyle = isSel ? (isRed ? C_RED : C_GREEN) : C_DIM;
            canvas.putText(curRow + 1, col + 2, truncateText(subText, colW - 2), subStyle);
            curRow += 3;
        }
    }
    // Compact inline Braille burn sparkline below agents
    const burnRow = Math.min(canvas.height - 6, Math.max(curRow + 1, startRow + 11));
    if (burnRow + 3 < canvas.height - 2) {
        canvas.putText(burnRow, col, 'BURN', `${BOLD}${C_DIM}`);
        const costs = selected ? selected.steps.map((s) => s.costUsd) : [];
        const maxStep = Math.max(0.4, ...costs);
        const chartW = Math.max(10, colW - 2);
        const chartRows = (0, braille_1.renderBrailleChart)(costs, chartW, 2, maxStep);
        canvas.putAnsi(burnRow + 1, col, chartRows[0] ?? '', chartW);
        canvas.putAnsi(burnRow + 2, col, chartRows[1] ?? '', chartW);
        canvas.putText(burnRow + 3, col, '10m', C_DIM);
        canvas.putText(burnRow + 3, col + chartW - 3, 'now', C_DIM);
    }
}
function renderRightInspector(canvas, selected, mutedSet, startRow, col, colW) {
    const maxRow = canvas.height - 3;
    if (!selected) {
        canvas.putText(startRow, col, 'ALL CLEAR', `${BOLD}${C_GREEN}`);
        canvas.putText(startRow + 2, col, truncateText('Watching quietly in the background.', colW), C_WHITE);
        canvas.putText(startRow + 3, col, truncateText('Start Claude Code, Codex, or Antigravity', colW), C_SUB);
        canvas.putText(startRow + 4, col, truncateText('and Foxback alerts you on any loop.', colW), C_SUB);
        renderActionRow(canvas, startRow + 8, col, colW, 'Try demo meltdown', 'd', true);
        renderActionRow(canvas, startRow + 9, col, colW, 'Settings', 's');
        renderActionRow(canvas, startRow + 10, col, colW, 'Pause watching', 'p');
        renderActionRow(canvas, startRow + 11, col, colW, 'Hide to background', 'q');
        return;
    }
    const topFlag = getTopFlag(selected);
    if (!topFlag) {
        canvas.putText(startRow, col, 'ALL CLEAR', `${BOLD}${C_GREEN}`);
        canvas.putText(startRow, col + 11, truncateText(`·  ${(0, helpers_1.getSessionDisplayName)(selected)}`, colW - 11), C_SUB);
        canvas.putText(startRow + 2, col, truncateText('Running smoothly — no loops or waste.', colW), C_WHITE);
        canvas.putText(startRow + 3, col, truncateText('Foxback will pop up the moment this', colW), C_SUB);
        canvas.putText(startRow + 4, col, truncateText('agent gets stuck, spikes, or deletes code.', colW), C_SUB);
        const spendLine = `Total $${selected.totalCostUsd.toFixed(2)}  ·  Memory ${selected.peakContextPercent}%`;
        canvas.putText(startRow + 6, col, truncateText(spendLine, colW), C_SUB);
        renderActionRow(canvas, startRow + 9, col, colW, 'Try demo meltdown', 'd');
        renderActionRow(canvas, startRow + 10, col, colW, 'Settings', 's');
        renderActionRow(canvas, startRow + 11, col, colW, 'Pause watching', 'p');
        renderActionRow(canvas, startRow + 12, col, colW, 'Hide to background', 'q');
        return;
    }
    const plain = (0, chat_view_1.explainFlagPlainly)(topFlag);
    const isRed = topFlag.severity === 'red';
    const wasteStr = selected.wastedCostUsd > 0
        ? ` · $${selected.wastedCostUsd.toFixed(2)} wasted`
        : '';
    canvas.putText(startRow, col, isRed ? 'ALERT' : 'WARN', `${BOLD}${isRed ? C_RED : C_YELLOW}`);
    canvas.putText(startRow, col + 7, truncateText(`${plain.headline}${wasteStr}`, colW - 7), C_SUB);
    let r = startRow + 2;
    for (const line of wrapPlain(plain.explanation, colW, 2)) {
        if (r >= maxRow)
            break;
        canvas.putText(r++, col, line, C_WHITE);
    }
    r += 1;
    if (r + 2 < maxRow) {
        canvas.putText(r++, col, 'PROOF', `${BOLD}${C_DIM}`);
        const proofText = topFlag.proofSnippet ||
            selected.steps[topFlag.stepIndex]?.stderr ||
            selected.steps[topFlag.stepIndex]?.command ||
            topFlag.detail;
        const proofLines = proofText.split(/\r?\n/).filter(Boolean).slice(0, 2);
        for (const pl of proofLines) {
            if (r >= maxRow)
                break;
            canvas.putText(r++, col, truncateText(pl, colW), C_RED);
        }
    }
    r += 1;
    if (r + 2 < maxRow) {
        canvas.putText(r++, col, 'RESCUE', `${BOLD}${C_DIM}`);
        const rescue = (0, prompt_builder_1.buildRescuePrompt)(selected, topFlag.stepIndex, { mode: 'nudge' });
        for (const rl of wrapPlain(rescue, colW - 2, 2)) {
            if (r >= maxRow)
                break;
            canvas.putText(r++, col, `> ${rl}`, C_CYAN);
        }
    }
    const actionsStart = Math.min(maxRow - 4, r + 1);
    if (actionsStart > r - 1 && actionsStart < maxRow) {
        const isMuted = mutedSet.has(selected.id);
        const undo = (0, prompt_builder_1.buildGitUndoCommand)(selected, topFlag.stepIndex);
        renderActionRow(canvas, actionsStart, col, colW, 'Copy Rescue Prompt', 'r', true);
        renderActionRow(canvas, actionsStart + 1, col, colW, 'Fresh Handoff', 'h');
        renderActionRow(canvas, actionsStart + 2, col, colW, undo ? `Copy Git Undo (${undo.files.length} file${undo.files.length === 1 ? '' : 's'})` : 'Settings', undo ? 'u' : 's');
        renderActionRow(canvas, actionsStart + 3, col, colW, isMuted ? 'Unmute session' : 'Mute session', 'm');
    }
}
function renderNarrowLayout(canvas, sessions, selectedIdx, selected, mutedSet) {
    const w = canvas.width;
    const col = 2;
    const colW = w - 4;
    let curRow = 2;
    // Compact centered Foxback Braille hero on top if terminal has vertical room
    if (canvas.height >= 28) {
        const mCol = Math.max(0, Math.floor((w - mascot_1.FOXBACK_MASCOT_COMPACT.width) / 2));
        canvas.stampMascot(mascot_1.FOXBACK_MASCOT_COMPACT, curRow, mCol, C_FOX_HERO_FUR, C_FOX_HERO_GLOW);
        curRow += mascot_1.FOXBACK_MASCOT_COMPACT.height + 1;
    }
    else {
        curRow += 1;
    }
    canvas.putText(curRow, col, 'AGENTS', `${BOLD}${C_DIM}`);
    curRow += 1;
    if (sessions.length === 0) {
        canvas.setCell(curRow, col, '▎', C_LINE);
        canvas.putText(curRow, col + 2, 'No live agents · press d for demo', C_SUB, colW - 2);
        curRow += 2;
    }
    else {
        const visible = sessions.slice(0, 2);
        for (let i = 0; i < visible.length; i++) {
            const s = visible[i];
            const isSel = i === selectedIdx;
            const costStr = `$${s.totalCostUsd.toFixed(2)}`;
            canvas.setCell(curRow, col, isSel ? '█' : '▎', isSel ? C_ORANGE : C_LINE);
            const label = `${(0, helpers_1.getSessionDisplayName)(s)} (${s.agentLabel})`;
            canvas.putText(curRow, col + 2, truncateText(label, colW - costStr.length - 4), isSel ? `${BOLD}${C_WHITE}` : C_SUB);
            canvas.putText(curRow, col + colW - costStr.length, costStr, isSel ? `${BOLD}${C_ORANGE}` : C_DIM);
            curRow += 1;
        }
        curRow += 1;
    }
    renderRightInspector(canvas, selected, mutedSet, curRow, col, colW);
}
/**
 * Pure deterministic Watermark Zen TUI renderer.
 * Zero closed boxes — real Foxback Braille mascot centered in the background
 * with calm floating borderless columns on wide terminals and stacked Zen layout
 * on narrow terminals.
 */
function renderCockpit(snapshot, ui, cols, rows) {
    const width = Math.max(40, Math.min(cols, 140));
    const height = Math.max(20, Math.min(rows, 44));
    const sessions = getDisplaySessions(snapshot, ui.showDemo);
    const safeIdx = Math.max(0, Math.min(ui.selectedIndex, Math.max(0, sessions.length - 1)));
    const selected = sessions[safeIdx];
    const liveCount = snapshot.sessions.filter((s) => !s.isSample && s.isLive).length;
    const mutedSet = new Set(snapshot.mutedSessionIds ?? []);
    const hasAlert = Boolean(selected && getTopFlag(selected));
    const canvas = new TerminalCanvas(width, height);
    // Layer 1: Centered real Foxback Braille watermark in the background (wide terminals)
    if (!ui.settingsOpen && !ui.inspectorOpen && width >= 90) {
        const mascot = height >= 26 ? mascot_1.FOXBACK_MASCOT_WIDE : mascot_1.FOXBACK_MASCOT_COMPACT;
        const mRow = Math.max(2, Math.floor((height - mascot.height) / 2));
        const mCol = Math.max(0, Math.floor((width - mascot.width) / 2));
        canvas.stampMascot(mascot, mRow, mCol, C_FOX_BG_FUR, C_FOX_BG_GLOW);
    }
    // Layer 2: Whisper-clean top header + hairline
    renderTopHeader(canvas, snapshot, sessions, liveCount);
    if (ui.settingsOpen) {
        renderSettingsOverlay(canvas, snapshot, ui);
    }
    else if (ui.inspectorOpen) {
        renderStepInspectorOverlay(canvas, selected, ui);
    }
    else if (width >= 90) {
        const leftW = Math.min(30, Math.max(24, Math.floor(width * 0.27)));
        const rightW = Math.min(42, Math.max(34, Math.floor(width * 0.37)));
        const rightCol = width - rightW - 2;
        const contentRow = 3;
        renderLeftRail(canvas, sessions, safeIdx, selected, mutedSet, contentRow, 2, leftW);
        renderRightInspector(canvas, selected, mutedSet, contentRow, rightCol, rightW);
    }
    else {
        renderNarrowLayout(canvas, sessions, safeIdx, selected, mutedSet);
    }
    renderBottomFooter(canvas, ui, hasAlert);
    return canvas.toAnsiString();
}
