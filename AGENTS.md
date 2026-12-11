# AGENTS.md

## Project Context
Read [docs/design.md](docs/design.md) for the **Foxback** product vision and architecture, and [docs/v1-spec.md](docs/v1-spec.md) for the exact v1 desktop app specification.

## Current Status
- Brainstorming is complete and split cleanly into `docs/design.md` (vision & architecture) and `docs/v1-spec.md` (exact v1 desktop app spec).
- Existing Foxback landing page lives at the repository root (`index.html`, `styles.css`, `app.js`, `assets/`); the terminal-native Foxback CLI + TUI package lives in `desktop/`.

## Human Preferences
- **Keep explanations plain and non-jargony** — talk about what the user sees, feels, and clicks.
- **Must stay \$0 to build, host, and run** (free static hosting + local-first browser processing + `npx` CLI; live forking uses the user's own API key in the browser).
- **Goal:** A standout, visually impressive open-source online AI/dev tool (OpenRouter / Linear / Chrome DevTools level polish) that gives a 5-second wow on X and Hacker News.
