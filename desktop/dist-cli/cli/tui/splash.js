"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PERSIMMON_HAZE_STOPS = void 0;
exports.samplePersimmonHazePixel = samplePersimmonHazePixel;
exports.renderSplashScreen = renderSplashScreen;
const mascot_hd_1 = require("./mascot-hd");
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
// Standard 8x8 Bayer matrix used for subtle fine print-grain micro-dithering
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
const PILL_BG = [11, 12, 16]; // #0B0C10
const PILL_TEXT = [250, 250, 250]; // #FAFAFA
const PILL_DIM_EDGE = [52, 54, 64]; // #343640
const PILL_GLOW_WHITE = [255, 248, 240]; // #FFF8F0
const PILL_GLOW_AMBER = [251, 146, 60]; // #FB923C
const PILL_GLOW_ORANGE = [234, 88, 12]; // #EA580C
function clampByte(n) {
    return Math.max(0, Math.min(255, Math.round(n)));
}
function lerp(a, b, t) {
    return a + (b - a) * t;
}
function lerpRgb(a, b, t) {
    const clamped = Math.max(0, Math.min(1, t));
    return [
        clampByte(lerp(a[0], b[0], clamped)),
        clampByte(lerp(a[1], b[1], clamped)),
        clampByte(lerp(a[2], b[2], clamped))
    ];
}
/**
 * Samples the smooth Persimmon Haze gradient with a subtle, fine 8x8 Bayer
 * micro-dither texture (no coarse blocky squares).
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
    // Smoothly interpolated base color
    const baseR = lerp(start.rgb[0], end.rgb[0], localT);
    const baseG = lerp(start.rgb[1], end.rgb[1], localT);
    const baseB = lerp(start.rgb[2], end.rgb[2], localT);
    // At exact top/bottom edges keep the pure Persimmon Haze stop color
    if (y === 0 || y >= totalPixelHeight - 1) {
        return [clampByte(baseR), clampByte(baseG), clampByte(baseB)];
    }
    // Subtle fine 8x8 Bayer micro-grain (+/- 4.5 RGB) so texture is delicate and never chunky
    const bayerCentered = (BAYER_8X8[y & 7][x & 7] + 0.5) / 64 - 0.5;
    const grain = bayerCentered * 9;
    return [clampByte(baseR + grain), clampByte(baseG + grain), clampByte(baseB + grain)];
}
/**
 * Samples the Foxback website's `.hero-title` animated orange shimmer
 * sweeping horizontally across the title letters.
 */
function sampleHeroTitleShimmer(u, tick) {
    const phase = (tick * 0.032) % 1;
    const distRaw = Math.abs(((u - phase + 1.5) % 1) - 0.5);
    if (distRaw < 0.07) {
        return lerpRgb([255, 237, 213], [251, 146, 60], distRaw / 0.07);
    }
    if (distRaw < 0.17) {
        return lerpRgb([251, 146, 60], [234, 88, 12], (distRaw - 0.07) / 0.1);
    }
    if (distRaw < 0.28) {
        return lerpRgb([234, 88, 12], INK_DARK, (distRaw - 0.17) / 0.11);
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
    putTextOnGradient(row, col, text, fgColor, opts) {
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
     * Stamps the solid, full-color half-block Foxback sprite directly onto the
     * Persimmon Haze gradient. Transparent pixels seamlessly reveal the gradient behind.
     */
    stampSpriteOnGradient(sprite, startRow, startCol) {
        const totalPxH = this.height * 2;
        for (let py = 0; py < sprite.height; py += 2) {
            const gr = startRow + Math.floor(py / 2);
            if (gr < 0 || gr >= this.height)
                continue;
            const topRowStr = sprite.rows[py] ?? '';
            const botRowStr = sprite.rows[py + 1] ?? '';
            for (let px = 0; px < sprite.width; px++) {
                const gc = startCol + px;
                if (gc < 0 || gc >= this.width)
                    continue;
                const topKey = topRowStr[px] ?? '.';
                const botKey = botRowStr[px] ?? '.';
                if (topKey === '.' && botKey === '.')
                    continue;
                const topRgb = mascot_hd_1.MASCOT_PALETTE[topKey] ?? samplePersimmonHazePixel(gc, gr * 2, totalPxH);
                const botRgb = mascot_hd_1.MASCOT_PALETTE[botKey] ?? samplePersimmonHazePixel(gc, gr * 2 + 1, totalPxH);
                this.setCell(gr, gc, '▀', topRgb, botRgb);
            }
        }
    }
    /**
     * Renders crisp native terminal text "F O X B A C K" (never blocky pixel text)
     * with the website's flowing orange gradient shimmer sweeping through the letters.
     */
    stampFoxbackTitle(row, tick) {
        const title = this.width >= 44 ? 'F O X B A C K' : 'Foxback';
        const startCol = Math.max(0, Math.floor((this.width - title.length) / 2));
        for (let i = 0; i < title.length; i++) {
            const c = startCol + i;
            const u = i / Math.max(1, title.length - 1);
            const color = sampleHeroTitleShimmer(u, tick);
            this.setCell(row, c, title[i], color, this.getBgAt(row, c), { bold: true });
        }
    }
    /**
     * Draws a clean, thin-border rounded black pill (`╭──╮` / `│ ... │` / `╰──╯`)
     * with a smooth glowing amber-to-white highlight around the right curve.
     */
    stampGlowingPill(centerRow, tick) {
        const fullLabel = '  >_  Click any button to continue  →  ';
        const compactLabel = ' >_ Click any button → ';
        const label = this.width >= fullLabel.length + 6 ? fullLabel : compactLabel;
        const innerW = Math.min(this.width - 6, label.length);
        const pillW = innerW + 2;
        const startCol = Math.max(1, Math.floor((this.width - pillW) / 2));
        const pulse = 0.72 + 0.28 * Math.sin(tick * 0.22);
        const borderColorAt = (normX, isBottom) => {
            if (normX >= 0.92) {
                return lerpRgb(PILL_GLOW_AMBER, PILL_GLOW_WHITE, pulse);
            }
            if (normX >= 0.72) {
                const t = (normX - 0.72) / 0.2;
                return lerpRgb(isBottom ? PILL_GLOW_ORANGE : PILL_DIM_EDGE, PILL_GLOW_AMBER, t * pulse);
            }
            if (isBottom && normX >= 0.4) {
                const t = (normX - 0.4) / 0.32;
                return lerpRgb(PILL_DIM_EDGE, PILL_GLOW_ORANGE, t * 0.65 * pulse);
            }
            return PILL_DIM_EDGE;
        };
        const topRow = centerRow - 1;
        const midRow = centerRow;
        const botRow = centerRow + 1;
        // Top rounded hairline border floating cleanly over the smooth gradient
        for (let i = 0; i < pillW; i++) {
            const c = startCol + i;
            const normX = i / Math.max(1, pillW - 1);
            const ch = i === 0 ? '╭' : i === pillW - 1 ? '╮' : '─';
            this.setCell(topRow, c, ch, borderColorAt(normX, false), this.getBgAt(topRow, c));
        }
        // Middle row: solid deep obsidian capsule with crisp white text + glowing right curve
        for (let i = 0; i < pillW; i++) {
            const c = startCol + i;
            if (i === 0) {
                this.setCell(midRow, c, '│', PILL_DIM_EDGE, PILL_BG);
            }
            else if (i === pillW - 1) {
                const rightRim = lerpRgb(PILL_GLOW_AMBER, PILL_GLOW_WHITE, pulse);
                this.setCell(midRow, c, '│', rightRim, PILL_BG, { bold: true });
            }
            else {
                const textIdx = i - 1;
                const ch = label[textIdx] ?? ' ';
                this.setCell(midRow, c, ch, PILL_TEXT, PILL_BG, { bold: true });
            }
        }
        // Bottom rounded hairline border with warm orange-to-white underglow on right curve
        for (let i = 0; i < pillW; i++) {
            const c = startCol + i;
            const normX = i / Math.max(1, pillW - 1);
            const ch = i === 0 ? '╰' : i === pillW - 1 ? '╯' : '─';
            this.setCell(botRow, c, ch, borderColorAt(normX, true), this.getBgAt(botRow, c));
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
    // Pick solid half-block Foxback sprite size that fits comfortably
    let sprite = null;
    if (rows >= 29 && cols >= mascot_hd_1.FOXBACK_SPRITE_WIDE.width + 8) {
        sprite = mascot_hd_1.FOXBACK_SPRITE_WIDE;
    }
    else if (rows >= 21 && cols >= mascot_hd_1.FOXBACK_SPRITE_COMPACT.width + 8) {
        sprite = mascot_hd_1.FOXBACK_SPRITE_COMPACT;
    }
    const spriteRows = sprite ? Math.ceil(sprite.height / 2) : 0;
    // Centerpiece height: sprite + gap(1) + title(1) + subtitle(1) + gap(1) + pill(3)
    const contentHeight = (spriteRows > 0 ? spriteRows + 1 : 0) + 1 + 1 + 1 + 3;
    const usableRows = rows - 2;
    let curRow = Math.max(1, Math.floor((usableRows - contentHeight) / 2));
    // 1. Solid full-color Foxback mascot directly on the smooth Persimmon Haze gradient
    if (sprite) {
        const mCol = Math.max(0, Math.floor((cols - sprite.width) / 2));
        canvas.stampSpriteOnGradient(sprite, curRow, mCol);
        curRow += spriteRows + 1;
    }
    // 2. Crisp native font "F O X B A C K" title with animated orange shimmer
    canvas.stampFoxbackTitle(curRow, tick);
    curRow += 1;
    // 3. Clean italic subtitle directly on the gradient
    const subtitle = 'Passive AI agent watchdog.';
    const subCol = Math.max(0, Math.floor((cols - subtitle.length) / 2));
    canvas.putTextOnGradient(curRow, subCol, subtitle, INK_DARK, { italic: true });
    curRow += 3;
    // 4. Thin-border rounded glowing black pill: >_ Click any button to continue →
    const pillRow = Math.min(rows - 3, curRow);
    canvas.stampGlowingPill(pillRow, tick);
    // 5. Quiet bottom status footer directly on the deep-persimmon band
    const footerRow = rows - 1;
    const liveCount = snapshot.sessions.filter((s) => s.isLive).length;
    const watchLabel = snapshot.paused ? '● Paused' : '● Watching';
    const livePart = liveCount > 0 ? ` · ${liveCount} live` : '';
    const leftFooter = cols >= 62
        ? ` ${watchLabel}${livePart} · Claude Code · Codex · Antigravity`
        : ` ${watchLabel}${livePart}`;
    const rightFooter = 'v1.0 ';
    canvas.putTextOnGradient(footerRow, 1, leftFooter, INK_DARK);
    canvas.putTextOnGradient(footerRow, Math.max(1, cols - rightFooter.length - 1), rightFooter, INK_DARK);
    return canvas.toAnsi();
}
