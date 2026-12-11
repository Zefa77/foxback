# Foxback Landing Page Refresh — Short Design

**Date:** 2026-12-11  
**Size:** Small change (copy, install tabs, stack strip, and terminal preview swap inside the existing layout)

---

## Intent & Why
The public landing page at the repo root (`index.html`, `styles.css`, `app.js`, `assets/`) still pitches the old browser-based rewind/fork debugger (`npx foxback`, BYOK OpenAI/Anthropic/OpenRouter forking, Open JSON schema, desktop web preview SVG). Meanwhile, the real Foxback built in `desktop/` is now a **terminal-native background smoke detector & Telemetry Cockpit** for Claude Code, Codex CLI, and Antigravity. This refresh removes every trace of the old browser/forking product and replaces the hero preview with an authentic screenshot of the real terminal cockpit.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Keep the exact existing page layout, typography, dark/light theme, animated orange hero wave, and section rhythm.
  - Replace `assets/preview-desktop.svg` with a crisp, authentic **terminal window preview** (`assets/preview-terminal.svg`) generated directly from the real Foxback TUI renderer (`desktop/cli/tui/render.ts` in demo mode) so the Braille mascot, token-burn graph, Active Agents list, Problem & Fix evidence chain, and Rescue Prompt bar match what users actually see.
  - Update all copy across the hero, "What is Foxback?" (3 pillars + comparison table), "Get Started" (install tabs + 3 steps), "Works With Your Stack", and footer to match the real terminal app.
  - Remove all old references to browser/localhost UI, video-style scrubbing, BYOK forking, OpenAI/Anthropic/OpenRouter keys, and Open JSON.
- **Non-Goals:**
  - Redesigning the page's visual layout, colors, or CSS architecture.
  - Building an interactive HTML/JS TUI simulator on the landing page (preview stays a static SVG with the existing full-size lightbox).
- **Anti-Goals:**
  - Leaving any stale copy, broken links, or fake/invented terminal visuals that don't match the real TUI.

## Constraints
- Static HTML/CSS/JS/SVG at repo root (`$0` to host, zero build step required).
- Plain, non-jargony copy focused on what the user sees, feels, and runs.

## Approaches Considered
1. **Clean Refresh in Existing Layout (Selected):** Keep the current design and swap in the real terminal preview + updated copy, install commands, and stack cards. Fastest, cleanest match to what's needed.
2. **Same Refresh + Interactive Terminal Preview:** Make the hero terminal clickable to switch agents and copy Rescue Prompts. Nice demo, but extra code to keep synced with the real TUI.
3. **Full Monospace Terminal Redesign:** Rebuild the whole site as a dark terminal screen. Throws away the existing polished editorial design.

## What Changes on the Page
- **Hero:** Update title/meta/headline to the terminal smoke detector & Telemetry Cockpit pitch; swap `assets/preview-desktop.svg` → `assets/preview-terminal.svg` (both inline and lightbox) with updated caption (`Example · Catching a Claude Code retry loop in the terminal`).
- **What is Foxback?:**
  - Lead: Agents don't warn you when they spiral — they loop, burn tokens, and skip tests. Foxback watches in the background and alerts you the second one goes off the rails.
  - 3 Pillars: **01 Watches in the background** (stays running after you close the terminal, fires native OS pop-ups on real meltdowns), **02 Catches real meltdowns with proof** (Retry Loops, Token Spikes, Risky Shortcuts, Context Thrash, Mass Deletions — never cries wolf), **03 1-key Rescue & 100% local** (press `r` for a scrubbed Rescue Prompt or `h` for a Fresh Handoff; zero servers, zero browser tabs, `$0` to run).
  - Comparison table: **"Scrolling raw terminal logs"** vs **"Foxback"** (Where it runs, Finding what broke, Token & cost spend, Getting unstuck, Privacy & cost).
- **Get Started (2 tabs in `index.html` & `app.js`):**
  - Tab 1 (`Install globally`, Recommended): `npm install -g foxback` + `foxback` / `foxback start` / `foxback autostart on`.
  - Tab 2 (`Everyday commands`): `foxback start` / `foxback rescue` / `foxback status` / `foxback test-alert` / `foxback stop`.
  - Bottom 3 steps: **01 Start watching** → **02 Get alerted with proof** → **03 Copy the Rescue Prompt (`r` or `h`)**.
- **Works With Your Stack:** Replace the 6 old cards with the real supported agents & platforms: **Claude Code**, **Codex CLI**, **Antigravity**, **macOS**, **Windows**, **Linux**.
- **Nav & Footer:** Update labels/links (e.g., `Formats` → `Works with`, remove `Open JSON Schema` and `Live Demo`, point docs to `docs/superpowers/specs/2026-12-10-foxback-tui-design.md` or `README.md`).

## Left to the Builder
- Exact wording polish, SVG terminal window chrome styling, and minor CSS tweaks if needed for the terminal preview aspect ratio.
