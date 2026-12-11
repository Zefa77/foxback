# Foxback Landing Page Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Update the Foxback marketing landing page (`index.html`, `app.js`, and preview asset) to showcase the real terminal-native smoke detector & Telemetry Cockpit, replacing the old desktop preview SVG and removing all stale browser/forking/BYOK/Open JSON copy.

**Architecture:** Keep the existing static HTML/CSS layout, dark/light theme, and animated orange hero wave untouched. Generate `assets/preview-terminal.svg` directly from the real deterministic `renderCockpit()` TUI renderer in `desktop/dist-cli/cli/tui/render.js` (demo mode) wrapped in clean terminal window chrome, then update `index.html` and `app.js` copy, install tabs, stack cards, and links.

**Tech Stack:** Static HTML5, CSS3, vanilla JS, SVG, Node.js (to invoke the compiled TUI renderer for SVG generation).

**Spec:** [2026-12-11-foxback-landing-refresh-design.md](../specs/2026-12-11-foxback-landing-refresh-design.md)

## Global Constraints

- Keep the exact existing page layout, typography, dark/light theme, animated orange hero wave, and section rhythm (`styles.css` unchanged unless a minor aspect-ratio tweak is needed).
- Static HTML/CSS/JS/SVG at repo root (`$0` to host, zero runtime dependencies or build step).
- Plain, non-jargony copy focused on what the user sees, feels, and runs.
- Zero leftover references to browser/localhost UI, video-style scrubbing, BYOK forking, OpenAI/Anthropic/OpenRouter keys, `npx foxback`, or Open JSON.

## Review Focus

- **SVG XML escaping & font fallback:** Braille characters, `<`, `>`, `&`, and quotes from ANSI output must be XML-escaped so `assets/preview-terminal.svg` parses cleanly in all browsers without broken markup.
- **Cache-busting query strings:** `index.html` must reference `assets/preview-terminal.svg` (both hero preview and full-size lightbox) and bump `app.js?v=8` so browsers don't serve cached old tabs.
- **Install tab switching & copy button:** Both `install` tabs in `index.html` (`data-install="global"` and `data-install="commands"`) must match the keys in `INSTALL_MODES` in `app.js`, and clicking `Copy` must copy the active command.
- **Dark & light theme compatibility:** Terminal preview SVG must look crisp on both dark and light page themes (self-contained dark terminal window chrome with subtle border).
- **Zero stale strings:** Case-insensitive grep across `index.html` and `app.js` for `BYOK`, `OpenRouter`, `Open JSON`, `localhost`, `rewind`, `fork`, `npx foxback`, `preview-desktop` must return 0 hits.

---

### Task 1: Generate Authentic Terminal Preview SVG

**Files:**
- Create: `assets/preview-terminal.svg`
- Delete: `assets/preview-desktop.svg` (optional cleanup once replaced — keep or remove cleanly; removing ensures no stale asset lingers)

**Interfaces:**
- Consumes: `renderCockpit(snapshot, ui, cols, rows)` from `desktop/dist-cli/cli/tui/render.js`
- Produces: `assets/preview-terminal.svg` (`viewBox="0 0 1200 680"`, valid SVG with terminal title bar `foxback — Terminal` and true-color ANSI cells rendered as `<text>`/`<tspan>` rows in `"JetBrains Mono", ui-monospace, monospace`)

- [ ] **Step 1: Ensure `desktop/dist-cli` is built**

Run in `desktop/`:
```powershell
npm run build
```
Expected: Exit code 0, `desktop/dist-cli/cli/tui/render.js` exists.

- [ ] **Step 2: Generate `assets/preview-terminal.svg` from `renderCockpit()`**

Run a one-off Node script (stored in scratch or inline) that:
1. Imports `renderCockpit` from `desktop/dist-cli/cli/tui/render.js`.
2. Calls `renderCockpit({ sessions: [], alerts: [], paused: false, mutedSessionIds: [], settings: { notificationsEnabled: true, dollarCapUsd: null } }, { selectedIndex: 0, settingsOpen: false, settingsCursor: 0, showDemo: true, autostartEnabled: true, toast: null }, 118, 32)`.
3. Parses true-color ANSI SGR sequences (`\x1b[38;2;r;g;bm`, `\x1b[48;2;r;g;bm`, `\x1b[1m`, `\x1b[0m`) line-by-line into contiguous styled runs, XML-escaping `&`, `<`, `>`, `"`.
4. Wraps the rendered rows in a `1200×680` dark terminal window (`#0d1017` background, subtle `#232838` border, top macOS-style traffic lights + centered `foxback — Telemetry Cockpit` title bar) using `JetBrains Mono, ui-monospace, monospace` with `xml:space="preserve"` so columns align strictly.
5. Writes the output to `assets/preview-terminal.svg`.

- [ ] **Step 3: Verify `assets/preview-terminal.svg` is valid XML and contains real TUI content**

Run a quick Node check that parses `assets/preview-terminal.svg` (checks well-formedness, presence of `FOXBACK`, `AGENTS`, Braille characters, and `Rescue Prompt`), and delete `assets/preview-desktop.svg`.
Expected: Valid SVG, >10KB, contains real demo cockpit content.

---

### Task 2: Update `index.html` and `app.js` Copy, Install Tabs, Stack Strip & Links

**Files:**
- Modify: `index.html`
- Modify: `app.js`

**Interfaces:**
- Consumes: `assets/preview-terminal.svg` from Task 1
- Produces: Updated `index.html` (with `data-install="global"` and `data-install="commands"`, updated hero, pillars, comparison table, stack cards, nav/footer, and lightbox) and updated `app.js` (`INSTALL_MODES.global` and `INSTALL_MODES.commands`, with `app.js?v=8` cache-busting).

- [ ] **Step 1: Update `index.html`**

Update every section while preserving all existing CSS classes and layout structure:
- `<title>` & `<meta name="description">`: `Foxback — The terminal smoke detector for AI coding agents` / `Catch looping, runaway AI coding agents in the background with native OS pop-ups and a monospace Telemetry Cockpit. Free, local-first, and open source.`
- **Header nav:** `Preview` (`#preview`), `What is Foxback` (`#what-is`), `Install` (`#get-started`), `Works with` (`#works-with`), `Docs ↗` (`README.md`).
- **Hero:**
  - Headline: `The AI agent` / `smoke detector.` (keeping the `AI / SI` swap token and `<em class="serif-accent">smoke detector.</em>` or `that watches your back.`).
  - Hero CTA icon + label: `Get Started` / `What is Foxback?`.
  - Preview image & Lightbox image: `assets/preview-terminal.svg?v=1` with updated `alt` and caption `Example · Catching a Claude Code retry loop in the terminal`.
- **What is Foxback? (`#what-is`):**
  - Header link: `Read the README ↗` (`README.md`).
  - Lead: `Agents don't warn you when they spiral—they loop, burn tokens, and skip tests. Foxback watches in the background and alerts you the second one goes off the rails.`
  - 3 Pillars:
    - `01` **Watches in the background** — Stays running quietly after you close your terminal and survives crashes or reboots. Fires a native OS pop-up the moment an agent melts down.
    - `02` **Catches real meltdowns with proof** — Spots verified Retry Loops, Token Spikes, Risky Shortcuts, Context Thrash, and Mass Deletions—with the exact evidence chain so it never cries wolf.
    - `03` **1-key Rescue, 100% local** — Press `r` to copy a secret-scrubbed Rescue Prompt or `h` for a clean Fresh Handoff. Zero servers, zero browser tabs, and `$0` to run.
  - Comparison table: **Scrolling raw terminal logs** vs **Foxback** across 5 rows (`Where it runs`, `Finding what broke`, `Token & dollar spend`, `Getting unstuck`, `Privacy & cost`).
- **Get Started (`#get-started`):**
  - Header link: `See the terminal preview ↑` (`#preview`).
  - 2 Tabs: `Install globally` (`data-install="global"`, active) and `Everyday commands` (`data-install="commands"`).
  - Default tab (`global`): `Always-on terminal watchdog`, tag `RECOMMENDED`, cmd `npm install -g foxback`, sub `Then run foxback to open the cockpit, or foxback autostart on to watch on login.`
  - Bottom 3 steps: `01 Start watching` (`foxback` or `foxback start`), `02 Get alerted with proof` (native OS pop-up + exact evidence chain), `03 Copy the Rescue Prompt` (press `r` to nudge or `h` for a fresh handoff).
- **Works With Your Stack (`#works-with`):**
  - Sublabel: `Supported agents & operating systems`.
  - 6 cards: `Claude Code` (`.jsonl logs`), `Codex CLI` (`.jsonl logs`), `Antigravity` (`.jsonl logs`), `macOS` (`Native pop-ups`), `Windows` (`Native pop-ups`), `Linux` (`Native pop-ups`).
- **Footer:**
  - Tagline: `Open-source terminal smoke detector & Telemetry Cockpit for AI coding agents. 100% local, zero telemetry, MIT licensed.`
  - Columns: `PRODUCT` (`Terminal Preview`, `What is Foxback`, `Install`, `Works with`), `AGENTS` (`Claude Code`, `Codex CLI`, `Antigravity`), `PROJECT` (`README`, `TUI Design Spec`, `MIT License`).
  - Script tag: `app.js?v=8`.

- [ ] **Step 2: Update `app.js`**

Update `INSTALL_MODES` keys to `global` and `commands`:
- `global`: `npm install -g foxback` (always-on terminal watchdog + autostart on login).
- `commands`: `foxback start && foxback autostart on` (or `foxback` / `foxback start` / `foxback rescue` / `foxback stop` summary in subtext, with copyable `foxback` or `foxback start` command).

- [ ] **Step 3: Run stale-copy verification check**

Run a PowerShell `Select-String` check on `index.html` and `app.js` for old keywords (`BYOK`, `OpenRouter`, `Open JSON`, `localhost`, `fork`, `npx foxback`, `preview-desktop`, `scrubs like a video`).
Expected: 0 matches.

---

### Task 3: Visual Verification in the Live Browser

**Files:**
- Inspect: `http://127.0.0.1:4173/` via the existing browser subagent.

- [ ] **Step 1: Reload `http://127.0.0.1:4173/` in the browser**

Message the existing browser subagent to reload `http://127.0.0.1:4173/`, verify:
1. Terminal preview SVG renders cleanly (no broken image, crisp monospace text & Braille mascot).
2. Clicking the `Everyday commands` tab switches the install command and clicking `Copy` works.
3. Clicking `View full size` opens the lightbox with the terminal preview and `Escape` closes it.
4. Toggling light/dark mode looks clean with the terminal preview.
5. Zero console errors or 404s.

- [ ] **Step 2: Commit the changes (if requested or after user confirms)**

Check `git status` and confirm everything is clean.
