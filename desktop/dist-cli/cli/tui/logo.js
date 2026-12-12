"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderFoxbackHeader = renderFoxbackHeader;
exports.stripAnsi = stripAnsi;
exports.clipAnsi = clipAnsi;
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const FG_ORANGE = '\x1b[38;2;249;115;22m';
const FG_CREAM = '\x1b[38;2;255;237;213m';
const FG_GREEN = '\x1b[38;2;158;206;106m';
const FG_YELLOW = '\x1b[38;2;224;175;104m';
const FG_GRAY = '\x1b[38;2;124;132;153m';
const FG_DIM = '\x1b[38;2;86;95;137m';
const BG_MASK = '\x1b[48;2;18;20;26m';
const BG_ORANGE = '\x1b[48;2;249;115;22m';
const FG_DARK = '\x1b[38;2;18;20;26m';
/**
 * Renders the 3-line top header:
 * Left: Miniature Foxback masked-fox ANSI logo (pointed orange ears, dark visor
 *       with cream `«` rewind chevron + eyes) + bold orange FOXBACK wordmark.
 * Right: Clean status line (`● Watching · Pop-ups ON · N live agents`).
 */
function renderFoxbackHeader(opts) {
    // 3-line half-block masked fox emblem (6 visible columns wide)
    const foxLine1 = `${FG_ORANGE}▀▄${FG_DARK}${BG_ORANGE}  ${RESET}${FG_ORANGE}▄▀${RESET}`;
    const foxLine2 = `${BG_MASK}${FG_CREAM}«${FG_CREAM}◉ ${FG_CREAM}◉ ${RESET}`;
    const foxLine3 = `${FG_ORANGE} ▀▄▄▀ ${RESET}`;
    const word1 = `${BOLD}${FG_ORANGE}FOXBACK${RESET} ${FG_DIM}v1.0${RESET}`;
    const statusDot = opts.watching
        ? `${FG_GREEN}● Watching${RESET}`
        : `${FG_YELLOW}● Paused${RESET}`;
    const popups = opts.popupsOn
        ? `${FG_GRAY}Pop-ups ON${RESET}`
        : `${FG_YELLOW}Pop-ups OFF${RESET}`;
    const agents = `${FG_GRAY}${opts.liveCount} live ${opts.liveCount === 1 ? 'agent' : 'agents'}${RESET}`;
    const auto = opts.autostartOn ? `${FG_DIM}· Auto-start ON${RESET}` : '';
    const line1 = ` ${foxLine1}  ${word1}`;
    const line2 = ` ${foxLine2}  ${statusDot} ${FG_DIM}·${RESET} ${popups} ${FG_DIM}·${RESET} ${agents}${auto ? ' ' + auto : ''}`;
    const line3 = ` ${foxLine3}  ${FG_DIM}Passive AI watchdog — Claude Code, Codex CLI, Antigravity${RESET}`;
    return [line1, line2, line3].map((l) => clipAnsi(l, opts.width));
}
function stripAnsi(s) {
    return s.replace(/\x1b\[[0-9;]*m/g, '');
}
function clipAnsi(s, maxCols) {
    if (maxCols <= 0)
        return '';
    let vis = 0;
    let i = 0;
    let out = '';
    while (i < s.length && vis < maxCols) {
        if (s[i] === '\x1b' && s[i + 1] === '[') {
            const end = s.indexOf('m', i);
            if (end !== -1) {
                out += s.slice(i, end + 1);
                i = end + 1;
                continue;
            }
        }
        out += s[i];
        vis++;
        i++;
    }
    return out + RESET;
}
