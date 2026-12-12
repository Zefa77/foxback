"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.copyToClipboard = copyToClipboard;
const node_child_process_1 = require("node:child_process");
/**
 * Copies text to the system clipboard with zero native dependencies.
 */
function copyToClipboard(text) {
    try {
        if (process.platform === 'win32') {
            // PowerShell Set-Clipboard preserves full UTF-8 (em-dashes, non-Latin text); clip.exe is fallback
            const ps = (0, node_child_process_1.spawnSync)('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::InputEncoding = [System.Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())'], { input: text, encoding: 'utf8', windowsHide: true, timeout: 4000 });
            if (ps.status === 0)
                return { ok: true };
            const res = (0, node_child_process_1.spawnSync)('clip.exe', [], {
                input: text,
                encoding: 'utf8',
                windowsHide: true,
                timeout: 2000
            });
            if (res.status === 0)
                return { ok: true };
            return { ok: false, error: ps.stderr?.trim() || 'Windows clipboard command failed' };
        }
        if (process.platform === 'darwin') {
            const res = (0, node_child_process_1.spawnSync)('pbcopy', [], { input: text, encoding: 'utf8', timeout: 2000 });
            if (res.status === 0)
                return { ok: true };
            return { ok: false, error: res.stderr?.trim() || 'pbcopy failed' };
        }
        // Linux: ignore stdout/stderr and enforce timeout so xclip never hangs holding FDs open
        const linuxCmds = [
            ['wl-copy', []],
            ['xclip', ['-selection', 'clipboard']],
            ['xsel', ['--clipboard', '--input']]
        ];
        for (const [cmd, args] of linuxCmds) {
            const res = (0, node_child_process_1.spawnSync)(cmd, args, {
                input: text,
                encoding: 'utf8',
                stdio: ['pipe', 'ignore', 'ignore'],
                timeout: 2000
            });
            if (res.status === 0)
                return { ok: true };
        }
        return { ok: false, error: 'No clipboard tool found (install wl-copy, xclip, or xsel)' };
    }
    catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
}
