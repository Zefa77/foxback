# Foxback — Product Design & Architecture

## 1. What Foxback Is
**Foxback** is a free, open-source, **terminal-native background smoke detector & Telemetry Cockpit for AI coding agents** (Claude Code, Codex CLI, and Antigravity).

- **\$0 to build, host, and run:** 100% local CLI + TUI with zero servers, zero accounts, zero browser tabs, and zero telemetry.
- **One-command background watchdog:** Run `foxback start` (or `foxback` to open the live terminal cockpit). Foxback watches your AI coding tools passively in the background—even after you close the terminal or restart your computer (with `foxback autostart on`)—and fires a plain-English OS pop-up the moment an agent gets stuck in a loop, spikes in token waste, fills up memory, takes a risky shortcut, or deletes a big chunk of code.
- **Better diagnosis, zero crying wolf:** Unlike plain token counters, Foxback shows the **exact multi-step proof chain** (e.g., 3 consecutive failures with the *same* error signature) and a 1-key **Rescue Prompt** (`r`) or **Fresh Handoff** (`h`). Dollar cap is **OFF by default**, and strict anti-false-positive rules ensure pop-ups only fire on genuine meltdowns.
- **Authentic monospace Telemetry Cockpit:** Inspired by `btop`, `bottom`, and `lazyagent` — top-left Foxback masked-fox ANSI logo, live Braille token-burn graph (`⣀⣤⣶⣿`), Active Agents list, and Problem & Fix inspector.

---

## 2. Design Principles & Anti-Goals

### Principles
- **Invisible until it matters:** `foxback start` runs quietly in the background; closing the TUI (`q`) keeps it watching until you run `foxback stop`.
- **Never cry wolf:** High-confidence meltdowns fire debounced OS pop-ups; softer warnings stay quietly inside the terminal.
- **Problem-only clarity:** Never dump walls of raw JSONL logs. Show *why* Foxback flagged it, the exact scrubbed proof, and a 1-key Rescue prompt.
- **100% private by default:** Zero network requests at runtime and automatic secret scrubbing everywhere.

### Anti-Goals
- **No local browser dashboard** — stay 100% in the terminal where you already work.
- **Not a chat viewer or log dump** — show only live/pinned sessions and the exact problem + proof.
- **Not intrusive** — never injects hooks into or kills running agent CLI processes.

---

## 3. Technical Architecture

- **Background Daemon & CLI (`desktop/cli/`):** Detached watcher (`foxback`, `start`, `rescue`, `autostart`, `test-alert`, `status`, `stop`, `restart`) with Windows crash-restart supervisor (`supervisor.ts`), global-install-only OS login auto-start (`autostart.ts`), native OS pop-ups (`notify.ts`), and local-only JSON/SSE state server (`server.ts`).
- **Pure ANSI TUI (`desktop/cli/tui/`):** Zero-dependency alternate-screen renderer (`braille.ts`, `logo.ts`, `render.ts`, `app.ts`) with strict monospace alignment and narrow-terminal stacking.
- **Core Engine (`desktop/src/core/`):** Pure, UI-independent TypeScript modules (`parsers/`, `analyzer/`, `privacy/`, `rescue/`, `export/`, `samples/`, `chat-view.ts`) tested with Vitest.
- **Repo Layout:** Public landing page lives at the repo root (`index.html`, `styles.css`, `app.js`, `assets/`); the Foxback CLI + TUI package lives in `desktop/`.

---

## 4. Where to Read Next
- Full v1 specification: **[docs/v1-spec.md](v1-spec.md)**
- Terminal-native TUI design spec: **[docs/superpowers/specs/2026-12-10-foxback-tui-design.md](superpowers/specs/2026-12-10-foxback-tui-design.md)**
