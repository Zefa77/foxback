# Foxback UI Simplification & Real Chat Names — Design

**Date:** 2026-12-08  
**Status:** Draft awaiting approval

---

## 1. Intent & Why

When opening Foxback today, two things immediately break the experience:
1. **Unreadable session names:** Live and recent chats show internal folder IDs and numbers (like `agy-34207c25`, date folders, or encoded directory paths) instead of the actual chat name.
2. **Information overload:** Opening a session drops the user into a dense debugger with 4+ control bars, raw internal tool names (`GENERIC`, `PLANNER_RESPONSE`, `replace_file_content`), raw XML tags (`<USER_REQUEST>`), and the same numbers (cost, tokens, context %, step count) repeated across multiple panels. Users cannot tell what their agent is doing or how to use the app.

The goal is to make Foxback immediately understandable within 2 seconds: pick a chat by its real name, scan what the agent did in plain English, spot any problem immediately, and click any step only when you want to inspect the code or output.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Real, readable chat names** for Antigravity, Claude Code, and Codex CLI sessions derived from the user's first message (with internal wrapper tags stripped), falling back cleanly to a readable workspace/folder name only when no user message exists.
- **Clean, noise-free steps:** Filter out raw internal dump records (such as Antigravity `GENERIC` tool-result blobs) and strip wrapper tags (`<USER_REQUEST>`, `<ADDITIONAL_METADATA>`, `<USER_SETTINGS_CHANGE>`), attaching tool outputs to the action that triggered them where possible.
- **Plain-English step feed:** Replace the permanently open 2-pane debugger with a single-column **Activity Feed** where each step reads like a concise story item (*"You asked: ..."*, *"Read Sidebar.tsx"*, *"Edited App.tsx (+14 / -3)"*, *"Ran npm test — Failed"*).
- **Progressive disclosure:** Keep diffs, terminal output, file reads, and agent reasoning folded by default; clicking a step expands its detail inline (with diff/terminal/reasoning view and Copy button). Problem steps (red flags) auto-highlight and can be jumped to in one click.
- **Zero duplicate telemetry:** Show session health, step count, cost (or tokens), and context % once in a single clean header line.

### Non-Goals
- Rewriting the background file watcher, daemon server, CLI, or meltdown detector logic.
- Removing Rescue, Export, Settings, Dark/Light theme, or drag-and-drop import — all stay accessible, just tucked cleanly into the header / `More ▾` menu.
- Adding cloud accounts, paid services, or external API calls (must stay 100% local and $0).

### Anti-Goals (what would make this fail)
- Still showing UUIDs, hex hashes, or date-only folder names as the primary chat title when a user prompt exists in the log.
- Blasting the user with raw XML, giant raw file dumps, or 4-box telemetry grids on initial open.
- Hiding meltdown alerts so deeply that a stuck/looping agent isn't immediately obvious.

---

## 3. Constraints
- **100% local & $0** — all parsing, title extraction, and secret scrubbing happen locally in the existing TypeScript core (`desktop/src/core/`).
- **Backward compatibility** — keep `Session.workspaceName` intact for existing parsers/tests/exports, and add a dedicated `Session.title` field (with sensible fallback to `workspaceName` for built-in samples or logs without user prompts).
- **Existing tests stay green** — update/add Vitest coverage for title extraction, Antigravity `GENERIC` filtering, and plain-English step formatting.

---

## 4. Approaches Considered

1. **Option 1: Clean Activity Feed (Chosen)**
   - Single-column chronological story of what the agent did, with real chat titles in the sidebar, one clean header with health status + `Rescue` + `More ▾`, a top red banner if any meltdown occurred, and expandable step cards that reveal code diffs, terminal output, and reasoning on click.
   - *Trade-off:* Diffs aren't permanently open side-by-side while scrubbing; you click a step to inspect its diff.
   - *Why chosen:* Immediately understandable in 2 seconds with zero debugger learning curve.

2. **Option 2: Simplified Video-Player Rewind**
   - Keep the existing 2-pane split and bottom playback bar, just strip out the subheader, 4-box telemetry grid, and extra top-bar buttons.
   - *Trade-off:* Faster for power users scrubbing diffs one by one, but still shows only one step at a time instead of the whole chat at a glance.

---

## 5. Detailed Design

### 5.1 Real Chat Names & Cleaner Logs (`desktop/src/core/parsers/`)
- Add `title: string` to `Session` (populated in `finalizeSession` and parsers).
- **Extracting `title`:**
  1. Look for the first real user prompt in the session:
     - **Antigravity:** Extract text inside `<USER_REQUEST>...</USER_REQUEST>` from `USER_INPUT` / `USER_EXPLICIT` records (stripping `<ADDITIONAL_METADATA>`, `<USER_SETTINGS_CHANGE>`, etc.).
     - **Claude Code:** First `role === 'user'` text message (ignoring `tool_result` blocks).
     - **Codex CLI:** First user prompt message if present, else `metadata.workspace` or cleaned filename.
  2. Clean the extracted text: collapse whitespace/newlines, strip leading markdown/quotes, scrub secrets, and trim cleanly at ~60 characters on a word boundary with `…`.
  3. Fallback if no user message exists: cleaned `workspaceName` (never raw `C--Users-...` encoded paths; take the last meaningful folder segment).
- **Cleaning Antigravity noise:**
  - Skip raw `GENERIC` tool-output dump records as standalone steps (instead, attach error/output summary to the preceding tool step when applicable).
  - Clean `USER_INPUT` steps so their content is the stripped user request (marked as `kind: 'user'`), never raw XML blocks.
  - Normalize quoted argument values in Antigravity `tool_calls` (e.g., `"\"C:\\...\""` → clean path).
- **Plain-English Step Summaries:**
  - Add a shared formatter helper (`describeStep(step)`) that turns any step into a clear, human-readable label and subtitle:
    - `user`: **You asked** — `"For the app, I feel like..."`
    - `edit`: **Edited `App.tsx`** — `+14 / -3`
    - `command`: **Ran `npm test`** — `✓ Passed` or `✕ Failed (exit 1)`
    - `read`: **Read `Sidebar.tsx`** (or **Searched codebase**)
    - `thinking`: **Agent replied** (or **Thinking**) — 1-line preview

### 5.2 Simplified Sidebar (`Sidebar.tsx`)
- Keep the clean left rail, but remove visual clutter:
  - Compact search input + `+` import button at top.
  - Keep filter pills minimal (`All`, `Flagged`, plus agent pills only when >1 agent is present, or compact single row).
  - Each session row shows **2 clean lines**:
    1. Status dot (live pulse / red dot if flagged) + **Chat Title** (truncated to 1 line, full title on hover).
    2. Subtle metadata: `Antigravity · 12 steps` on the left, and either a compact red flag pill (`2 issues`) or `~$0.42` on the right.
  - Remove the noisy bottom privacy card box (keep a tiny, quiet footer with just the `Hide 1-step chats` toggle).

### 5.3 Minimal Top Bar & Session Header (`TopBar.tsx` + `SessionHeader`)
- Collapse the old double-header (TopBar + Step Subheader) into **one** clean, breathing top area:
  - **App bar (slim):** Foxback logo + wordmark on left; live watching status pill (`Watching · 1 live` / `Paused`) + `More ▾` menu (`Export`, `Settings`, `Dark/Light Mode`, `Import Log`) on the right.
  - **Session Header (inside main stage):**
    - Large, readable **Chat Title**.
    - Single quiet meta line: `Antigravity · 12 steps · ~$0.42 · 38% context · ● Healthy` (or red `● 2 issues · ~$1.20 wasted`).
    - Primary action button on the right: **Rescue** (opens the existing `RescueDrawer` pre-targeted at the first problem step or current step).

### 5.4 Main Activity Feed (`StepFeed.tsx`)
- **Top Meltdown Banner (only shown when red flags exist):**
  - Clear plain-English summary: *"Problem detected on Step 8: Retry loop (~$1.20 wasted)"* with a **Jump to Step 8** button that scrolls smoothly to and expands that step, plus a **Rescue from Step 7** button.
- **Chronological Step Cards:**
  - Single centered/readable column (`max-width: 880px`) with generous spacing.
  - Each card shows in its **collapsed (default)** state:
    - Step number (`1`, `2`, `3`...) + clean action icon (User, Edit, Terminal, Read, Message).
    - Plain-English title (e.g., **Edited `App.tsx`**) and short 1-line preview or diff stats (`+14 / -3`, `✓ Passed`, `✕ Failed`).
    - If flagged, an inline red/amber flag pill right on the card (`Retry Loop`, `Risky Shortcut`).
    - Subtle expand chevron on the right.
  - **Expanded state (on click):**
    - Shows the full flag explanation (if any).
    - Shows **Agent Reasoning** (if present, neatly styled).
    - Shows the **Code Diff / Terminal Output / File Snippet / Full Response** (reusing the existing diff/terminal line renderer + Copy button).
    - Shows a quiet 1-line step footer: `~$0.04 · 12.4k tokens · 1.8s` + **Rescue from here** link.
- **Live Follow:**
  - When watching an active (`isLive`) chat, new steps appear smoothly at the bottom; if the user scrolled up to read earlier steps, show a floating **"↓ New activity"** pill to jump back to the bottom.
- **Remove the permanent bottom playback bar** from the default view (no cluttering waveform/speed/transport bar at the bottom).

---

## 6. What's Left to the Builder
- Exact spacing, hover/expand animations, and dark/light CSS tokens in `desktop/src/ui/styles/tokens.css` (keep the existing warm Foxback aesthetic and crisp typography).
- Exact click-outside / keyboard Escape behavior for the `More ▾` dropdown menu.
- Whether to default-expand the first red-flagged step (or the last step if healthy) when opening a session so the screen feels alive without feeling cluttered.
