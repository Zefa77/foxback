"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PERSIMMON_HAZE_STOPS = void 0;
exports.samplePersimmonHazePixel = samplePersimmonHazePixel;
exports.renderSplashScreen = renderSplashScreen;
const mascot_hd_1 = require("./mascot-hd");
const wordmark_1 = require("./wordmark");
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const ITALIC = '\x1b[3m';
const fg = ([r, g, b]) => `\x1b[38;2;${r};${g};${b}m`;
const bg = ([r, g, b]) => `\x1b[48;2;${r};${g};${b}m`;
// Exact Persimmon Haze color stops
exports.PERSIMMON_HAZE_STOPS = [
    { pos: 0.0, rgb: [196, 204, 211] }, // 0%   #C4CCD3 cool misty blue-gray
    { pos: 0.25, rgb: [211, 190, 184] }, // 25%  #D3BEB8 warm blush
    { pos: 0.5, rgb: [224, 166, 143] }, // 50%  #E0A68F soft peach
    { pos: 0.75, rgb: [226, 128, 88] }, // 75%  #E28058 bright persimmon orange
    { pos: 1.0, rgb: [212, 85, 48] } // 100% #D45530 deep burnt persimmon
];
// Standard 8x8 ordered Bayer dither matrix (0..63)
const BAYER_8X8 = [
    [0, 32, 8, 40, 2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21]
];
// Standard Unicode 2x4 Braille dot bitmasks (row 0..3, col 0..1)
const BRAILLE_BITS = [
    [0x01, 0x08],
    [0x02, 0x10],
    [0x04, 0x20],
    [0x40, 0x80]
];
// Standard Unicode 2x2 Quadrant Block elements (bit0=TL, bit1=TR, bit2=BL, bit3=BR)
const QUAD_CHARS = [
    ' ', '▘', '▝', '▀',
    '▖', '▌', '▞', '▛',
    '▗', '▚', '▐', '▜',
    '▄', '▙', '▟', '█'
];
const INK_DARK = [18, 17, 20]; // #121114 crisp solid obsidian ink
function clampByte(n) {
    return Math.max(0, Math.min(255, Math.round(n)));
}
function lerpRgb(a, b, t) {
    const c = Math.max(0, Math.min(1, t));
    return [
        clampByte(a[0] + (b[0] - a[0]) * c),
        clampByte(a[1] + (b[1] - a[1]) * c),
        clampByte(a[2] + (b[2] - a[2]) * c)
    ];
}
function getStopPair(t) {
    const clamped = Math.max(0, Math.min(1, t));
    let idx = 0;
    for (let i = 0; i < exports.PERSIMMON_HAZE_STOPS.length - 1; i++) {
        if (clamped >= exports.PERSIMMON_HAZE_STOPS[i].pos)
            idx = i;
    }
    const s = exports.PERSIMMON_HAZE_STOPS[idx];
    const e = exports.PERSIMMON_HAZE_STOPS[Math.min(idx + 1, exports.PERSIMMON_HAZE_STOPS.length - 1)];
    const span = Math.max(0.0001, e.pos - s.pos);
    return { start: s.rgb, end: e.rgb, localT: (clamped - s.pos) / span };
}
function samplePersimmonSmooth(t) {
    const { start, end, localT } = getStopPair(t);
    return lerpRgb(start, end, localT);
}
/**
 * Samples the authentic 8x8 Bayer-dithered Persimmon Haze gradient at
 * subpixel coordinate (x, y) within a canvas of `totalPixelHeight`.
 */
function samplePersimmonHazePixel(x, y, totalPixelHeight) {
    const t = totalPixelHeight <= 1 ? 0 : Math.max(0, Math.min(1, y / (totalPixelHeight - 1)));
    const { start, end, localT } = getStopPair(t);
    const threshold = (BAYER_8X8[y & 7][x & 7] + 0.5) / 64;
    return localT > threshold ? end : start;
}
function rgbDist2(a, b) {
    const dr = a[0] - b[0];
    const dg = a[1] - b[1];
    const db = a[2] - b[2];
    return dr * dr * 2 + dg * dg * 4 + db * db * 3;
}
/**
 * Finds the exact optimal 2-color Unicode quadrant block character (2x2 subpixels)
 * minimizing weighted RGB distance across TL, TR, BL, BR.
 */
function solveQuadrantCell(c00, c10, c01, c11) {
    if (c00[0] === c10[0] && c00[1] === c10[1] && c00[2] === c10[2] &&
        c00[0] === c01[0] && c00[1] === c01[1] && c00[2] === c01[2] &&
        c00[0] === c11[0] && c00[1] === c11[1] && c00[2] === c11[2]) {
        return { ch: ' ', fgColor: c00, bgColor: c00 };
    }
    const cols = [c00, c10, c01, c11];
    let bestErr = Number.POSITIVE_INFINITY;
    let bestMask = 15;
    let bestFg = c00;
    let bestBg = c00;
    for (let mask = 1; mask < 8; mask++) {
        let fgR = 0;
        let fgG = 0;
        let fgB = 0;
        let fgN = 0;
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        let bgN = 0;
        for (let bit = 0; bit < 4; bit++) {
            const c = cols[bit];
            if ((mask >> bit) & 1) {
                fgR += c[0];
                fgG += c[1];
                fgB += c[2];
                fgN++;
            }
            else {
                bgR += c[0];
                bgG += c[1];
                bgB += c[2];
                bgN++;
            }
        }
        const fgCand = [Math.round(fgR / fgN), Math.round(fgG / fgN), Math.round(fgB / fgN)];
        const bgCand = [Math.round(bgR / bgN), Math.round(bgG / bgN), Math.round(bgB / bgN)];
        let err = 0;
        for (let bit = 0; bit < 4; bit++) {
            const target = ((mask >> bit) & 1) ? fgCand : bgCand;
            err += rgbDist2(cols[bit], target);
        }
        if (err < bestErr) {
            bestErr = err;
            bestMask = mask;
            bestFg = fgCand;
            bestBg = bgCand;
        }
    }
    return { ch: QUAD_CHARS[bestMask], fgColor: bestFg, bgColor: bestBg };
}
class SplashCanvas {
    width;
    height;
    grid;
    constructor(width, height) {
        this.width = Math.max(20, width);
        this.height = Math.max(12, height);
        const totalBrailleH = this.height * 4;
        this.grid = Array.from({ length: this.height }, (_, r) => Array.from({ length: this.width }, (_, c) => this.makeBrailleBgCell(c, r, totalBrailleH)));
    }
    /**
     * Renders a fine 2x4 Unicode Braille 8x8 Bayer-dithered Persimmon Haze cell
     * (small crisp square micro-dots with a seamless 50% transition across stops).
     */
    makeBrailleBgCell(col, row, totalBrailleH) {
        const tMid = totalBrailleH <= 1 ? 0 : (row * 4 + 1.5) / (totalBrailleH - 1);
        const { start, end, localT } = getStopPair(tMid);
        let bitsOn = 0;
        let invBitsOn = 0;
        let countEnd = 0;
        for (let dy = 0; dy < 4; dy++) {
            const by = row * 4 + dy;
            const tRow = totalBrailleH <= 1 ? 0 : Math.max(0, Math.min(1, by / (totalBrailleH - 1)));
            const { start: rStart, end: rEnd, localT: rLocalT } = getStopPair(tRow);
            // Compare against this cell's band end color
            const sameBand = rEnd[0] === end[0] && rEnd[1] === end[1] && rEnd[2] === end[2];
            for (let dx = 0; dx < 2; dx++) {
                const bx = col * 2 + dx;
                const threshold = (BAYER_8X8[by & 7][bx & 7] + 0.5) / 64;
                const pixelIsEnd = sameBand ? rLocalT > threshold : (rStart[0] === end[0] && rStart[1] === end[1]);
                const bit = BRAILLE_BITS[dy][dx];
                if (pixelIsEnd) {
                    bitsOn |= bit;
                    countEnd++;
                }
                else {
                    invBitsOn |= bit;
                }
            }
        }
        if (countEnd === 0) {
            return { ch: ' ', fgColor: start, bgColor: start };
        }
        if (countEnd === 8) {
            return { ch: ' ', fgColor: end, bgColor: end };
        }
        // Smoothly transition background across the 50% crossover so there is zero horizontal seam
        if (localT <= 0.5) {
            const mix = Math.max(0, (localT - 0.36) / 0.14) * 0.5;
            return {
                ch: String.fromCharCode(0x2800 + bitsOn),
                fgColor: end,
                bgColor: lerpRgb(start, end, mix)
            };
        }
        else {
            const mix = Math.max(0, (0.64 - localT) / 0.14) * 0.5;
            return {
                ch: String.fromCharCode(0x2800 + invBitsOn),
                fgColor: start,
                bgColor: lerpRgb(end, start, mix)
            };
        }
    }
    getSmoothBgAtSubpixel(row, dy) {
        const totalQuadH = this.height * 2;
        const t = totalQuadH <= 1 ? 0 : (row * 2 + dy) / (totalQuadH - 1);
        return samplePersimmonSmooth(t);
    }
    /**
     * Stamps the razor-sharp 2x2 quadrant-block Foxback mascot onto the canvas.
     * Empty cells remain untouched so the fine Braille Bayer dither shows cleanly around it.
     */
    stampQuadSprite(sprite, startRow, startCol) {
        const { cols: sCols, rows: sRows, quadWidth: qw, data } = sprite;
        for (let fr = 0; fr < sRows; fr++) {
            const gr = startRow + fr;
            if (gr < 0 || gr >= this.height)
                continue;
            for (let fc = 0; fc < sCols; fc++) {
                const gc = startCol + fc;
                if (gc < 0 || gc >= this.width)
                    continue;
                let anyOpaque = false;
                const sub = [];
                for (let dy = 0; dy < 2; dy++) {
                    const sy = fr * 2 + dy;
                    const rowOff = sy * qw * 4;
                    for (let dx = 0; dx < 2; dx++) {
                        const sx = fc * 2 + dx;
                        const idx = rowOff + sx * 4;
                        if (data[idx + 3] >= 128) {
                            anyOpaque = true;
                            sub.push([data[idx], data[idx + 1], data[idx + 2]]);
                        }
                        else {
                            sub.push(this.getSmoothBgAtSubpixel(gr, dy));
                        }
                    }
                }
                if (anyOpaque) {
                    const solved = solveQuadrantCell(sub[0], sub[1], sub[2], sub[3]);
                    this.grid[gr][gc] = solved;
                }
            }
        }
    }
    /**
     * Stamps the crisp, compact solid-ink "Foxback" wordmark with zero blur
     * and zero color shimmer running through the letters.
     */
    stampQuadWordmark(wordmark, startRow, startCol) {
        const { cols: wCols, rows: wRows, quadWidth: qw, mask } = wordmark;
        for (let wr = 0; wr < wRows; wr++) {
            const gr = startRow + wr;
            if (gr < 0 || gr >= this.height)
                continue;
            for (let wc = 0; wc < wCols; wc++) {
                const gc = startCol + wc;
                if (gc < 0 || gc >= this.width)
                    continue;
                let anyInk = false;
                const sub = [];
                for (let dy = 0; dy < 2; dy++) {
                    const wy = wr * 2 + dy;
                    const rowOff = wy * qw;
                    for (let dx = 0; dx < 2; dx++) {
                        const wx = wc * 2 + dx;
                        if (mask[rowOff + wx] > 0) {
                            anyInk = true;
                            sub.push(INK_DARK);
                        }
                        else {
                            sub.push(this.getSmoothBgAtSubpixel(gr, dy));
                        }
                    }
                }
                if (anyInk) {
                    const solved = solveQuadrantCell(sub[0], sub[1], sub[2], sub[3]);
                    this.grid[gr][gc] = solved;
                }
            }
        }
    }
    putText(row, col, text, fgColor, opts) {
        if (row < 0 || row >= this.height)
            return;
        const rowBg = samplePersimmonSmooth((row + 0.5) / this.height);
        for (let i = 0; i < text.length; i++) {
            const c = col + i;
            if (c < 0 || c >= this.width)
                continue;
            this.grid[row][c] = {
                ch: text[i],
                fgColor,
                bgColor: rowBg,
                bold: opts?.bold,
                italic: opts?.italic
            };
        }
    }
    toAnsi() {
        const lines = [];
        for (let r = 0; r < this.height; r++) {
            let line = '';
            let prevKey = '';
            for (let c = 0; c < this.width; c++) {
                const cell = this.grid[r][c];
                const key = `${cell.fgColor[0]},${cell.fgColor[1]},${cell.fgColor[2]}|${cell.bgColor[0]},${cell.bgColor[1]},${cell.bgColor[2]}|${cell.bold ? 1 : 0}|${cell.italic ? 1 : 0}`;
                if (key !== prevKey) {
                    line += RESET;
                    if (cell.bold)
                        line += BOLD;
                    if (cell.italic)
                        line += ITALIC;
                    line += fg(cell.fgColor) + bg(cell.bgColor);
                    prevKey = key;
                }
                line += cell.ch;
            }
            lines.push(line + RESET);
        }
        return lines.join('\n');
    }
}
function renderSplashScreen(snapshot, width, height, _tick = 0) {
    const cols = Math.max(36, width);
    const rows = Math.max(14, height);
    const canvas = new SplashCanvas(cols, rows);
    // Reserve bottom row for quiet status bar
    const usableRows = Math.max(10, rows - 1);
    const maxContentCols = Math.max(20, cols - 6);
    // Keep "Foxback" crisp, clear, and compact (never oversized)
    const gap1 = 1;
    const gap2 = 1;
    const promptRows = 1;
    const targetWordRows = rows >= 42 ? 6 : rows >= 29 ? 5 : rows >= 21 ? 4 : 3;
    const wordmark = (0, wordmark_1.selectFoxbackWordmark)(maxContentCols, targetWordRows);
    const wordRows = wordmark ? wordmark.rows : 1;
    // Keep the fox logo slightly smaller so the entire lockup sits centered with breathing room
    const desiredFoxCap = rows >= 42 ? 19 : rows >= 34 ? 16 : rows >= 28 ? 14 : rows >= 22 ? 11 : 9;
    const availableForFox = Math.max(0, usableRows - wordRows - gap1 - gap2 - promptRows - 4);
    const foxMaxRows = Math.min(desiredFoxCap, availableForFox);
    const sprite = (0, mascot_hd_1.selectFoxbackSprite)(maxContentCols, foxMaxRows);
    const foxRows = sprite ? sprite.rows : 0;
    const totalRows = (foxRows > 0 ? foxRows + gap1 : 0) + wordRows + gap2 + promptRows;
    let curRow = Math.max(1, Math.floor((usableRows - totalRows) / 2));
    // 1. Official Foxback mascot centered in the middle (razor-sharp 2x2 quadrant blocks)
    if (sprite) {
        const foxCol = Math.max(0, Math.floor((cols - sprite.cols) / 2));
        canvas.stampQuadSprite(sprite, curRow, foxCol);
        curRow += sprite.rows + gap1;
    }
    // 2. Crisp, compact solid-ink "Foxback" wordmark centered directly beneath the fox
    if (wordmark) {
        const wordCol = Math.max(0, Math.floor((cols - wordmark.cols) / 2));
        canvas.stampQuadWordmark(wordmark, curRow, wordCol);
        curRow += wordmark.rows + gap2;
    }
    else {
        const fallbackTitle = 'Foxback';
        const titleCol = Math.max(0, Math.floor((cols - fallbackTitle.length) / 2));
        canvas.putText(curRow, titleCol, fallbackTitle, INK_DARK, { bold: true });
        curRow += 1 + gap2;
    }
    // 3. Clear "Click any key to continue" prompt directly under Foxback (no button)
    const continuePrompt = ' Click any key to continue ';
    const promptRow = Math.min(rows - 2, curRow);
    const promptCol = Math.max(0, Math.floor((cols - continuePrompt.length) / 2));
    canvas.putText(promptRow, promptCol, continuePrompt, INK_DARK, { bold: true });
    // 4. Quiet bottom status line directly on the deep burnt-persimmon band (zero buttons)
    const footerRow = rows - 1;
    const liveCount = snapshot.sessions.filter((s) => s.isLive).length;
    const watchLabel = snapshot.paused ? '● Paused' : '● Watching';
    const livePart = liveCount > 0 ? ` · ${liveCount} live` : '';
    const leftFooter = cols >= 62
        ? ` ${watchLabel}${livePart} · Claude Code · Codex · Antigravity`
        : ` ${watchLabel}${livePart}`;
    const rightFooter = 'v1.0 ';
    canvas.putText(footerRow, 1, leftFooter, INK_DARK);
    canvas.putText(footerRow, Math.max(1, cols - rightFooter.length - 1), rightFooter, INK_DARK);
    return canvas.toAnsi();
}
