import { describe, it, expect } from 'vitest';
import { renderBrailleChart, renderMemoryBar, renderActivityStrip } from '../cli/tui/braille';
import { findAdjacentFlagStep, renderCockpit, stripAnsi, TuiUiState } from '../cli/tui/render';
import { PERSIMMON_HAZE_STOPS, renderSplashScreen, samplePersimmonHazePixel } from '../cli/tui/splash';
import { DEFAULT_SETTINGS, FoxbackStateSnapshot, Session } from '../src/core/types';
import { analyzeSession } from '../src/core/analyzer/registry';

function makeFlaggedSession(): Session {
  const now = new Date().toISOString();
  const base: Session = {
    id: 'sess-loop',
    agentId: 'claude',
    agentLabel: 'Claude Code',
    workspaceName: 'stripe-db',
    sourcePath: '/tmp/stripe.jsonl',
    startedAt: now,
    updatedAt: now,
    isLive: true,
    steps: [
      {
        index: 0,
        timestamp: now,
        kind: 'command',
        toolName: 'Bash',
        command: 'npm test',
        exitCode: 1,
        stderr: 'FAIL src/auth.test.ts\nExpected 200, received 401',
        fileChanges: [],
        messages: [],
        inputTokens: 12000,
        cacheReadTokens: 0,
        outputTokens: 600,
        costUsd: 0.35,
        contextPercent: 72,
        durationMs: 2000,
        flags: []
      },
      {
        index: 1,
        timestamp: now,
        kind: 'command',
        toolName: 'Bash',
        command: 'npm test',
        exitCode: 1,
        stderr: 'FAIL src/auth.test.ts\nExpected 200, received 401',
        fileChanges: [],
        messages: [],
        inputTokens: 14000,
        cacheReadTokens: 0,
        outputTokens: 600,
        costUsd: 0.42,
        contextPercent: 75,
        durationMs: 2000,
        flags: []
      },
      {
        index: 2,
        timestamp: now,
        kind: 'command',
        toolName: 'Bash',
        command: 'npm test',
        exitCode: 1,
        stderr: 'FAIL src/auth.test.ts\nExpected 200, received 401',
        fileChanges: [],
        messages: [],
        inputTokens: 16000,
        cacheReadTokens: 0,
        outputTokens: 600,
        costUsd: 0.65,
        contextPercent: 78,
        durationMs: 2000,
        flags: []
      }
    ],
    flags: [],
    totalCostUsd: 1.42,
    totalTokens: 43800,
    wastedCostUsd: 0,
    wastedSteps: 0,
    wastedDurationMs: 0,
    peakContextPercent: 78,
    fileHeat: {}
  };
  return analyzeSession(base, DEFAULT_SETTINGS.alerts);
}

function makeHealthySession(): Session {
  const now = new Date().toISOString();
  return analyzeSession(
    {
      id: 'sess-ok',
      agentId: 'antigravity',
      agentLabel: 'Antigravity',
      workspaceName: 'api-clean',
      sourcePath: '/tmp/api.jsonl',
      startedAt: now,
      updatedAt: now,
      isLive: true,
      steps: [
        {
          index: 0,
          timestamp: now,
          kind: 'edit',
          toolName: 'Edit',
          fileChanges: [{ path: 'src/routes.ts', linesAdded: 12, linesRemoved: 4 }],
          messages: [],
          inputTokens: 4000,
          cacheReadTokens: 0,
          outputTokens: 300,
          costUsd: 0.12,
          contextPercent: 31,
          durationMs: 1200,
          flags: []
        }
      ],
      flags: [],
      totalCostUsd: 0.12,
      totalTokens: 4300,
      wastedCostUsd: 0,
      wastedSteps: 0,
      wastedDurationMs: 0,
      peakContextPercent: 31,
      fileHeat: {}
    },
    DEFAULT_SETTINGS.alerts
  );
}

const baseUi: TuiUiState = {
  selectedIndex: 0,
  settingsOpen: false,
  settingsCursor: 0,
  showDemo: false,
  autostartEnabled: false,
  toast: null
};

describe('pure ANSI Telemetry Cockpit TUI renderer', () => {
  it('renders Braille dot charts, memory gauges, and half-block activity strips', () => {
    const rows = renderBrailleChart([0, 0.1, 0.4, 0.8], 20, 3);
    expect(rows).toHaveLength(3);
    const joined = stripAnsi(rows.join(''));
    expect(/[\u2800-\u28ff]/.test(joined)).toBe(true);

    const mem = stripAnsi(renderMemoryBar(78, 10));
    expect(mem).toContain('■');
    expect(mem).toContain('□');

    const strip = stripAnsi(renderActivityStrip([0.2, 0.8, 0.3, 0.9, 0.2, 0.9], 6, true));
    expect(strip.length).toBe(6);
  });

  it('renders the Watermark Zen Alert view with centered Braille Foxback mascot, zero boxes, proof, and Rescue actions', () => {
    const snap: FoxbackStateSnapshot = {
      sessions: [makeFlaggedSession(), makeHealthySession()],
      settings: DEFAULT_SETTINGS,
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    const frame = renderCockpit(snap, baseUi, 108, 30);
    const plain = stripAnsi(frame);

    expect(plain).toContain('foxback');
    expect(plain).toContain('watching');
    expect(plain).toContain('AGENTS');
    expect(plain).toContain('BURN');
    expect(plain).toContain('ALERT');
    expect(plain).toContain('Claude Code');
    expect(plain).toContain('stripe-db');
    expect(plain).toContain('Expected 200, received 401');
    expect(plain).toContain('Copy Rescue Prompt');
    expect(plain).toContain('Fresh Handoff');
    expect(plain).toContain('Mute session');
    // Real Braille mascot present, zero closed hand-coded boxes, zero emojis
    expect(/[\u2800-\u28ff]/.test(plain)).toBe(true);
    expect(plain).not.toContain('╭');
    expect(plain).not.toContain('╰');
    expect(/\p{Extended_Pictographic}/u.test(plain)).toBe(false);
  });

  it('renders the calm ALL CLEAR view when the selected agent is healthy', () => {
    const snap: FoxbackStateSnapshot = {
      sessions: [makeHealthySession()],
      settings: DEFAULT_SETTINGS,
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    const plain = stripAnsi(renderCockpit(snap, baseUi, 100, 26));
    expect(plain).toContain('ALL CLEAR');
    expect(plain).toContain('Running smoothly');
  });

  it('stacks panels cleanly on narrow terminals (< 90 cols) without exceeding terminal width', () => {
    const snap: FoxbackStateSnapshot = {
      sessions: [makeFlaggedSession()],
      settings: DEFAULT_SETTINGS,
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    const plain = stripAnsi(renderCockpit(snap, baseUi, 76, 30));
    const lines = plain.split('\n');
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(76);
    }
    expect(plain).toContain('AGENTS');
    expect(plain).toContain('ALERT');
    expect(/[\u2800-\u28ff]/.test(plain)).toBe(true);
  });

  it('renders the in-terminal Settings overlay showing Auto-start, Pop-ups, and Dollar Cap OFF by default', () => {
    const snap: FoxbackStateSnapshot = {
      sessions: [makeHealthySession()],
      settings: DEFAULT_SETTINGS,
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    const plain = stripAnsi(renderCockpit(snap, { ...baseUi, settingsOpen: true }, 100, 28));
    expect(plain).toContain('Settings');
    expect(plain).toContain('Auto-start on Login');
    expect(plain).toContain('OS Pop-ups');
    expect(plain).toContain('Dollar Cap');
    expect(plain).toContain('OFF');
  });

  it('clips long workspace names in Token Burn title on narrow terminals and scales healthy Braille chart against Y-axis max', () => {
    const longWs = makeHealthySession();
    longWs.workspaceName = 'super-extremely-long-monorepo-workspace-name-that-would-overflow-narrow-box';
    longWs.steps[0].costUsd = 0.05;
    longWs.totalCostUsd = 0.05;

    const snap: FoxbackStateSnapshot = {
      sessions: [longWs],
      settings: DEFAULT_SETTINGS,
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    const frame = renderCockpit(snap, baseUi, 60, 28);
    const plain = stripAnsi(frame);
    for (const line of plain.split('\n')) {
      expect(line.length).toBeLessThanOrEqual(60);
    }
    // $0.05 step against $0.40 Y-axis scale must stay green, never red (\x1b[38;2;247;118;142m)
    const chartRows = renderBrailleChart([0.05], 10, 3, 0.4);
    expect(chartRows.join('')).not.toContain('38;2;247;118;142m');
  });

  it('renders the Step-by-step Meltdown Inspector overlay with step list, flag explanation, and stderr detail', () => {
    const flagged = makeFlaggedSession();
    const snap: FoxbackStateSnapshot = {
      sessions: [flagged],
      settings: DEFAULT_SETTINGS,
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    const plain = stripAnsi(
      renderCockpit(snap, { ...baseUi, inspectorOpen: true, inspectorCursor: 2 }, 104, 30)
    );
    expect(plain).toContain('Steps · stripe-db (Claude Code)');
    expect(plain).toContain('STEP 3');
    expect(plain).toContain('$ npm test');
    expect(plain).toContain('Expected 200, received 401');
    expect(plain).toContain('n/p problem');
    expect(plain).toContain('u undo');
    expect(plain).toContain('e export');
    for (const line of plain.split('\n')) {
      expect(line.length).toBeLessThanOrEqual(104);
    }
  });

  it('renders the 1-line steer note input bar and Copy Git Undo action when edited files exist', () => {
    const flagged = makeFlaggedSession();
    flagged.steps[2].fileChanges = [{ path: 'src/auth.ts', linesAdded: 2, linesRemoved: 45 }];
    const snap: FoxbackStateSnapshot = {
      sessions: [flagged],
      settings: DEFAULT_SETTINGS,
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    const plain = stripAnsi(
      renderCockpit(
        snap,
        { ...baseUi, steerPrompt: { mode: 'nudge', stepIndex: 2, text: 'use SQLite' } },
        108,
        30
      )
    );
    expect(plain).toContain('Copy Git Undo (1 file)');
    expect(plain).toContain('Rescue note: use SQLite');
    expect(plain).toContain('↵ copy');
    for (const line of plain.split('\n')) {
      expect(line.length).toBeLessThanOrEqual(108);
    }
  });

  it('jumps cleanly to next and previous flagged steps with wrap-around', () => {
    const flagged = makeFlaggedSession();
    // Place flags on step 0 and step 2 (leaving step 1 clean) to verify multi-flag jump + wrap-around
    const sampleFlag = flagged.flags[0];
    flagged.steps[0].flags = [sampleFlag];
    flagged.steps[1].flags = [];
    flagged.steps[2].flags = [sampleFlag];

    expect(findAdjacentFlagStep(flagged, 0, 1)).toBe(2);
    expect(findAdjacentFlagStep(flagged, 1, 1)).toBe(2);
    expect(findAdjacentFlagStep(flagged, 2, 1)).toBe(0); // wraps forward
    expect(findAdjacentFlagStep(flagged, 2, -1)).toBe(0);
    expect(findAdjacentFlagStep(flagged, 0, -1)).toBe(2); // wraps backward

    const healthy = makeHealthySession();
    expect(findAdjacentFlagStep(healthy, 0, 1)).toBeNull();
    expect(findAdjacentFlagStep(healthy, 0, -1)).toBeNull();
  });

  it('renders the Persimmon Haze Bayer-dithered launch splash screen with zero buttons and crisp bounds', () => {
    const snap: FoxbackStateSnapshot = {
      sessions: [makeHealthySession()],
      settings: structuredClone(DEFAULT_SETTINGS),
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    // Exact Persimmon Haze top and bottom stops
    expect(samplePersimmonHazePixel(0, 0, 80)).toEqual(PERSIMMON_HAZE_STOPS[0].rgb);
    expect(samplePersimmonHazePixel(7, 79, 80)).toEqual(PERSIMMON_HAZE_STOPS[4].rgb);

    // Authentic 8x8 Bayer dither selects strictly between adjacent palette stops (preserving texture)
    const midColors = new Set<string>();
    for (let x = 0; x < 8; x++) {
      midColors.add(samplePersimmonHazePixel(x, 10, 80).join(','));
    }
    expect(midColors.size).toBe(2);
    expect(midColors.has(PERSIMMON_HAZE_STOPS[0].rgb.join(','))).toBe(true);
    expect(midColors.has(PERSIMMON_HAZE_STOPS[1].rgb.join(','))).toBe(true);

    const ansi0 = renderSplashScreen(snap, 120, 36, 0);
    const ansi8 = renderSplashScreen(snap, 120, 36, 8);
    // Steady crisp ink with zero color shimmer running through "Foxback"
    expect(ansi0).toEqual(ansi8);

    const plain = stripAnsi(ansi0);
    const lines = plain.split('\n');
    expect(lines.length).toBe(36);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(120);
    }
    // Fine Braille micro-dot Bayer background + crisp 2x2 quadrant blocks for fox & wordmark
    expect(/[\u2800-\u28ff]/.test(plain)).toBe(true);
    expect(/[\u2580-\u259f]/.test(plain)).toBe(true);
    expect(plain).toContain('Click any key to continue');
    expect(plain).toContain('Watching');
    expect(plain).toContain('Claude Code · Codex · Antigravity');
    expect(plain).toContain('v1.0');
    // Zero button/pill chrome
    expect(plain).not.toContain('╭');
    expect(plain).not.toContain('╰');

    // Compact terminal fallback stays within bounds too
    const compactPlain = stripAnsi(renderSplashScreen(snap, 50, 18, 0));
    const compactLines = compactPlain.split('\n');
    expect(compactLines.length).toBe(18);
    for (const line of compactLines) {
      expect(line.length).toBeLessThanOrEqual(50);
    }
    expect(compactPlain).toContain('Click any key to continue');
    expect(compactPlain).toContain('v1.0');
  });

  it('displays the human-readable chat title instead of raw agy-UUID workspace names across TUI views', () => {
    const agySession = makeHealthySession();
    agySession.workspaceName = 'agy-8c0e49e5';
    agySession.title = 'Fix Foxback terminal chat names';

    const snap: FoxbackStateSnapshot = {
      sessions: [agySession],
      settings: DEFAULT_SETTINGS,
      paused: false,
      mutedSessionIds: [],
      dismissedSessionIds: [],
      homeDir: '/home/dev'
    };

    // Wide layout: AGENTS rail + ALL CLEAR header
    const widePlain = stripAnsi(renderCockpit(snap, baseUi, 110, 28));
    expect(widePlain).toContain('Fix Foxback');
    expect(widePlain).not.toContain('agy-8c0e49e5');

    // Narrow layout: compact agent row
    const narrowPlain = stripAnsi(renderCockpit(snap, baseUi, 72, 28));
    expect(narrowPlain).toContain('Fix Foxback terminal chat names');
    expect(narrowPlain).not.toContain('agy-8c0e49e5');

    // Step Inspector header
    const inspectorPlain = stripAnsi(
      renderCockpit(snap, { ...baseUi, inspectorOpen: true, inspectorCursor: 0 }, 104, 28)
    );
    expect(inspectorPlain).toContain('Steps · Fix Foxback terminal chat names (Antigravity)');
    expect(inspectorPlain).not.toContain('agy-8c0e49e5');
  });
});
