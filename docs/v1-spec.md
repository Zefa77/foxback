# Foxback — v1 Specification

> High-level vision and architecture live in [docs/design.md](design.md). Full TUI design lives in [docs/superpowers/specs/2026-12-10-foxback-tui-design.md](superpowers/specs/2026-12-10-foxback-tui-design.md).

---

## 1. Agents & Log Sources
Foxback passively discovers and live-tails local `.jsonl` files with zero plugins or hooks:
1. **Claude Code:** `~/.claude/projects/**/*.jsonl`
2. **Codex CLI:** `~/.codex/sessions/**/*.jsonl`
3. **Antigravity:** `~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl`
4. **Built-in Demo (`d`):** Toggleable demo meltdown inside the TUI when no live agents are running.

---

## 2. CLI Commands & Daemon Lifecycle
- **`foxback`:** Opens the live interactive Telemetry Cockpit TUI (starting the background daemon first if needed). Pressing `q` hides the TUI while keeping the background watcher running.
- **`foxback start`:** Starts the quiet background watcher without opening the TUI.
- **`foxback rescue`:** Copies the latest active (or 30-minute pinned) meltdown's scrubbed Rescue Prompt straight to the clipboard.
- **`foxback autostart [on | off | status]`:** Installs/removes OS login auto-start (Windows Registry Run + crash-restart supervisor, macOS `LaunchAgent` with `SuccessfulExit: false`, Linux `systemd --user` with `Restart=on-failure`). Refuses `npx` cache paths and prints `npm install -g foxback` instructions.
- **`foxback test-alert`:** Sends a test OS pop-up notification immediately so users can verify pop-ups work.
- **`foxback status`:** Shows daemon status, auto-start state, live agents, and active red alerts.
- **`foxback stop` / `restart`:** Cleanly stops (and keeps stopped on all OSes until started again) or restarts the daemon.

---

## 3. High-Precision Meltdown Detectors (Never Cry Wolf)
1. **Retry Loops:** 3+ consecutive failures of the same command with an **identical normalized error signature** (fixing different errors one by one does not alert); rapid file thrash only during failing runs.
2. **Cost & Budget Spikes:** **Dollar cap is OFF by default** (`dollarCapEnabled: false`, toggleable in Settings). Single-step cost spikes require a real baseline (≥ 5 prior steps, `≥ $0.50`, `≥ 4×` median).
3. **Risky Shortcuts:** Checks newly added lines only. Red pop-ups for `test.skip`/`it.skip`, deleted `expect()` assertions, `@ts-nocheck`, `--no-verify`, `git push --force`, `git reset --hard`, and dangerous `rm -rf` (ignoring safe caches like `dist`/`build`/`.next`). `as any` and `@ts-ignore` stay quiet yellow warnings.
4. **Context Thrash:** Red pop-up when context > `85%` or when re-reading the **same file & line range** 3+ times without edits (ignoring normal sequential pagination).
5. **Mass Deletion:** Checks **net deleted lines** (`removed - added >= 100`) ignoring lockfiles and build dirs; 6+ file edits in one turn stay a quiet yellow warning.

---

## 4. Telemetry Cockpit TUI Layout
- **Top-left:** Miniature ANSI Foxback masked-fox logo + `FOXBACK` wordmark + status line (`● Watching · Pop-ups ON · N live agents`).
- **Area 1 (Top): `Token Burn`** — Scoped to the selected agent; Braille dot time-series graph (`⣀⣤⣶⣿`), `Total spend`, `Wasted`, block `Memory` gauge, and `Alerts`.
- **Area 2 (Bottom-Left): `Active Agents`** — Live agents + red-flagged sessions pinned for 30 minutes, with full agent names and half-block activity strips.
- **Area 3 (Bottom-Right): `Problem & Fix`** — Plain-English diagnosis + evidence step chain, scrubbed `Proof`, and 2-line `Rescue Prompt` preview (or calm green `ALL CLEAR` when healthy).
- **Hotkeys:** `↑↓` switch agent, `r` Copy Rescue (nudge current chat), `h` Fresh Handoff (0%-context recap for a new chat), `m` Mute session (persisted), `c` Clear pinned alert (persisted), `d` Demo, `s` Settings overlay, `p` Pause, `q` Hide (keep watching in background).
