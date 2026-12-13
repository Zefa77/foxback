"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PERSIMMON_HAZE_STOPS = void 0;
exports.samplePersimmonHazePixel = samplePersimmonHazePixel;
exports.renderSplashScreen = renderSplashScreen;
const mascot_1 = require("./mascot");
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const ITALIC = '\x1b[3m';
const fg = ([r, g, b]) => `\x1b[38;2;${r};${g};${b}m`;
const bg = ([r, g, b]) => `\x1b[48;2;${r};${g};${b}m`;
// Exact Persimmon Haze color stops from the design spec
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
const INK_DARK = [24, 24, 27]; // #18181B
const VISOR_DARK = [18, 20, 26]; // #12141A
const EYE_CREAM = [255, 243, 224]; // #FFF3E0
const PILL_BG = [10, 11, 15]; // #0A0B0F
const PILL_TEXT = [250, 250, 250]; // #FAFAFA
const PILL_DIM_EDGE = [44, 45, 52]; // #2C2D34
const PILL_GLOW_WHITE = [255, 247, 237]; // #FFF7ED
const PILL_GLOW_AMBER = [251, 146, 60]; // #FB923C
const PILL_GLOW_ORANGE = [234, 88, 12]; // #EA580C
// Clean 6-pixel-row editorial lowercase "Foxback" wordmark (rendered into 3 terminal rows via ▀/▄/█)
const FOXBACK_PIXELS_6ROW = [
    '██████                  ██                     ██    ',
    '██                      ██                     ██    ',
    '█████    ████   ██  ██  █████    ████    ████  ██  ██',
    '██      ██  ██   ████   ██  ██  ██  ██  ██     █████ ',
    '██      ██  ██   ████   ██  ██  ██  ██  ██     ██  ██',
    '██       ████   ██  ██  █████    █████   ████  ██  ██'
];
function lerp(a, b, t) {
    return Math.round(a + (b - a) * t);
}
function lerpRgb(a, b, t) {
    const clamped = Math.max(0, Math.min(1, t));
    return [lerp(a[0], b[0], clamped), lerp(a[1], b[1], clamped), lerp(a[2], b[2], clamped)];
}
/**
 * Samples the 8x8 Bayer-dithered Persimmon Haze gradient at pixel (x, y)
 * within a canvas of `totalPixelHeight` vertical half-block pixels.
 */
function samplePersimmonHazePixel(x, y, totalPixelHeight) {
    const t = totalPixelHeight <= 1 ? 0 : Math.max(0, Math.min(1, y / (totalPixelHeight - 1)));
    let idx = 0;
    for (let i = 0; i < exports.PERSIMMON_HAZE_STOPS.length - 1; i++) {
        if (t >= exports.PERSIMMON_HAZE_STOPS[i].pos)
            idx = i;
    }
    const start = exports.PERSIMMON_HAZE_STOPS[idx];
    const end = exports.PERSIMMON_HAZE_STOPS[Math.min(idx + 1, exports.PERSIMMON_HAZE_STOPS.length - 1)];
    const span = Math.max(0.0001, end.pos - start.pos);
    const localT = (t - start.pos) / span;
    const threshold = (BAYER_8X8[y & 7][x & 7] + 0.5) / 64;
    return localT > threshold ? end.rgb : start.rgb;
}
/**
 * Samples the Foxback website's `.hero-title` animated orange shimmer
 * sweeping horizontally across the title letters.
 */
function sampleHeroTitleShimmer(u, tick) {
    // u in [0, 1] across the wordmark; wave travels gently left-to-right
    const phase = (tick * 0.035) % 1;
    const distRaw = Math.abs(((u - phase + 1.5) % 1) - 0.5); // 0 at peak, 0.5 far away
    // Peak width ~ 0.24 of the wordmark
    if (distRaw < 0.06) {
        return lerpRgb([255, 237, 213], [251, 146, 60], distRaw / 0.06); // bright warm peach-orange core
    }
    if (distRaw < 0.16) {
        return lerpRgb([251, 146, 60], [234, 88, 12], (distRaw - 0.06) / 0.1); // vivid fox orange
    }
    if (distRaw < 0.26) {
        return lerpRgb([234, 88, 12], INK_DARK, (distRaw - 0.16) / 0.1); // blend into deep charcoal ink
    }
    return INK_DARK;
}
class SplashCanvas {
    width;
    height;
    grid;
    constructor(width, height) {
        this.width = Math.max(20, width);
        this.height = Math.max(12, height);
        const totalPxH = this.height * 2;
        this.grid = Array.from({ length: this.height }, (_, r) => Array.from({ length: this.width }, (_, c) => ({
            ch: '▀',
            fgColor: samplePersimmonHazePixel(c, r * 2, totalPxH),
            bgColor: samplePersimmonHazePixel(c, r * 2 + 1, totalPxH)
        })));
    }
    getBgAt(row, col) {
        const r = Math.max(0, Math.min(this.height - 1, row));
        const c = Math.max(0, Math.min(this.width - 1, col));
        return samplePersimmonHazePixel(c, r * 2, this.height * 2);
    }
    setCell(row, col, ch, fgColor, bgColor, opts) {
        if (row < 0 || row >= this.height || col < 0 || col >= this.width)
            return;
        this.grid[row][col] = {
            ch,
            fgColor,
            bgColor,
            bold: opts?.bold,
            italic: opts?.italic
        };
    }
    putTextOnDither(row, col, text, fgColor, opts) {
        if (row < 0 || row >= this.height)
            return;
        for (let i = 0; i < text.length; i++) {
            const c = col + i;
            if (c < 0 || c >= this.width)
                continue;
            this.setCell(row, c, text[i], fgColor, this.getBgAt(row, c), opts);
        }
    }
    /**
     * Stamps the pixel-accurate Braille Foxback mascot directly onto the Bayer dither
     * with zero background box.
     */
    stampMascotOnDither(mascot, startRow, startCol) {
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
                const ch = rowData.chars[c] ?? ' ';
                if (tag === 'g') {
                    // Glowing cream eyes & '<<' rewind chevrons inside the dark visor
                    this.setCell(gr, gc, ch, EYE_CREAM, VISOR_DARK, { bold: true });
                }
                else {
                    // Crisp dark charcoal dot-matrix fur sitting directly on the Persimmon Haze dither
                    this.setCell(gr, gc, ch, INK_DARK, this.getBgAt(gr, gc));
                }
            }
        }
    }
    /**
     * Stamps the half-block pixel "Foxback" wordmark with the website's flowing
     * orange gradient shimmer sweeping through the letters.
     */
    stampFoxbackWordmark(startRow, tick) {
        const pxW = FOXBACK_PIXELS_6ROW[0].length;
        if (this.width >= pxW + 4) {
            const startCol = Math.floor((this.width - pxW) / 2);
            const totalPxH = this.height * 2;
            for (let pr = 0; pr < FOXBACK_PIXELS_6ROW.length; pr += 2) {
                const gr = startRow + pr / 2;
                if (gr < 0 || gr >= this.height)
                    continue;
                const topLine = FOXBACK_PIXELS_6ROW[pr];
                const botLine = FOXBACK_PIXELS_6ROW[pr + 1] ?? '';
                for (let c = 0; c < pxW; c++) {
                    const gc = startCol + c;
                    if (gc < 0 || gc >= this.width)
                        continue;
                    const topOn = topLine[c] === '█';
                    const botOn = botLine[c] === '█';
                    if (!topOn && !botOn)
                        continue;
                    const u = c / Math.max(1, pxW - 1);
                    const letterRgb = sampleHeroTitleShimmer(u, tick);
                    const bgTop = samplePersimmonHazePixel(gc, gr * 2, totalPxH);
                    const bgBot = samplePersimmonHazePixel(gc, gr * 2 + 1, totalPxH);
                    if (topOn && botOn) {
                        this.setCell(gr, gc, '█', letterRgb, letterRgb);
                    }
                    else if (topOn) {
                        this.setCell(gr, gc, '▀', letterRgb, bgBot);
                    }
                    else {
                        this.setCell(gr, gc, '▄', letterRgb, bgTop);
                    }
                }
            }
            return 3;
        }
        // Fallback for very narrow terminals: bold wide-tracked single-line "Foxback"
        const label = 'F o x b a c k';
        const startCol = Math.max(0, Math.floor((this.width - label.length) / 2));
        for (let i = 0; i < label.length; i++) {
            const u = i / Math.max(1, label.length - 1);
            const color = sampleHeroTitleShimmer(u, tick);
            this.setCell(startRow, startCol + i, label[i], color, this.getBgAt(startRow, startCol + i), { bold: true });
        }
        return 1;
    }
    /**
     * Draws the sleek black rounded pill button: `>_ Click any button to continue →`
     * with the luminous white-to-warm-amber glowing highlight wrapping around the right edge.
     */
    stampGlowingPill(centerRow, tick) {
        const fullLabel = ' >_  Click any button to continue  → ';
        const compactLabel = ' >_ Click any button → ';
        const label = this.width >= fullLabel.length + 6 ? fullLabel : compactLabel;
        const pillW = Math.min(this.width - 4, label.length + 2);
        const startCol = Math.max(1, Math.floor((this.width - pillW) / 2));
        const totalPxH = this.height * 2;
        // Gentle breathing shimmer on the right-edge glow
        const pulse = 0.72 + 0.28 * Math.sin(tick * 0.22);
        const glowEdgeColor = (normX, isBottom) => {
            // Right curve gets bright white-amber highlight; bottom-right gets warm orange underglow
            if (normX > 0.86) {
                return lerpRgb(PILL_GLOW_AMBER, PILL_GLOW_WHITE, pulse);
            }
            if (normX > 0.66) {
                const t = (normX - 0.66) / 0.2;
                return lerpRgb(isBottom ? PILL_GLOW_ORANGE : PILL_DIM_EDGE, PILL_GLOW_AMBER, t * pulse);
            }
            if (isBottom && normX > 0.35) {
                const t = (normX - 0.35) / 0.31;
                return lerpRgb(PILL_DIM_EDGE, PILL_GLOW_ORANGE, t * 0.65 * pulse);
            }
            return PILL_DIM_EDGE;
        };
        const topRow = centerRow - 1;
        const midRow = centerRow;
        const botRow = centerRow + 1;
        // Top rounded cap (thin rim over dither)
        for (let i = 1; i < pillW - 1; i++) {
            const c = startCol + i;
            const normX = i / Math.max(1, pillW - 1);
            const topBg = samplePersimmonHazePixel(c, topRow * 2, totalPxH);
            const rimRgb = normX > 0.78 ? glowEdgeColor(normX, false) : PILL_BG;
            this.setCell(topRow, c, '▄', rimRgb, topBg);
        }
        // Middle body row: deep black capsule + crisp white text + glowing right rim
        for (let i = 0; i < pillW; i++) {
            const c = startCol + i;
            if (i === 0) {
                const leftBg = this.getBgAt(midRow, c);
                this.setCell(midRow, c, '▐', PILL_BG, leftBg);
            }
            else if (i === pillW - 1) {
                const rightBg = this.getBgAt(midRow, c);
                const rightRim = lerpRgb(PILL_GLOW_AMBER, PILL_GLOW_WHITE, pulse);
                this.setCell(midRow, c, '▌', rightRim, rightBg, { bold: true });
            }
            else {
                const textIdx = i - 1;
                const ch = label[textIdx] ?? ' ';
                const isIcon = textIdx <= 3 || textIdx >= label.length - 3;
                const textRgb = isIcon ? PILL_GLOW_WHITE : PILL_TEXT;
                this.setCell(midRow, c, ch, textRgb, PILL_BG, { bold: true });
            }
        }
        // Bottom rounded cap with warm orange-to-white underglow on right half
        for (let i = 1; i < pillW - 1; i++) {
            const c = startCol + i;
            const normX = i / Math.max(1, pillW - 1);
            const botBg = samplePersimmonHazePixel(c, botRow * 2 + 1, totalPxH);
            const rimRgb = normX > 0.35 ? glowEdgeColor(normX, true) : PILL_BG;
            this.setCell(botRow, c, '▀', rimRgb, botBg);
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
function renderSplashScreen(snapshot, width, height, tick = 0) {
    const cols = Math.max(36, width);
    const rows = Math.max(14, height);
    const canvas = new SplashCanvas(cols, rows);
    // Pick mascot size that fits comfortably with the wordmark, subtitle, pill, and footer
    let mascot = null;
    if (rows >= 36 && cols >= mascot_1.FOXBACK_MASCOT_WIDE.width + 8) {
        mascot = mascot_1.FOXBACK_MASCOT_WIDE;
    }
    else if (rows >= 23 && cols >= mascot_1.FOXBACK_MASCOT_COMPACT.width + 8) {
        mascot = mascot_1.FOXBACK_MASCOT_COMPACT;
    }
    const wordmarkHeight = cols >= FOXBACK_PIXELS_6ROW[0].length + 4 ? 3 : 1;
    const mascotHeight = mascot ? mascot.height : 0;
    // Total centerpiece height: mascot + gap(1) + wordmark + subtitle(1) + gap(2) + pill(3)
    const contentHeight = (mascotHeight > 0 ? mascotHeight + 1 : 0) + wordmarkHeight + 1 + 2 + 3;
    const usableRows = rows - 2; // reserve bottom footer row
    let curRow = Math.max(1, Math.floor((usableRows - contentHeight) / 2));
    // 1. Centered Foxback mascot directly on the Persimmon Haze Bayer dither (no box)
    if (mascot) {
        const mCol = Math.max(0, Math.floor((cols - mascot.width) / 2));
        canvas.stampMascotOnDither(mascot, curRow, mCol);
        curRow += mascot.height + 1;
    }
    // 2. "Foxback" title with animated orange shimmer flowing through the letters
    const usedWordRows = canvas.stampFoxbackWordmark(curRow, tick);
    curRow += usedWordRows;
    // 3. Italic editorial subtitle matching the Foxback website
    const subtitle = 'Passive AI agent watchdog.';
    const subCol = Math.max(0, Math.floor((cols - subtitle.length) / 2));
    canvas.putTextOnDither(curRow, subCol, subtitle, INK_DARK, { italic: true });
    curRow += 3;
    // 4. Sleek glowing black pill: >_ Click any button to continue →
    const pillRow = Math.min(rows - 3, curRow);
    canvas.stampGlowingPill(pillRow, tick);
    // 5. Quiet bottom status footer directly on the deep-persimmon dither band
    const footerRow = rows - 1;
    const liveCount = snapshot.sessions.filter((s) => s.isLive).length;
    const watchLabel = snapshot.paused ? '● Paused' : '● Watching';
    const livePart = liveCount > 0 ? ` · ${liveCount} live` : '';
    const leftFooter = cols >= 62
        ? ` ${watchLabel}${livePart} · Claude Code · Codex · Antigravity`
        : ` ${watchLabel}${livePart}`;
    const rightFooter = 'v1.0 ';
    canvas.putTextOnDither(footerRow, 1, leftFooter, INK_DARK);
    canvas.putTextOnDither(footerRow, Math.max(1, cols - rightFooter.length - 1), rightFooter, INK_DARK);
    return canvas.toAnsi();
}
