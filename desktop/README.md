# Foxback

**The terminal smoke detector for AI coding agents.**

Catch retry loops, thinking spirals, token spikes, and risky edits across **Claude Code, Codex CLI, Cursor, Gemini CLI, and Antigravity** — 100% local, zero telemetry, $0 to run.

<p align="center">
  <img src="https://raw.githubusercontent.com/Zefa77/foxback/main/assets/demo-terminal.gif?v=2" alt="60fps terminal demo of Foxback launch splash screen, live Telemetry Cockpit with real chat names, Step-by-Step Inspector, and 1-key Rescue Prompt" width="100%" />
</p>

## Quickstart

Requires **Node.js 20+** on macOS, Windows, or Linux.

```bash
# Run right away (no install needed)
npx github:Zefa77/foxback

# Or install globally so you can run `foxback` anywhere
npm install -g github:Zefa77/foxback
```

Don't have a live agent running right now? Open Foxback and press **`d`** to toggle a built-in demo meltdown and explore the cockpit immediately.

## Everyday Commands

```bash
foxback               # Open the live Telemetry Cockpit
foxback start         # Watch quietly in the background
foxback test-alert    # Fire a test OS pop-up right now
foxback rescue        # Copy a secret-scrubbed Rescue Prompt to clipboard
foxback export        # Save a Markdown incident report
foxback autostart on  # Auto-start watching on login
foxback status        # Check watcher & active alerts
foxback stop          # Stop background watcher
```

## Links

- Website: https://zefa77.github.io/foxback/
- Source & full docs: https://github.com/Zefa77/foxback
- License: MIT
