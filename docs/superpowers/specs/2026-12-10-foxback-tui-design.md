# Foxback — Terminal-Native TUI & Background Watchdog Design

**Date:** 2026-12-10  
**Status:** Draft (pending builder check & user approval)

---

## 1. Intent & Why

Foxback is a **terminal-first smoke detector for AI coding agents** (Claude Code, Codex CLI, and Antigravity).

Previously, Foxback paired a background terminal watcher with a local browser web dashboard (`http://127.0.0.1:4310`). In practice, when a developer's AI agent gets stuck in a retry loop, spikes in token waste, fills up memory, skips tests, or deletes a big chunk of code, opening a browser tab adds friction nobody wants. Most breakout open-source AI developer tools on GitHub (`ccusage`, `Claude-Code-Usage-Monitor`, `btop`, `lazygit`, `lazyagent`, `tokscale`) live entirely in the terminal.

Foxback should be a **single terminal tool**:
1. Run it in the background (`foxback start`) or open the live terminal dashboard (`foxback`).
2. Whenever an agent melts down, a **native OS pop-up** hits your screen immediately — even if the terminal is closed or minimized.
3. Inside the terminal, a sleek, real monospace **Telemetry Cockpit** (`btop` / `bottom` inspired) shows live token burn, active agents, what went wrong, proof, and a 1-key **Rescue Prompt** copy — with zero browser tabs and zero local web server UI bloat.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Better diagnosis & clear "why" (our core edge over token counters):** Other terminal tools only show token counts or basic alerts. Foxback's edge is spotting *real* agent meltdowns and showing the **exact evidence chain** — e.g., which 3 turns failed with the *identical* error signature, which oversized read caused a cost spike, or which test assertions were deleted — paired with a specific, ready-to-paste **Rescue Prompt**.
- **Stays running across terminal closes, crashes, AND computer restarts:** `foxback` opens the live interactive TUI (attaching to or starting the background daemon); `foxback start` runs quietly in the background; **`foxback autostart on | off`** (also toggleable in Settings) registers Foxback to launch automatically on OS login — **only from a global install, never from the `npx` cache** (if run via `npx`, Foxback prints exact `npm install -g foxback` instructions instead of registering a broken temp path). On all OSes (including Windows), the daemon automatically restarts if it crashes, while **`foxback stop` always keeps it stopped** until explicitly started again.
- **Zero "crying wolf" (high-precision alerting):** OS pop-ups fire **only** on verified, high-confidence meltdowns — never on normal iterative coding, multi-file refactors, lockfile churn, or different errors being fixed one by one. **Dollar cap is OFF by default** (users can turn it on and set their own dollar limit in Settings). Softer signals stay quietly inside the TUI as yellow warnings, and users can press `m` to mute/dismiss a rule for the current session.
- **5-second visual wow in a real terminal:** Authentic, high-craft monospace TUI inspired by `btop`, `bottom`, and `lazyagent` — Braille dot token-burn graph, block memory gauge, half-block agent activity strips, Foxback masked-fox ANSI logo, and smooth plain-English labels.
- **Remove the local web / desktop UI & unused dependencies:** Delete the local React/Vite web dashboard (`desktop/src/ui/`, `desktop/vite.config.ts`, `desktop/index.html`, `desktop/dist/`, canvas PNG exporter) and any Electron references/dependencies (confirming none remain in `package.json` or docs) so the package is lean, fast to install, and 100% terminal-native.
- **Keep the public landing page (follow-up):** The marketing landing page at the repo root (`index.html`, `styles.css`, `app.js`, `assets/`) stays untouched in this build; updating it with a real screenshot/demo of the new terminal cockpit is a separate follow-up once the TUI is running. *(Our call — keeps this build focused on shipping the working terminal app first.)*

### Non-Goals
- No browser-based local dashboard (`foxback open` is removed).
- No browser-side PNG Meltdown Card canvas exporter in v1 (terminal-only experience; Markdown post-mortem or clipboard rescue remains pure text).
- No injecting hooks into or killing running agent processes — Foxback remains 100% passive log watching.
- No cloud accounts, telemetry, or paid infrastructure.

### Anti-Goals (What Would Make This a Failure)
- **Crying wolf:** Firing OS pop-ups on normal coding (fixing 3 different test errors in a row, editing a file 4 times over an hour, refactoring 100 lines while adding 110 lines, cleaning `dist/`, or a single `as any`). If it cries wolf, users disable it.
- **Silently dying on reboot or crash:** Leaving users thinking Foxback is watching when it quietly stopped after a restart.
- **Looking "AI-generated" or fake-web:** No emojis in the TUI chrome, no cramped cryptic abbreviations (`antigv`, `¹foxback`), no noisy walls of raw JSONL logs.
- **Breaking on Windows PowerShell / Windows Terminal:** Must render cleanly on Windows Terminal, macOS (iTerm2 / Ghostty / Terminal.app), and Linux terminals without requiring native C++ addons.

---

## 3. Constraints

- **\$0 to build, host, and run:** 100% local execution, zero network calls at runtime, zero paid services.
- **Reuse the existing core engine:** Keep and build on `desktop/src/core/` (parsers for Claude Code, Codex CLI, Antigravity; 5 meltdown detectors; secret scrubber; rescue prompt generator; Vitest test suite) and `desktop/cli/` (detached background daemon, `chokidar` log watcher, local SSE state stream, native OS notifications).
- **Strict monospace character grid:** Every visual element uses real terminal characters (`╭─╮│╰─╯`, Braille `⣀⣤⣶⣿`, blocks `█▓▒░■□▄▀`, ANSI truecolor / 256-color fallback).
- **Privacy by default:** Automatic secret scrubbing (`sk-...`, `ghp_...`, AWS keys, Bearer tokens, `.env` secrets) before rendering proofs or copying rescue prompts.

---

## 4. Approaches Considered

### Approach 1: Pure CLI + OS Pop-ups (No TUI, No Web UI)
- `foxback start` runs in the background; `foxback status` prints a 5-line text report; `foxback rescue` copies the fix prompt; `foxback watch` streams plain text lines.
- **Trade-offs:** Smallest possible code footprint, but loses the live visual burn-rate telemetry and 5-second visual "wow" factor for X / Hacker News / GitHub README demos.

### Approach 2: Interactive Terminal Dashboard (TUI) + OS Pop-ups (No Web UI) — **Selected**
- `foxback` opens a full-screen, keyboard-driven monospace Telemetry Cockpit (`btop`/`bottom`-inspired) attached to the background daemon; `foxback start` runs headless in the background; OS pop-ups fire regardless of whether the TUI is open. Local React web app is removed.
- **Trade-offs:** Requires careful cross-platform terminal rendering and resize handling, but delivers both zero-friction background pop-ups AND an unmistakable, pro-grade terminal UI that stands out on GitHub and X.

### Approach 3: Keep Local Web App as an Optional Bonus
- Same CLI + pop-ups, keeping `desktop/src/ui/` behind `foxback open`.
- **Trade-offs:** Preserves existing React code and PNG export, but bloats the CLI package and maintenance surface with a web UI the user does not want to open.

---

## 5. User-Facing Design (What You See, Feel & Press)

### Visual Layout — Top-Left Logo + 3 Distinct Areas

1. **Top Header (Borderless):**
   - **Top-left:** Miniature ANSI half-block rendering of the **Foxback masked-fox logo** (orange pointed ears, black visor with cream `«` rewind mark, glowing eyes, matching `assets/logo-transparent.png`) alongside the bold orange **`FOXBACK`** wordmark and plain status line (`● Watching · Pop-ups ON · 2 live agents` — or `● Paused` when paused).
   - No cramped clock or polling-rate clutter.

2. **Area 1 (Top Full-Width Box): `Token Burn`**
   - **Scope *(our call)*:** Tracks the **currently selected agent** (recomputing smoothly when you switch agents with `↑`/`↓`) so the Braille spike, `Wasted`, `Memory`, and `Alerts` always match the selected agent in Areas 2 and 3.
   - Left side: Real **Braille dot time-series graph** (`⣀⣤⣶⣿`) showing recent token/cost burn rate over time, smoothly shifting color from calm green → fox-orange → red when a spike or loop occurs, with clean dollar Y-axis labels and time window axis (`10m` → `now`).
   - Right side: 4 plain-English, right-aligned metrics for the selected agent:
     - `Total spend` (e.g. `$1.42`)
     - `Wasted` (e.g. `$1.12 (79%)` in red when waste > 0, `$0.00` in green when clean)
     - `Memory` (block gauge `■■■■■■■■□□ 78%`)
     - `Alerts` (e.g. `1 loop` in red, or `None` in green)

3. **Area 2 (Bottom-Left Box): `Active Agents`**
   - Shows **actively live sessions** (updated in the last 5 minutes) **plus any recently flagged meltdown sessions pinned for 30 minutes** (or until dismissed with `c`), so an alert never vanishes just because a stuck agent stopped printing before you looked back. *(Our call.)*
   - Includes a `d` shortcut when no agents are running to preview a built-in demo meltdown.
   - Each row displays:
     - Workspace/repo name + spend (active selection uses a crisp full-row fox-orange inverse highlight)
     - Full agent name (`Claude Code`, `Antigravity`, `Codex CLI` — no cryptic abbreviations) + a 6-cell half-block activity strip (`▄█▄█▄█` in red when looping, `▁▃▂▄▂▁` in green when healthy)
     - Plain status + memory % (`Looping · 78% mem` or `Healthy · 31% mem`)

4. **Area 3 (Bottom-Right Box): `Problem & Fix` (or `Status` when All Clear)**
   - **When a meltdown is caught** (red border tint + `STUCK IN A LOOP` / `TOKEN SPIKE` / `MEMORY FULL` / `RISKY SHORTCUT` / `MASS DELETION` badge in top border):
     - **Why Foxback flagged this (Evidence Chain):** Plain-English diagnosis showing *why* it's a real problem, not a guess (e.g. *Steps 12, 14, 16: `npm test` failed 3× with the exact same `401 Invalid signature` error · ~$1.12 wasted*).
     - `Proof ───` section showing only the triggering failure/diff snippet (secret-scrubbed).
     - `Rescue Prompt (press r to copy) ───` showing a 2-line preview of the ready-to-paste course-correction prompt grounded in that proof.
   - **When healthy** (calm green border tint + `ALL CLEAR` badge):
     - *Running smoothly — no loops or waste. Foxback will pop up on your screen the moment any agent gets stuck or spikes.*
   - **When no live agents are detected:**
     - Calm empty state showing which agent folders are being watched and a hint to press `d` to preview a built-in demo meltdown.

5. **Bottom Keybar (Single Line, Borderless):**
   - When an alert is selected: `r Copy Rescue   h Fresh Handoff   m Mute Alert   s Settings   p Pause   q Hide (keep watching)`
   - When healthy: `↑↓ Switch agent   s Settings   p Pause   q Hide (keep watching)`
   - **What `r` vs `h` do:**
     - **`r` Copy Rescue (Nudge Current Chat):** Copies a short, secret-scrubbed course-correction prompt telling your *current* agent chat what went wrong, which pitfalls to avoid, and to keep tests intact.
     - **`h` Fresh Handoff (New 0%-Context Chat):** Copies a clean, secret-scrubbed Markdown recap (Original Goal, Files Touched So Far, and Pitfalls to Avoid) designed to paste into a **brand-new agent session** when the current chat's memory is bloated or stuck in a rut.
   - Brief inline toast confirmation in the footer when an action succeeds (e.g. `Copied Rescue Prompt to clipboard` or `Copied Fresh Handoff to clipboard`).

### High-Precision Anti-False-Positive Rules (Never Cry Wolf)
To make sure OS pop-ups only fire when something is *genuinely* wrong, all 5 detectors are tightened:
1. **Retry Loops:** Require **identical normalized error signatures** (same failing command AND matching error output/signature) across 3+ consecutive failures — fixing 3 *different* errors in a row is normal progress and does **not** alert. File thrash requires rapid repeated edits (4+ within a short rolling window *with* unresolved failures or oscillating reverts), not normal edits spread over a long session.
2. **Cost & Budget Spikes:** **Dollar cap is OFF by default** (`dollarCapEnabled: false`); users can turn it ON in Settings and set their preferred cap (suggested default `$2.00` once enabled). Single-step cost spike requires a real baseline (≥ 5 prior steps), ≥ 4× median step cost, AND ≥ `$0.50` on that step (prevents false alarms on the first real turn after cheap file reads).
3. **Risky Shortcuts:** Inspect **newly added lines only** (diff against `before` so pre-existing code never triggers). Reserve red OS pop-ups for genuinely dangerous actions (`test.skip`/`it.skip`, deleted `expect()` assertions in test files, `--no-verify`, `git push --force`, `git reset --hard`, dangerous `rm -rf` outside safe build caches like `dist`/`build`/`.next`). Downgrade minor type escapes (`as any`) to a quiet yellow TUI warning (no pop-up).
4. **Context Thrash:** Only flag re-read thrash when the agent re-reads the **same file with overlapping/identical range** 3+ times without edits (ignoring normal sequential pagination through a large file). Soft re-reads stay yellow; red pop-up fires when context memory exceeds threshold (`85%`) or verified thrash wastes real tokens.
5. **Mass Deletion:** Check **net lines deleted** (`linesRemoved - linesAdded >= 100`) and ignore generated/lock files (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `dist/`, `build/`), so normal refactors never cry wolf. Editing 6+ files in one turn becomes a quiet yellow warning (no pop-up).
6. **Per-Session Mute (`m`) & Cooldown:** Users can press `m` to mute a false alarm for that session, and red pop-ups remain strictly debounced (max 1 pop-up per incident).

### In-Terminal Settings Overlay (`s`)
- Pressing `s` opens a centered `╭─ Settings ─╮` overlay over the TUI without leaving the terminal:
  - Toggle **Auto-start on Login** (`ON` / `OFF` — shows global-install requirement if launched from `npx`)
  - Toggle **OS Pop-ups** (`ON` / `OFF`)
  - Toggle **Dollar Cap** (`OFF` by default / `ON`) + adjust dollar amount (`$2.00`) when enabled
  - Toggle individual agent watchers (`Claude Code`, `Codex CLI`, `Antigravity`)
  - Adjust thresholds with `←`/`→` or `+/-`: Retry Loop Count (`3`), Context Memory % (`85%`), Mass Deletion Lines (`100`)
  - Saved immediately to `~/.foxback/settings.json` via the daemon's existing settings API.
  - Press `Esc` or `s` to close.

### CLI Commands & Daemon Lifecycle
- `foxback` — Opens the live interactive TUI (starts the background daemon first if not already running).
- `foxback start` — Starts the quiet background daemon only (no TUI opened), clears any stopped state, and prints a compact confirmation (including whether auto-start on login is enabled).
- `foxback autostart on | off | status` — Installs, removes, or checks OS login auto-start. **Refuses to register if running from the `npx` cache** (e.g. `_npx`, `npm-cache`, temp paths) and prints clear instructions to install globally (`npm install -g foxback`) first.
- `foxback test-alert` — Sends a real test OS pop-up immediately (e.g., *"Foxback · Test Alert — Pop-ups are working!"*) and reports whether the OS notification command succeeded, so users can verify notifications aren't blocked by Focus Assist / Do Not Disturb.
- `foxback rescue` — Copies the latest active meltdown's scrubbed Rescue Prompt directly to the system clipboard (preferring live flagged sessions, falling back to recent flagged sessions within 30 minutes) and prints a 2-line confirmation.
- `foxback status` — Prints daemon status (including auto-start state), live agents, and any active flagged problems.
- `foxback stop` — Cleanly stops the background daemon **and guarantees it stays stopped** across all OSes until the user runs `foxback start` or `foxback` again (disarms crash auto-restart / `launchd` / `systemd` / Windows supervisor).
- `foxback restart` — Restarts the background daemon cleanly.

### Crash Recovery & Stop Guarantee (All OSes)
- **Windows:** Background daemon runs under a tiny detached supervisor loop (plus optional login auto-start via Registry Run key when enabled). If the daemon exits unexpectedly (non-zero / crash), the supervisor restarts it automatically with backoff. When `foxback stop` runs, it writes a clean-stop marker (`~/.foxback/stopped`) and sends `/api/shutdown` so the daemon exits `0` and the supervisor exits cleanly without restarting.
- **macOS:** `~/Library/LaunchAgents/com.foxback.daemon.plist` uses `KeepAlive: { SuccessfulExit: false }` so crashes restart automatically, while `foxback stop` exits `0` (and unloads/pauses the job if loaded) so it stays stopped until started again.
- **Linux:** `~/.config/systemd/user/foxback.service` uses `Restart=on-failure` so crashes restart automatically, while `foxback stop` stops the service cleanly so it stays stopped until started again.

### Background Persistence & OS Pop-ups
- Pressing `q` (or `Ctrl+C`) inside the TUI cleanly restores the normal terminal screen and exits the TUI **while leaving the background daemon running** so OS pop-ups continue to fire.
- The existing 5 meltdown detectors, two-tier alerting (red = OS pop-up + red panel; yellow = soft warning inside TUI without pop-up), and native OS notification sender (`desktop/cli/notify.ts`) remain the core alerting engine.

---

## 6. Repo & Codebase Impact

- **Keep & Extend:**
  - `desktop/src/core/` — parsers, 5 detectors, secret scrubber, rescue prompt generator, samples, Vitest tests.
  - `desktop/cli/` — `foxback.ts`, `server.ts` (keep JSON/SSE API endpoints `/api/health`, `/api/state`, `/api/events`, `/api/settings`, `/api/paused`, `/api/mute`, `/api/shutdown`; remove static HTML/JS web asset serving), `watcher.ts`, `store.ts`, `notify.ts`.
  - Add `desktop/cli/tui/` — interactive terminal renderer, Braille chart helper, Foxback ANSI mascot logo, Settings overlay, clipboard helper.
- **Remove:**
  - `desktop/src/ui/`, `desktop/index.html`, `desktop/vite.config.ts`, `desktop/dist/`, `desktop/src/core/export/meltdown-card.ts` (browser Canvas exporter), and unused React/Vite dependencies from `desktop/package.json` (plus any stale Electron references in `AGENTS.md` / docs).
- **Update Docs (and Landing Page as Follow-Up):**
  - Sync `docs/design.md`, `docs/v1-spec.md`, and `README.md` with the terminal-native design.
  - Updating root `index.html` / `assets/preview-desktop.svg` is deferred to a separate follow-up once the real TUI is built so we can capture an authentic screenshot/recording. *(Our call.)*

---

## 7. Left to the Builder

The builder has full discretion over:
- **TUI rendering implementation:** Zero-dependency TypeScript ANSI alternate-screen renderer (recommended for tiny `npx` footprint and crisp Windows/macOS/Linux control) vs a lightweight Node TUI library — as long as it has zero native C++ build steps and matches the strict character-grid design.
- **Exact ANSI pixel-art cells** for the top-left Foxback masked-fox mascot (using half-block `▀`/`▄`/`█` truecolor cells with graceful fallback on basic terminals).
- **Braille burn-rate bucketing math** (rolling time buckets over recent session step timestamps/costs, scaling cleanly to terminal width and height).
- **Cross-platform clipboard implementation** (`clip.exe` / PowerShell `Set-Clipboard` on Windows, `pbcopy` on macOS, `xclip`/`xsel`/`wl-copy` on Linux, with graceful fallback message if unavailable).
- **Responsive narrow-terminal degradation** (e.g. stacking Active Agents above Problem & Fix cleanly if terminal width < 90 columns).
