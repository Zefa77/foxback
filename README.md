# Foxback

> A **terminal-native background smoke detector & Telemetry Cockpit for AI coding agents** (Claude Code, Codex CLI, Antigravity, Gemini CLI, and Cursor) — 100% local, zero servers, zero browser tabs, $0 to run.

![Foxback Terminal Telemetry Cockpit](assets/preview-terminal.svg)

## Why Foxback?

AI coding agents can silently get stuck in retry loops, burn through tokens, thrash context memory, or take risky shortcuts (`test.skip`, `--no-verify`, destructive deletes) while you're focused elsewhere.

**Foxback** watches your local agent logs in the background, alerts you only on verified meltdowns, and gives you 1-key recovery prompts with secrets automatically scrubbed.

## What It Does

- **Always-on background watchdog:** Stays running after you close the terminal — and survives crashes and reboots when `foxback autostart on` is enabled.
- **High-precision meltdown detection (never cries wolf):**
  - **Retry Loops:** Identical error signature repeated 3×
  - **Token & Cost Spikes:** Live token burn tracking (optional Dollar Cap, off by default)
  - **Risky Shortcuts:** `test.skip`, deleted assertions, `--no-verify`, force push, destructive `rm -rf`
  - **Context Thrash:** >85% context memory or identical-range file re-reads
  - **Net Mass Deletions:** Flags unexpected large deletions while ignoring lockfiles and normal refactors
- **Live Terminal Telemetry Cockpit & Step Inspector:** Monospace TUI with a live Braille token-burn graph, Active Agents list, Problem & Fix inspector, and a full step-by-step Meltdown Inspector (press `Enter` or `i`) to walk through the exact commands, edits, and errors right before an agent broke.
- **1-Key Secret-Scrubbed Recovery & Incident Reports:** Press `r` to copy a **Rescue Prompt**, `h` for a **Fresh Handoff**, or `e` (or `foxback export`) to save a secret-scrubbed Markdown post-mortem report.

## Quick Start (From Source)

Requires **Node.js 20+**.

```bash
git clone https://github.com/Zefa77/foxback.git
cd foxback/desktop
npm install
npm run tui
```

### CLI Commands

Once built (or linked globally with `npm link` inside `desktop/`):

```bash
foxback                  # Open the live Telemetry Cockpit TUI
foxback start            # Watch quietly in the background (no TUI)
foxback autostart on     # Auto-start on login
foxback test-alert       # Verify OS pop-ups work on your machine
foxback rescue           # Copy the latest Rescue Prompt to clipboard
foxback export [file]    # Save a scrubbed Markdown incident report (--anon hides paths)
foxback status           # Show live agents and active problems
foxback stop             # Stop Foxback (stays stopped until started again)
```

## Project Structure

- `desktop/` — TypeScript CLI, background daemon, log parsers (Claude Code, Codex CLI, Antigravity, Gemini CLI, Cursor), meltdown analyzer, secret scrubber, and terminal TUI
- `index.html`, `styles.css`, `app.js`, `assets/` — Static landing page
- `docs/` — Product design ([docs/design.md](docs/design.md)) and v1 specification ([docs/v1-spec.md](docs/v1-spec.md))

## Development & Tests

```bash
cd desktop
npm test          # Run Vitest unit suite (49 tests)
npm run typecheck # TypeScript type checking
npm run build     # Build CLI + TUI
```

## License

MIT — see [LICENSE](LICENSE).
