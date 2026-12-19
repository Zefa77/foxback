<div align="center">

<img src="assets/logo-transparent.png" alt="Foxback mascot" width="84" height="84" />

# Foxback

**The terminal smoke detector for AI coding agents.**

Catch retry loops, thinking spirals, token spikes, and risky edits across **Claude Code, Codex CLI, Cursor, Gemini CLI, and Antigravity** — 100% local, zero servers, $0 to run.

[![CI](https://github.com/Zefa77/foxback/actions/workflows/ci.yml/badge.svg)](https://github.com/Zefa77/foxback/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-f97316.svg)](LICENSE)
[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933.svg)](#quickstart)
[![100% Local](https://img.shields.io/badge/Network-Zero%20Telemetry-111827.svg)](#privacy--safety)
[![OS](https://img.shields.io/badge/OS-macOS%20%7C%20Windows%20%7C%20Linux-38bdf8.svg)](#quickstart)

[Quickstart](#quickstart) · [What It Catches](#what-foxback-catches-never-cries-wolf) · [Supported Agents](#supported-agents) · [Cockpit Hotkeys](#cockpit-hotkeys) · [CLI Commands](#cli-commands) · [Privacy](#privacy--safety)

</div>

---

<p align="center">
  <img src="assets/demo-terminal.gif?v=2" alt="60fps terminal demo of typing foxback, launching the Persimmon Haze splash screen, entering the live Telemetry Cockpit with real chat names, Step-by-Step Inspector, and 1-key Rescue Prompt" width="100%" />
  <br />
  <sub><a href="https://zefa77.github.io/foxback/#preview">Watch the 60fps demo with sound on the website ↗</a></sub>
</p>

## Why Foxback?

AI coding agents don't warn you when they spiral. While you're in another tab or grabbing coffee, an agent can silently repeat the same broken command 8 times, loop inside its own reasoning, burn through your context window, or take shortcuts like `test.skip` and `--no-verify`.

**Foxback** runs quietly in the background, watches your local agent logs read-only, displays each session by its **real chat name** (no raw session UUIDs), and fires a **plain-English OS pop-up** only when a real meltdown is verified — along with the exact proof and a **1-key Rescue Prompt** to get the agent back on track.

> **Part of a two-tool local agent suite:** **Foxback** catches meltdowns; [**Lynxpace**](https://github.com/Zefa77/lynxpace) predicts finish time. Both read the same 5 coding agent logs read-only with zero hooks.

---

## Supported Agents

Foxback auto-discovers local session logs with **zero plugins, zero hooks, and zero config**:

| Agent | Watched Log Location |
| :--- | :--- |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` |
| **Codex CLI** | `~/.codex/sessions/**/*.jsonl` |
| **Cursor** | `~/.cursor/projects/**/agent-transcripts/**/*.jsonl` |
| **Gemini CLI** | `~/.gemini/tmp/**/chats/*.jsonl` |
| **Antigravity** | `~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl` |

> Don't have a live agent running right now? Open Foxback and press **`d`** to toggle a built-in demo meltdown and explore the cockpit immediately.

---

## What Foxback Catches (Never Cries Wolf)

Plain token counters cry wolf during normal coding. Foxback only fires a **Red OS Pop-up** on verified meltdowns, while softer warnings stay quietly inside the terminal cockpit:

| Detector | Red Alert (OS Pop-up) | Quiet Yellow Warning (Cockpit Only) |
| :--- | :--- | :--- |
| **Retry Loops** | Same command fails 3+ times in a row with the **same error signature**, or rapid file thrash during failing runs | Fixing different errors one by one never alerts |
| **Thinking Loops** | Agent repeats the same or paraphrased reasoning in a spiral without making progress | Normal structured checklists and plans are ignored |
| **Risky Shortcuts** | Newly added `test.skip` / `it.skip`, deleted `expect()` assertions, `@ts-nocheck`, `--no-verify`, `git push --force`, `git reset --hard`, destructive `rm -rf` | `as any` and `@ts-ignore` stay quiet warnings; safe cache deletes (`dist`, `.next`, `build`) are ignored |
| **Context Thrash** | Context memory exceeds **85%**, or agent re-reads the **same file & line range** 3+ times without edits | Normal sequential file pagination never alerts |
| **Token & Cost Spikes** | Single step spikes **≥ 4×** above your session median (with ≥ 5 baseline steps & ≥ $0.50), or hits your optional Dollar Cap | Dollar Cap is **OFF by default** (toggleable in Settings) |
| **Mass Deletions** | Net deletion of **100+ lines** (`removed − added`) in one turn | Lockfiles & build folders are ignored; 6+ file edits in one turn stay a quiet warning |

---

## From Alert to Recovery in Seconds

When Foxback catches a meltdown, you don't have to dig through raw JSONL logs:

1. **See the proof:** The **Problem & Fix** pane explains what broke in plain English alongside the scrubbed evidence chain, labeled by each session's real chat name.
2. **Inspect step-by-step (`Enter` or `i`):** Walk through the exact commands, file edits, and errors right before the agent went off the rails — press **`n` / `p`** to jump straight to the next or previous flagged step.
3. **Recover with 1 key:**
   - Press **`r`** (or run `foxback rescue`) to copy a **Rescue Prompt** (with an optional 1-line steer note) that nudges your current chat out of the loop.
   - Press **`h`** to copy a **Fresh Handoff** — a clean 0%-context recap you can paste into a brand-new chat.
   - Press **`u`** to copy a 1-key **Git Undo** (`git checkout -- ...`) for files the agent edited.
   - Press **`e`** (or run `foxback export --anon`) to save a secret-scrubbed **Markdown incident report** for your team or issue tracker.

---

## Quickstart

Requires **Node.js 22+** on macOS, Windows, or Linux.

### 1. Run instantly (1 command, no setup)

```bash
npx foxback-cli
```

### 2. Or install globally

To use `foxback` from any folder (and enable login auto-start):

```bash
npm i -g foxback-cli
```

### 3. Watch in the background & verify pop-ups

```bash
foxback start          # Runs quietly even after you close the terminal
foxback test-alert     # Fires a test OS pop-up right now
foxback autostart on   # Survives reboots (macOS LaunchAgent / Windows Registry / Linux systemd)
```

---

## CLI Commands

| Command | What It Does |
| :--- | :--- |
| `foxback` | Open the live Telemetry Cockpit TUI (starts the background watcher if needed) |
| `foxback start` | Start watching quietly in the background without opening the TUI |
| `foxback rescue` | Copy the latest active (or 30-min pinned) meltdown's Rescue Prompt to clipboard |
| `foxback export [file]` | Save a secret-scrubbed Markdown incident report (`--anon` hides local file paths) |
| `foxback autostart [on\|off\|status]` | Toggle automatic background startup on login |
| `foxback test-alert` | Send an immediate test OS pop-up to verify notifications work |
| `foxback status` | Print watcher status, live agents, and active red alerts |
| `foxback stop` | Stop the background watcher (stays stopped until you start it again) |
| `foxback restart` | Cleanly restart the background watcher |

---

## Cockpit Hotkeys

| Key | Action |
| :--- | :--- |
| `↑` / `↓` or `j` / `k` | Switch between active and pinned agent sessions |
| `Enter` or `i` | Open the **Step-by-Step Meltdown Inspector** (use `n` / `p` inside to jump between problems) |
| `r` | Copy **Rescue Prompt** (with an optional 1-line steer note) |
| `h` | Copy **Fresh Handoff** (clean 0%-context prompt with an optional note) |
| `u` | Copy **Git Undo** (`git checkout -- ...`) for files edited by the agent |
| `e` | Export a scrubbed **Markdown incident report** |
| `m` | Mute / unmute pop-ups for the selected session |
| `c` | Clear / dismiss a pinned alert |
| `d` | Toggle the built-in **Demo Meltdown** |
| `s` | Open **Settings** (thresholds, agents, Dollar Cap, autostart) |
| `p` | Pause / resume background watching |
| `q` | Hide the TUI (**keeps watching in the background**) |

---

## Privacy & Safety

- **100% local, zero network calls:** Foxback runs entirely on your machine. No accounts, no cloud sync, no telemetry, no analytics.
- **Read-only & non-intrusive:** Foxback only reads local `.jsonl` session transcripts. It never injects hooks into your coding agents and never kills running processes.
- **Automatic secret scrubbing:** API keys, bearer tokens, private keys, and credentials are scrubbed before anything appears in the cockpit, clipboard prompts, or exported Markdown reports.

---

## Project Structure

```text
foxback/
├── desktop/
│   ├── cli/              # Background daemon, OS notifications, autostart, and ANSI TUI
│   ├── src/core/         # Agent parsers, 6 meltdown detectors, secret scrubber, rescue & export
│   ├── tests/            # Vitest unit test suite (62 tests across 10 suites)
│   └── dist-cli/         # Prebuilt CLI bundle so `npx foxback-cli` runs with zero build step
├── docs/                 # Product vision (design.md) & v1 spec (v1-spec.md)
├── index.html            # Static landing page served via GitHub Pages
└── quickstart.html       # Interactive 60-second Quickstart guide
```

---

## Development & Tests

```bash
npm --prefix desktop ci
npm test          # Run Vitest suite
npm run typecheck # TypeScript strict type checking
npm run build     # Compile CLI + TUI to desktop/dist-cli/
```

For full architecture notes and design principles, see [docs/design.md](docs/design.md) and [docs/v1-spec.md](docs/v1-spec.md).

---

## License

MIT — see [LICENSE](LICENSE).
