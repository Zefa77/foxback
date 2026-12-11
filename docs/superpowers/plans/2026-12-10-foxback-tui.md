# Foxback Terminal-Native TUI & Background Watchdog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Foxback's local React/Vite web dashboard with a lean, zero-bloat interactive monospace Terminal Cockpit (`btop`/`bottom`-inspired), high-precision anti-false-positive meltdown detectors, OS login auto-start with crash recovery, and `foxback rescue` / `foxback test-alert` CLI commands.

**Architecture:** Reuse the existing pure TypeScript core engine (`desktop/src/core/`) and detached background daemon (`desktop/cli/`). Tighten all 5 detectors to emit multi-step evidence chains and scrubbed proof snippets without crying wolf; add a zero-dependency ANSI alternate-screen TUI client (`desktop/cli/tui/`) that subscribes to the daemon's local SSE stream (`/api/events`); add cross-platform `autostart` (blocking `npx` cache installs) plus a Windows crash-restart supervisor with a clean-stop marker; remove the local React/Vite web UI and its dependencies.

**Tech Stack:** TypeScript 5.7, Node.js 22 (CommonJS CLI build via `tsc -p tsconfig.cli.json`), `chokidar` 4, Vitest 3, zero-dependency ANSI truecolor/256-color TUI rendering.

**Spec:** `docs/superpowers/specs/2026-12-10-foxback-tui-design.md`

## Global Constraints

- **\$0 to build, host, and run:** 100% local execution, zero runtime network calls, zero native C++ addons.
- **Strict monospace character grid:** Real terminal box-drawing (`╭─╮│╰─╯`), Braille (`⣀⣤⣶⣿`), block bars (`■□▄▀█`), ANSI colors, and **zero emojis** in TUI chrome.
- **Plain-English labels:** Full agent names (`Claude Code`, `Antigravity`, `Codex CLI`), no cryptic abbreviations (`antigv`, `¹foxback`).
- **Dollar cap OFF by default:** `dollarCapEnabled: false`, `dollarCapUsd: 2.0` (used only when enabled).
- **Autostart global-install only:** Refuse `autostart on` when running from `npx` cache / temp paths and print `npm install -g foxback` instructions.
- **Stop stays stopped:** `foxback stop` disarms crash-restart / OS login supervisors on Windows, macOS, and Linux until explicitly started again.
- **Privacy by default:** All rendered proofs and copied Rescue / Fresh Handoff prompts pass through `scrubSecrets()`.

## Review Focus

1. **Sequential file pagination triggers false re-read thrash:** Reading lines `1-200`, `201-400`, `401-600` of a large file must NOT trigger `RE-READ THRASH` (pinned in Task 1).
2. **Fixing 3 different test failures in a row triggers false retry loop:** Running `npm test` 3× with 3 *different* stderr error signatures is normal progress and must NOT trigger `RETRY LOOP` (pinned in Task 1).
3. **Daemon restart loses muted/dismissed sessions:** A session muted with `m` or cleared with `c` must remain muted/dismissed after daemon restart (pinned in Task 2).
4. **Windows supervisor restarts after intentional `foxback stop`:** Supervisor must exit cleanly without respawning when `~/.foxback/stopped` exists or daemon exits `0` (pinned in Task 3).
5. **Narrow terminal (`< 90` columns) corrupts box-drawing borders:** TUI renderer must cleanly stack `Active Agents` above `Problem & Fix` without overflowing line width or breaking borders (pinned in Task 4).

---

### Task 1: Core Types, Read Ranges & High-Precision Anti-False-Positive Detectors

**Files:**
- Modify: `desktop/src/core/types.ts`
- Modify: `desktop/src/core/parsers/claude.ts`
- Modify: `desktop/src/core/parsers/codex.ts`
- Modify: `desktop/src/core/parsers/antigravity.ts`
- Modify: `desktop/src/core/analyzer/retry-loop.ts`
- Modify: `desktop/src/core/analyzer/cost-spike.ts`
- Modify: `desktop/src/core/analyzer/risky-shortcut.ts`
- Modify: `desktop/src/core/analyzer/context-thrash.ts`
- Modify: `desktop/src/core/analyzer/mass-deletion.ts`
- Modify: `desktop/src/core/chat-view.ts`
- Test: `desktop/tests/analyzer.test.ts`

**Interfaces:**
- Produces in `desktop/src/core/types.ts`:
  - `AlertSettings.dollarCapEnabled: boolean` (default `false`; `dollarCapUsd: 2.0`)
  - `MeltdownFlag.evidenceSteps?: number[]`
  - `MeltdownFlag.proofSnippet?: string`
  - `Step.readRange?: string` (e.g. `"1-200"`)
  - `FoxbackStateSnapshot.dismissedSessionIds: string[]`

- [ ] **Step 1: Write failing anti-false-positive & proof-chain tests in `desktop/tests/analyzer.test.ts`**

Add tests asserting:
1. `retryLoopDetector`: 3 failed `npm test` runs with **different** `stderr` errors produce **0 red flags**; 3 failed `npm test` runs with the **same** normalized error signature produce 1 red `RETRY LOOP` flag with `evidenceSteps: [0, 1, 2]` and scrubbed `proofSnippet`.
2. `retryLoopDetector` file thrash: 4 edits to `app.ts` spread across 20 steps with passing tests produce **0 red flags**; 4 edits to `app.ts` within a 6-step rolling window alongside failing commands produce 1 red `FILE THRASH` flag.
3. `costSpikeDetector`: with `DEFAULT_SETTINGS.alerts` (`dollarCapEnabled: false`), `$5.00` total spend produces **0 budget cap flags**; with `dollarCapEnabled: true` and `dollarCapUsd: 2.0`, `$2.10` triggers `BUDGET CAP CROSSED`. Single-step spike requires `>= 5` prior steps, `stepCost >= 0.50`, and `stepCost >= median * 4` (a `$0.26` step after 2 cheap reads produces 0 flags).
4. `riskyShortcutDetector`: pre-existing `as any` or `test.skip` present in `fc.before` produces **0 flags**; newly added `as any` produces a **yellow** flag (never red); newly added `test.skip` or deleted `expect(` produces a **red** flag with `proofSnippet`; `rm -rf dist` produces **0 flags** while `rm -rf src/` produces a **red** flag.
5. `contextThrashDetector`: 3 reads of `server.ts` with non-overlapping `readRange` (`"1-200"`, `"201-400"`, `"401-600"`) produce **0 flags**; 3 reads of `server.ts` with identical `readRange` (`"1-200"`) and no edits produce a red `RE-READ THRASH` flag with `evidenceSteps`.
6. `massDeletionDetector`: removing 120 lines while adding 110 lines (net -10) produces **0 flags**; deleting 300 lines from `package-lock.json` produces **0 flags**; net deletion `>= 100` in `src/auth.ts` produces red `MASS DELETION`; editing 6 files in one turn produces **yellow** `BIG BLAST RADIUS` (never red).

- [ ] **Step 2: Run test to verify failures**

Run: `npm --prefix desktop test -- analyzer.test.ts`
Expected: FAIL on the new anti-false-positive and `dollarCapEnabled` assertions.

- [ ] **Step 3: Update `desktop/src/core/types.ts` and parsers (`claude.ts`, `codex.ts`, `antigravity.ts`)**

- Add `dollarCapEnabled: boolean` (default `false`), `evidenceSteps?: number[]`, `proofSnippet?: string`, `readRange?: string`, and `dismissedSessionIds: string[]` to `types.ts`.
- Extract `readRange` (e.g. `${start}-${end}` or `${offset}+${limit}`) from tool input arguments in `claude.ts`, `codex.ts`, and `antigravity.ts` when reading files.

- [ ] **Step 4: Tighten all 5 detectors and `explainFlagPlainly`**

- Implement the exact rules tested in Step 1 across `retry-loop.ts`, `cost-spike.ts`, `risky-shortcut.ts`, `context-thrash.ts`, and `mass-deletion.ts`, passing every `proofSnippet` through `scrubSecrets()`.
- Update `explainFlagPlainly` in `chat-view.ts` to format evidence step ranges when `flag.evidenceSteps` is present.

- [ ] **Step 5: Run tests to verify all pass**

Run: `npm --prefix desktop test`
Expected: PASS (update any legacy test fixtures in `analyzer.test.ts` / `rescue-export.test.ts` that assumed `dollarCapEnabled: true` by default).

- [ ] **Step 6: Commit**

```bash
git add desktop/src/core desktop/tests
git commit -m "feat: tighten meltdown detectors to prevent false positives and add proof chains"
```

---

### Task 2: Watcher 30-Minute Flagged Pinning, Persisted Mutes/Dismissals & Server Cleanup

**Files:**
- Modify: `desktop/cli/store.ts`
- Modify: `desktop/cli/watcher.ts`
- Modify: `desktop/cli/server.ts`
- Test: `desktop/tests/watcher.test.ts`
- Test: `desktop/tests/daemon-server.test.ts`

**Interfaces:**
- Consumes: `FoxbackStateSnapshot` (with `dismissedSessionIds`) from Task 1.
- Produces:
  - `loadRuntimeState(filePath: string): { mutedSessionIds: string[]; dismissedSessionIds: string[] }` and `saveRuntimeState(...)` in `desktop/cli/store.ts`.
  - `SessionWatcher.dismissSession(sessionId: string): void` and `getVisibleSessions(): Session[]` (live within 5m OR red-flagged within 30m and not dismissed) in `desktop/cli/watcher.ts`.
  - `POST /api/dismiss` (`{ sessionId: string }`) in `desktop/cli/server.ts`; static Vite bundle serving removed (non-API routes return `404` JSON).

- [ ] **Step 1: Write failing tests in `desktop/tests/watcher.test.ts` and `desktop/tests/daemon-server.test.ts`**

Add tests asserting:
1. A session with a red flag whose `updatedAt` is 15 minutes ago remains included in `getVisibleSessions()`, while an unflagged session 15 minutes old does not; a flagged session 35 minutes old drops out.
2. Calling `dismissSession(id)` removes it from `getVisibleSessions()` and persists to `state.json`; creating a new `SessionWatcher` with the same `statePath` restores both `mutedSessionIds` and `dismissedSessionIds`.
3. `POST /api/dismiss` returns `200 { ok: true }` and updates `/api/state` `dismissedSessionIds`.
4. `GET /` on the daemon HTTP server returns `404` JSON (no longer serves Vite HTML).

- [ ] **Step 2: Run tests to verify failure**

Run: `npm --prefix desktop test -- watcher.test.ts daemon-server.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement persisted runtime state, 30-min pinning, and server cleanup**

- Add `loadRuntimeState` / `saveRuntimeState` in `store.ts`.
- Add `FLAGGED_PIN_MS = 30 * 60 * 1000`, `dismissSession()`, and `statePath` persistence in `watcher.ts`.
- Add `POST /api/dismiss` and remove `distDir` / `MIME_TYPES` / static HTML serving from `server.ts`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npm --prefix desktop test -- watcher.test.ts daemon-server.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add desktop/cli/store.ts desktop/cli/watcher.ts desktop/cli/server.ts desktop/tests/watcher.test.ts desktop/tests/daemon-server.test.ts
git commit -m "feat: pin flagged sessions for 30m, persist mutes/dismissals, remove web static serving"
```

---

### Task 3: Autostart (`npx` Guard), Windows Crash-Restart Supervisor & `test-alert`

**Files:**
- Create: `desktop/cli/autostart.ts`
- Create: `desktop/cli/supervisor.ts`
- Modify: `desktop/cli/notify.ts`
- Test: `desktop/tests/autostart.test.ts`

**Interfaces:**
- Produces:
  - `isRunningFromNpxCache(execScriptPath: string): boolean`
  - `enableAutostart(opts?: { scriptPath?: string; platform?: NodeJS.Platform }): { ok: boolean; message: string }`
  - `disableAutostart(opts?: { platform?: NodeJS.Platform }): { ok: boolean; message: string }`
  - `getAutostartStatus(opts?: { platform?: NodeJS.Platform }): { enabled: boolean; detail: string }`
  - `markIntentionalStop(dataDir: string): void`, `clearIntentionalStop(dataDir: string): void`, `isIntentionallyStopped(dataDir: string): boolean` in `desktop/cli/supervisor.ts`
  - `runSupervisorLoop(opts: { daemonScript: string; dataDir: string; spawnFn?: ... }): Promise<void>` in `desktop/cli/supervisor.ts`
  - `sendTestNotification(): Promise<{ ok: boolean; error?: string }>` in `desktop/cli/notify.ts`

- [ ] **Step 1: Write failing tests in `desktop/tests/autostart.test.ts`**

Add tests asserting:
1. `isRunningFromNpxCache` returns `true` for `C:\Users\me\AppData\Local\npm-cache\_npx\abc\node_modules\foxback\dist-cli\cli\foxback.js` and `/Users/me/.npm/_npx/123/node_modules/foxback/...`, and `false` for global paths (`/usr/local/lib/node_modules/foxback/...`, `C:\Users\me\AppData\Roaming\npm\node_modules\foxback\...`).
2. `enableAutostart` refuses `npx` paths with `{ ok: false }` and a message containing `npm install -g foxback`.
3. Generated macOS LaunchAgent plist contains `<key>SuccessfulExit</key><false/>` (restart on crash, stay stopped on exit `0`); generated Linux systemd unit contains `Restart=on-failure`.
4. `runSupervisorLoop` restarts a mocked daemon child that exits with code `1`, and exits cleanly **without** restarting when `markIntentionalStop(dataDir)` is set or the child exits with code `0`.

- [ ] **Step 2: Run test to verify failure**

Run: `npm --prefix desktop test -- autostart.test.ts`
Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `autostart.ts`, `supervisor.ts`, and `sendTestNotification` in `notify.ts`**

- Implement `autostart.ts` supporting Windows (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run` pointing to `foxback --supervisor`), macOS (`~/Library/LaunchAgents/com.foxback.daemon.plist`), and Linux (`~/.config/systemd/user/foxback.service`).
- Implement `supervisor.ts` with exponential backoff (`1s → 2s → 5s → 15s`, max 5 rapid crashes/min guard) and `~/.foxback/stopped` sentinel.
- Add `sendTestNotification()` to `notify.ts` that awaits process exit and reports `{ ok, error }`.

- [ ] **Step 4: Run test to verify pass**

Run: `npm --prefix desktop test -- autostart.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add desktop/cli/autostart.ts desktop/cli/supervisor.ts desktop/cli/notify.ts desktop/tests/autostart.test.ts
git commit -m "feat: add global-only autostart, Windows crash supervisor, and test-alert helper"
```

---

### Task 4: Pure ANSI Telemetry Cockpit TUI Renderer

**Files:**
- Create: `desktop/cli/tui/braille.ts`
- Create: `desktop/cli/tui/logo.ts`
- Create: `desktop/cli/tui/render.ts`
- Test: `desktop/tests/tui-render.test.ts`

**Interfaces:**
- Consumes: `FoxbackStateSnapshot`, `Session`, `MeltdownFlag` from Task 1; `buildRescuePrompt` from `desktop/src/core/rescue/prompt-builder.ts`; `explainFlagPlainly` from `desktop/src/core/chat-view.ts`.
- Produces:
  - `renderBrailleChart(values: number[], width: number, height: number): string[]` and `renderActivityStrip(values: number[], width: number): string` and `renderMemoryBar(percent: number, width: number): string` in `desktop/cli/tui/braille.ts`
  - `renderFoxbackHeader(opts: { watching: boolean; popupsOn: boolean; liveCount: number; width: number }): string[]` in `desktop/cli/tui/logo.ts`
  - `TuiUiState` interface and `renderCockpit(snapshot: FoxbackStateSnapshot, ui: TuiUiState, cols: number, rows: number): string` in `desktop/cli/tui/render.ts`

- [ ] **Step 1: Write failing tests in `desktop/tests/tui-render.test.ts`**

Add tests asserting (stripping ANSI codes where checking layout widths):
1. `renderBrailleChart([0, 0.1, 0.4, 0.8], 20, 3)` returns 3 rows containing Braille characters (`\u2800`–`\u28ff`).
2. `renderCockpit` with a flagged session renders: top-left `FOXBACK` header + `Watching`, `Token Burn` box scoped to the selected agent, `Active Agents` box with full agent name (`Claude Code`), `Problem & Fix` box showing evidence steps + scrubbed proof + 2-line Rescue Preview, and bottom keybar with `r Copy Rescue`, `h Fresh Handoff`, `m Mute Alert`.
3. `renderCockpit` with a healthy session renders `ALL CLEAR` and `Running smoothly`.
4. `renderCockpit` contains **zero emojis** (`/\p{Extended_Pictographic}/u.test(plain) === false`).
5. `renderCockpit` at narrow width (`cols = 76, rows = 28`) produces no line exceeding 76 visible columns and stacks `Active Agents` above `Problem & Fix`.
6. `renderCockpit` with `ui.settingsOpen = true` renders the `Settings` overlay including `Auto-start on Login`, `OS Pop-ups`, and `Dollar Cap (OFF)`.

- [ ] **Step 2: Run test to verify failure**

Run: `npm --prefix desktop test -- tui-render.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `braille.ts`, `logo.ts`, and `render.ts`**

- Implement strict monospace cell-width alignment (ANSI-aware pad/truncate helpers), the 3-line half-block Foxback masked-fox mascot logo in `logo.ts`, Braille burn-rate bucketing in `braille.ts`, and the 3-area cockpit + Settings overlay in `render.ts`.

- [ ] **Step 4: Run test to verify pass**

Run: `npm --prefix desktop test -- tui-render.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add desktop/cli/tui/braille.ts desktop/cli/tui/logo.ts desktop/cli/tui/render.ts desktop/tests/tui-render.test.ts
git commit -m "feat: add pure ANSI Telemetry Cockpit TUI renderer with Braille graph and Foxback logo"
```

---

### Task 5: Interactive TUI Controller, Clipboard Helper & CLI Commands

**Files:**
- Create: `desktop/cli/clipboard.ts`
- Create: `desktop/cli/tui/app.ts`
- Modify: `desktop/cli/foxback.ts`
- Test: `desktop/tests/cli-commands.test.ts`

**Interfaces:**
- Consumes: `renderCockpit`, `TuiUiState` (Task 4); `enableAutostart`, `disableAutostart`, `getAutostartStatus`, `markIntentionalStop`, `clearIntentionalStop`, `runSupervisorLoop` (Task 3); `sendTestNotification` (`notify.ts`); `buildRescuePrompt` (`prompt-builder.ts`).
- Produces:
  - `copyToClipboard(text: string): { ok: boolean; error?: string }` in `desktop/cli/clipboard.ts`
  - `runInteractiveTui(daemonUrl: string): Promise<void>` in `desktop/cli/tui/app.ts`
  - CLI commands in `desktop/cli/foxback.ts`: `foxback` (default TUI), `start`, `rescue`, `autostart [on|off|status]`, `test-alert`, `status`, `stop`, `restart`, `--foreground`, `--supervisor`.

- [ ] **Step 1: Write failing tests in `desktop/tests/cli-commands.test.ts`**

Add tests asserting:
1. Selecting target session for `foxback rescue` prefers a live red-flagged session, falls back to a red-flagged session within 30 minutes, and returns `null` when none exist.
2. `foxback` CLI arg parser routes `undefined` → TUI, `start` → background daemon, `rescue` → clipboard copy, `autostart on|off|status` → autostart handler, `test-alert` → test notification, `stop` → marks intentional stop + shuts down daemon, and rejects removed `open` with usage help.

- [ ] **Step 2: Run test to verify failure**

Run: `npm --prefix desktop test -- cli-commands.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `clipboard.ts`, `tui/app.ts`, and update `foxback.ts`**

- Implement `clipboard.ts` (`clip.exe` / PowerShell `Set-Clipboard` on Windows, `pbcopy` on macOS, `wl-copy`/`xclip`/`xsel` on Linux).
- Implement `tui/app.ts` using alternate screen (`\x1b[?1049h` / `\x1b[?1049l`), raw-mode stdin keys (`↑`/`↓`, `r`, `h`, `m`, `c`, `d`, `s`, `p`, `q`/`Ctrl+C`), `SIGWINCH`/resize handling, SSE subscription to `/api/events`, and Settings overlay editing (`POST /api/settings`, `autostart` toggle).
- Update `foxback.ts` so `foxback` opens TUI (starting daemon via supervisor on Windows / detached on macOS & Linux), `foxback stop` sets `~/.foxback/stopped` + calls `/api/shutdown` (and unloads macOS/Linux service if active), `foxback start` clears `~/.foxback/stopped`, and adds `rescue`, `autostart`, `test-alert`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npm --prefix desktop test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add desktop/cli/clipboard.ts desktop/cli/tui/app.ts desktop/cli/foxback.ts desktop/tests/cli-commands.test.ts
git commit -m "feat: wire interactive TUI controller, clipboard rescue, autostart, and test-alert CLI"
```

---

### Task 6: Remove Local React/Vite Web Dashboard, Clean Dependencies & Sync Docs

**Files:**
- Delete: `desktop/src/ui/` (entire directory), `desktop/index.html`, `desktop/vite.config.ts`, `desktop/dist/`, `desktop/src/core/export/meltdown-card.ts`
- Modify: `desktop/package.json`, `desktop/tsconfig.json`, `desktop/tsconfig.cli.json`
- Modify: `docs/design.md`, `docs/v1-spec.md`, `AGENTS.md`, `README.md`
- Modify: `desktop/tests/rescue-export.test.ts` (if it imports `meltdown-card.ts`, remove only that obsolete Canvas test)

**Interfaces:**
- Consumes: Final CLI & TUI from Tasks 1–5.
- Produces: Clean terminal-only package (`npm run build`, `npm run typecheck`, `npm test` all green with zero React/Vite/Electron dependencies).

- [ ] **Step 1: Delete web UI files and update `desktop/package.json` & `tsconfig*.json`**

- Remove `desktop/src/ui/`, `desktop/index.html`, `desktop/vite.config.ts`, `desktop/dist/`, `desktop/src/core/export/meltdown-card.ts`.
- Remove `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom` from `desktop/package.json`, run `npm --prefix desktop install` to update `package-lock.json`, and simplify scripts (`build: "tsc -p tsconfig.cli.json"`, `typecheck: "tsc -p tsconfig.cli.json --noEmit"`).

- [ ] **Step 2: Sync `docs/design.md`, `docs/v1-spec.md`, `AGENTS.md`, and `README.md`**

- Update docs to describe the terminal-native Telemetry Cockpit, `foxback` / `start` / `rescue` / `autostart` / `test-alert` / `stop`, anti-false-positive rules, dollar cap OFF by default, and remove the stale Electron reference in `AGENTS.md`.

- [ ] **Step 3: Run full verification suite**

Run:
- `npm --prefix desktop run typecheck`
- `npm --prefix desktop run build`
- `npm --prefix desktop test`
- `node desktop/dist-cli/cli/foxback.js --help`

Expected: All commands exit `0`, all Vitest tests pass, zero TypeScript errors, zero React/Vite/Electron dependencies remain.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: remove local web dashboard and sync docs for terminal-native Foxback"
```
