"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderBrailleChart = renderBrailleChart;
exports.renderActivityStrip = renderActivityStrip;
exports.renderMemoryBar = renderMemoryBar;
const RESET = '\x1b[0m';
const C_GREEN = '\x1b[38;2;158;206;106m';
const C_ORANGE = '\x1b[38;2;249;115;22m';
const C_RED = '\x1b[38;2;247;118;142m';
const C_DIM = '\x1b[38;2;86;95;137m';
// Braille dot bit masks: left col (bits 0,1,2,6) and right col (bits 3,4,5,7), bottom->top
const LEFT_BITS = [0x40, 0x04, 0x02, 0x01];
const RIGHT_BITS = [0x80, 0x20, 0x10, 0x08];
/**
 * Renders a smooth Braille dot time-series area graph (`height` rows × `width` chars).
 * Shifts color from green -> fox-orange -> red as values climb toward the peak.
 */
function renderBrailleChart(values, width, height, scaleMax) {
    const safeWidth = Math.max(4, width);
    const safeHeight = Math.max(2, height);
    const sampleCount = safeWidth * 2;
    const maxVal = Math.max(0.01, scaleMax ?? 0, ...values);
    // Resample input values into `sampleCount` buckets
    const samples = [];
    if (values.length === 0) {
        for (let i = 0; i < sampleCount; i++)
            samples.push(0);
    }
    else {
        for (let i = 0; i < sampleCount; i++) {
            const idx = Math.min(values.length - 1, Math.floor((i / sampleCount) * values.length));
            samples.push(Math.max(0, values[idx]));
        }
    }
    const totalDotsY = safeHeight * 4;
    const rows = [];
    for (let row = 0; row < safeHeight; row++) {
        const rowBottomDot = (safeHeight - 1 - row) * 4;
        let line = '';
        for (let col = 0; col < safeWidth; col++) {
            const lVal = samples[col * 2] ?? 0;
            const rVal = samples[col * 2 + 1] ?? 0;
            const lRatio = lVal / maxVal;
            const rRatio = rVal / maxVal;
            const lDots = Math.round(lRatio * totalDotsY);
            const rDots = Math.round(rRatio * totalDotsY);
            let mask = 0;
            for (let d = 0; d < 4; d++) {
                const y = rowBottomDot + d + 1;
                if (lDots >= y || (row === safeHeight - 1 && d === 0))
                    mask |= LEFT_BITS[d];
                if (rDots >= y || (row === safeHeight - 1 && d === 0))
                    mask |= RIGHT_BITS[d];
            }
            const peakRatio = Math.max(lRatio, rRatio);
            const color = peakRatio >= 0.78 ? C_RED : peakRatio >= 0.42 ? C_ORANGE : C_GREEN;
            const ch = String.fromCharCode(0x2800 + mask);
            line += `${color}${ch}`;
        }
        rows.push(`${line}${RESET}`);
    }
    return rows;
}
const BLOCK_LEVELS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
/**
 * Renders a compact half-block/block activity strip (e.g. `▄█▄█▄█` in red or `▁▃▂▄▂▁` in green).
 */
function renderActivityStrip(values, width, isAlert = false) {
    const safeW = Math.max(2, width);
    const color = isAlert ? C_RED : C_GREEN;
    if (values.length === 0) {
        return `${C_DIM}${'▁'.repeat(safeW)}${RESET}`;
    }
    const maxVal = Math.max(0.01, ...values);
    let out = '';
    for (let i = 0; i < safeW; i++) {
        const idx = Math.min(values.length - 1, Math.floor((i / safeW) * values.length));
        const ratio = Math.max(0, Math.min(1, values[idx] / maxVal));
        const level = Math.min(BLOCK_LEVELS.length - 1, Math.floor(ratio * (BLOCK_LEVELS.length - 1)));
        out += BLOCK_LEVELS[level];
    }
    return `${color}${out}${RESET}`;
}
/**
 * Renders a segmented block memory gauge (`■■■■■■■■□□`).
 */
function renderMemoryBar(percent, width = 10) {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    const filled = Math.round((clamped / 100) * width);
    let out = '';
    for (let i = 0; i < width; i++) {
        if (i < filled) {
            const ratio = (i + 1) / width;
            const color = clamped >= 85 || ratio > 0.85
                ? C_RED
                : clamped >= 65 || ratio > 0.65
                    ? C_ORANGE
                    : C_GREEN;
            out += `${color}■`;
        }
        else {
            out += `${C_DIM}□`;
        }
    }
    return `${out}${RESET}`;
}
