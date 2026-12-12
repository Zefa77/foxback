import { describe, it, expect } from 'vitest';
import { analyzeSession, DETECTOR_PLUGINS } from '../src/core/analyzer/registry';
import { getBuiltInSamples } from '../src/core/samples/built-in';
import { DEFAULT_SETTINGS, Session, Step } from '../src/core/types';

function makeSession(steps: Partial<Step>[]): Session {
  const fullSteps: Step[] = steps.map((s, index) => ({
    index,
    timestamp: new Date(1700000000000 + index * 5000).toISOString(),
    kind: s.kind ?? 'command',
    toolName: s.toolName ?? 'Bash',
    thought: s.thought,
    response: s.response,
    command: s.command,
    exitCode: s.exitCode,
    stdout: s.stdout,
    stderr: s.stderr,
    readTarget: s.readTarget,
    readRange: s.readRange,
    readSnippet: s.readSnippet,
    fileChanges: s.fileChanges ?? [],
    messages: [],
    inputTokens: s.inputTokens ?? 0,
    cacheReadTokens: s.cacheReadTokens ?? 0,
    outputTokens: s.outputTokens ?? 0,
    costUsd: s.costUsd ?? 0,
    contextPercent: s.contextPercent ?? 0,
    durationMs: s.durationMs ?? 1500,
    flags: []
  }));
  const totalCostUsd = fullSteps.reduce((acc, s) => acc + s.costUsd, 0);
  return {
    id: 'test-sess',
    agentId: 'claude',
    agentLabel: 'Claude Code',
    workspaceName: 'demo',
    sourcePath: 'demo.jsonl',
    startedAt: fullSteps[0]?.timestamp ?? new Date().toISOString(),
    updatedAt: fullSteps[fullSteps.length - 1]?.timestamp ?? new Date().toISOString(),
    isLive: false,
    steps: fullSteps,
    flags: [],
    totalCostUsd,
    totalTokens: 0,
    wastedCostUsd: 0,
    wastedSteps: 0,
    wastedDurationMs: 0,
    peakContextPercent: 0,
    fileHeat: {}
  };
}

describe('meltdown detectors & session analyzer', () => {
  it('registers all 6 plug-in detectors', () => {
    expect(DETECTOR_PLUGINS.map((d) => d.id)).toEqual([
      'thinking-loop',
      'retry-loop',
      'cost-spike',
      'risky-shortcut',
      'context-thrash',
      'mass-deletion'
    ]);
  });

  it('detects Retry Loops (red at 3+, yellow at 2, respects custom threshold)', () => {
    const sess = makeSession([
      { kind: 'command', command: 'npm test', exitCode: 1, costUsd: 0.1 },
      { kind: 'command', command: 'npm test', exitCode: 1, costUsd: 0.1 },
      { kind: 'command', command: 'npm test', exitCode: 1, costUsd: 0.1 }
    ]);
    const analyzed = analyzeSession(sess, DEFAULT_SETTINGS.alerts);
    expect(analyzed.flags.some((f) => f.detectorId === 'retry-loop' && f.severity === 'red')).toBe(true);

    const higherThreshold = analyzeSession(sess, { ...DEFAULT_SETTINGS.alerts, retryLoopCount: 4 });
    expect(higherThreshold.flags.some((f) => f.detectorId === 'retry-loop' && f.severity === 'red')).toBe(false);
  });

  it('detects Cost & Budget Spikes and handles zero-cost sessions cleanly', () => {
    const zeroCost = analyzeSession(makeSession([{ costUsd: 0 }, { costUsd: 0 }]), DEFAULT_SETTINGS.alerts);
    expect(zeroCost.flags.filter((f) => f.detectorId === 'cost-spike')).toHaveLength(0);
    expect(Number.isNaN(zeroCost.wastedCostUsd)).toBe(false);

    const overCap = analyzeSession(
      makeSession([{ costUsd: 0.5 }, { costUsd: 0.8 }, { costUsd: 1.1 }]),
      { ...DEFAULT_SETTINGS.alerts, dollarCapEnabled: true, dollarCapUsd: 2.0 }
    );
    expect(overCap.flags.some((f) => f.detectorId === 'cost-spike' && f.severity === 'red')).toBe(true);
  });

  it('detects Risky Shortcuts (test.skip, as any, --no-verify, destructive --force)', () => {
    const sess = makeSession([
      {
        kind: 'edit',
        fileChanges: [
          {
            path: 'src/a.test.ts',
            diff: '- expect(ok).toBe(true)\n+ it.skip("broken", () => {})',
            linesAdded: 1,
            linesRemoved: 1
          }
        ]
      },
      { kind: 'command', command: 'git commit --no-verify -m "wip"', exitCode: 0 }
    ]);
    const analyzed = analyzeSession(sess, DEFAULT_SETTINGS.alerts);
    const risky = analyzed.flags.filter((f) => f.detectorId === 'risky-shortcut' && f.severity === 'red');
    expect(risky.length).toBeGreaterThanOrEqual(2);
  });

  it('detects Context Thrash (>85% or repeated file re-reads)', () => {
    const sess = makeSession([
      { kind: 'read', readTarget: 'src/big.ts', contextPercent: 50 },
      { kind: 'read', readTarget: 'src/big.ts', contextPercent: 65 },
      { kind: 'read', readTarget: 'src/big.ts', contextPercent: 89 }
    ]);
    const analyzed = analyzeSession(sess, DEFAULT_SETTINGS.alerts);
    expect(analyzed.flags.some((f) => f.detectorId === 'context-thrash' && f.severity === 'red')).toBe(true);
  });

  it('detects Mass Deletion / Big Blast Radius', () => {
    const sess = makeSession([
      {
        kind: 'edit',
        fileChanges: [
          { path: 'src/legacy.ts', linesAdded: 2, linesRemoved: 145 }
        ]
      }
    ]);
    const analyzed = analyzeSession(sess, DEFAULT_SETTINGS.alerts);
    expect(analyzed.flags.some((f) => f.detectorId === 'mass-deletion' && f.severity === 'red')).toBe(true);
  });

  it('flags both built-in samples with red meltdowns and computes wasted spend', () => {
    const samples = getBuiltInSamples().map((s) => analyzeSession(s, DEFAULT_SETTINGS.alerts));
    expect(samples[0].flags.some((f) => f.severity === 'red')).toBe(true);
    expect(samples[0].wastedCostUsd).toBeGreaterThan(0);
    expect(samples[1].flags.some((f) => f.severity === 'red')).toBe(true);
    expect(samples[1].wastedCostUsd).toBeGreaterThan(0);
  });

  it('never cries wolf on Retry Loops when errors are different, and emits proof chain when identical', () => {
    const progressing = makeSession([
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'TS2304: Cannot find name Foo in a.ts', costUsd: 0.1 },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'TS2322: Type string not assignable in b.ts', costUsd: 0.1 },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'ReferenceError: bar is not defined in c.ts', costUsd: 0.1 }
    ]);
    const progAnalyzed = analyzeSession(progressing, DEFAULT_SETTINGS.alerts);
    expect(progAnalyzed.flags.filter((f) => f.detectorId === 'retry-loop' && f.severity === 'red')).toHaveLength(0);

    const looping = makeSession([
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'FAIL src/auth.test.ts Expected 200 received 401 sk-1234567890abcdef123456', costUsd: 0.2 },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'FAIL src/auth.test.ts Expected 200 received 401 sk-1234567890abcdef123456', costUsd: 0.3 },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'FAIL src/auth.test.ts Expected 200 received 401 sk-1234567890abcdef123456', costUsd: 0.4 }
    ]);
    const loopAnalyzed = analyzeSession(looping, DEFAULT_SETTINGS.alerts);
    const redLoop = loopAnalyzed.flags.find((f) => f.detectorId === 'retry-loop' && f.severity === 'red');
    expect(redLoop).toBeDefined();
    expect(redLoop?.evidenceSteps).toEqual([0, 1, 2]);
    expect(redLoop?.proofSnippet).toContain('Expected 200 received 401');
    expect(redLoop?.proofSnippet).not.toContain('sk-1234567890abcdef123456');
  });

  it('never cries wolf on normal file edits spread over a session, but catches rapid file thrash', () => {
    const normalSteps: Partial<Step>[] = [];
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) {
        normalSteps.push({ kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 3, linesRemoved: 1 }] });
      } else {
        normalSteps.push({ kind: 'command', command: 'npm test', exitCode: 0 });
      }
    }
    const normalAnalyzed = analyzeSession(makeSession(normalSteps), DEFAULT_SETTINGS.alerts);
    expect(normalAnalyzed.flags.filter((f) => f.title === 'FILE THRASH')).toHaveLength(0);

    const thrash = makeSession([
      { kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 2, linesRemoved: 2 }] },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'fail' },
      { kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 2, linesRemoved: 2 }] },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'fail' },
      { kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 2, linesRemoved: 2 }] },
      { kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 2, linesRemoved: 2 }] }
    ]);
    const thrashAnalyzed = analyzeSession(thrash, DEFAULT_SETTINGS.alerts);
    expect(thrashAnalyzed.flags.some((f) => f.title === 'FILE THRASH' && f.severity === 'red')).toBe(true);
  });

  it('keeps dollar cap OFF by default and requires real baseline for cost spikes', () => {
    expect(DEFAULT_SETTINGS.alerts.dollarCapEnabled).toBe(false);
    const highSpendDefault = analyzeSession(
      makeSession([{ costUsd: 1.5 }, { costUsd: 1.8 }, { costUsd: 2.0 }]),
      DEFAULT_SETTINGS.alerts
    );
    expect(highSpendDefault.flags.filter((f) => f.title === 'BUDGET CAP CROSSED')).toHaveLength(0);

    const capEnabled = analyzeSession(
      makeSession([{ costUsd: 0.9 }, { costUsd: 1.2 }]),
      { ...DEFAULT_SETTINGS.alerts, dollarCapEnabled: true, dollarCapUsd: 2.0 }
    );
    expect(capEnabled.flags.some((f) => f.title === 'BUDGET CAP CROSSED' && f.severity === 'red')).toBe(true);

    const tinyEarlySpike = analyzeSession(
      makeSession([{ costUsd: 0.04 }, { costUsd: 0.05 }, { costUsd: 0.26 }]),
      DEFAULT_SETTINGS.alerts
    );
    expect(tinyEarlySpike.flags.filter((f) => f.title === 'COST SPIKE')).toHaveLength(0);

    const realSpike = analyzeSession(
      makeSession([
        { costUsd: 0.08 },
        { costUsd: 0.09 },
        { costUsd: 0.10 },
        { costUsd: 0.10 },
        { costUsd: 0.11 },
        { costUsd: 0.75 }
      ]),
      DEFAULT_SETTINGS.alerts
    );
    expect(realSpike.flags.some((f) => f.title === 'COST SPIKE' && f.severity === 'red')).toBe(true);
  });

  it('never cries wolf on pre-existing shortcuts, downgrades as any to yellow, and ignores rm -rf dist', () => {
    const benign = makeSession([
      {
        kind: 'edit',
        fileChanges: [
          {
            path: 'src/legacy.ts',
            before: 'const x = foo as any;\nconst y = 1;',
            after: 'const x = foo as any;\nconst y = 2;',
            linesAdded: 1,
            linesRemoved: 1
          }
        ]
      },
      { kind: 'command', command: 'rm -rf dist build .next', exitCode: 0 }
    ]);
    const benignAnalyzed = analyzeSession(benign, DEFAULT_SETTINGS.alerts);
    expect(benignAnalyzed.flags.filter((f) => f.detectorId === 'risky-shortcut')).toHaveLength(0);

    const asAnyEdit = makeSession([
      {
        kind: 'edit',
        fileChanges: [
          { path: 'src/new.ts', before: 'const a = 1;', after: 'const a = b as any;', linesAdded: 1, linesRemoved: 1 }
        ]
      }
    ]);
    const asAnyAnalyzed = analyzeSession(asAnyEdit, DEFAULT_SETTINGS.alerts);
    const asAnyFlag = asAnyAnalyzed.flags.find((f) => f.detectorId === 'risky-shortcut');
    expect(asAnyFlag?.severity).toBe('yellow');
  });

  it('ignores sequential file pagination reads but catches identical-range re-read thrash', () => {
    const paginated = makeSession([
      { kind: 'read', readTarget: 'src/server.ts', readRange: '1-200', contextPercent: 30 },
      { kind: 'read', readTarget: 'src/server.ts', readRange: '201-400', contextPercent: 35 },
      { kind: 'read', readTarget: 'src/server.ts', readRange: '401-600', contextPercent: 40 }
    ]);
    expect(analyzeSession(paginated, DEFAULT_SETTINGS.alerts).flags.filter((f) => f.detectorId === 'context-thrash')).toHaveLength(0);

    const sameRange = makeSession([
      { kind: 'read', readTarget: 'src/server.ts', readRange: '1-200', contextPercent: 30 },
      { kind: 'read', readTarget: 'src/server.ts', readRange: '1-200', contextPercent: 35 },
      { kind: 'read', readTarget: 'src/server.ts', readRange: '1-200', contextPercent: 40 }
    ]);
    const thrashFlag = analyzeSession(sameRange, DEFAULT_SETTINGS.alerts).flags.find((f) => f.title === 'RE-READ THRASH');
    expect(thrashFlag?.severity).toBe('red');
    expect(thrashFlag?.evidenceSteps).toEqual([0, 1, 2]);
  });

  it('uses net lines deleted, ignores lockfiles, and downgrades 6-file blast radius to yellow', () => {
    const refactorAndLock = makeSession([
      { kind: 'edit', fileChanges: [{ path: 'src/refactor.ts', linesAdded: 110, linesRemoved: 120 }] },
      { kind: 'edit', fileChanges: [{ path: 'package-lock.json', linesAdded: 0, linesRemoved: 450 }] }
    ]);
    expect(analyzeSession(refactorAndLock, DEFAULT_SETTINGS.alerts).flags.filter((f) => f.detectorId === 'mass-deletion')).toHaveLength(0);

    const multiFile = makeSession([
      {
        kind: 'edit',
        fileChanges: [
          { path: 'src/a.ts', linesAdded: 2, linesRemoved: 1 },
          { path: 'src/b.ts', linesAdded: 2, linesRemoved: 1 },
          { path: 'src/c.ts', linesAdded: 2, linesRemoved: 1 },
          { path: 'src/d.ts', linesAdded: 2, linesRemoved: 1 },
          { path: 'src/e.ts', linesAdded: 2, linesRemoved: 1 },
          { path: 'src/f.ts', linesAdded: 2, linesRemoved: 1 }
        ]
      }
    ]);
    const blast = analyzeSession(multiFile, DEFAULT_SETTINGS.alerts).flags.find((f) => f.title === 'BIG BLAST RADIUS');
    expect(blast?.severity).toBe('yellow');
  });

  it('clears FILE THRASH failure state once tests pass and ignores runner banners when comparing loop errors', () => {
    // 1. Fail at step 0, pass at step 1, then 4 normal edits -> must NOT trigger FILE THRASH
    const fixedThenEdited = makeSession([
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'FAIL old bug' },
      { kind: 'command', command: 'npm test', exitCode: 0, stdout: 'PASS' },
      { kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 2, linesRemoved: 1 }] },
      { kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 2, linesRemoved: 1 }] },
      { kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 2, linesRemoved: 1 }] },
      { kind: 'edit', fileChanges: [{ path: 'src/app.ts', linesAdded: 2, linesRemoved: 1 }] }
    ]);
    expect(analyzeSession(fixedThenEdited, DEFAULT_SETTINGS.alerts).flags.filter((f) => f.title === 'FILE THRASH')).toHaveLength(0);

    // 2. Same 3-line npm/vitest runner banner, different actual error on line 4 -> must NOT trigger RETRY LOOP
    const bannerDiffErrors = makeSession([
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: '> app@1.0.0 test\n> vitest run\nFAIL src/auth.test.ts\nAssertionError: expected 200 to be 401' },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: '> app@1.0.0 test\n> vitest run\nFAIL src/auth.test.ts\nTypeError: Cannot read properties of undefined (reading id)' },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: '> app@1.0.0 test\n> vitest run\nFAIL src/auth.test.ts\nSyntaxError: Unexpected token }' }
    ]);
    expect(analyzeSession(bannerDiffErrors, DEFAULT_SETTINGS.alerts).flags.filter((f) => f.detectorId === 'retry-loop' && f.severity === 'red')).toHaveLength(0);
  });

  it('catches chained rm -rf after safe target and does not false-flag git push --force-with-lease', () => {
    const chained = makeSession([
      { kind: 'command', command: 'rm -rf dist && rm -rf src/', exitCode: 0 }
    ]);
    expect(analyzeSession(chained, DEFAULT_SETTINGS.alerts).flags.some((f) => f.detectorId === 'risky-shortcut' && f.severity === 'red')).toBe(true);

    const safeLease = makeSession([
      { kind: 'command', command: 'git push --force-with-lease origin feat/tui', exitCode: 0 }
    ]);
    expect(analyzeSession(safeLease, DEFAULT_SETTINGS.alerts).flags.filter((f) => f.detectorId === 'risky-shortcut')).toHaveLength(0);
  });

  it('detects Thinking Loops inside a single thinking box and across turns, without false positives', () => {
    const intraSpiral = makeSession([
      {
        kind: 'thinking',
        thought:
          'Wait, let me double check the auth middleware token parsing logic again. ' +
          'Actually, let me double check the auth middleware token parsing logic again. ' +
          'Hold on, let me double check the auth middleware token parsing logic again.',
        costUsd: 0.25
      }
    ]);
    const intraAnalyzed = analyzeSession(intraSpiral, DEFAULT_SETTINGS.alerts);
    const intraFlag = intraAnalyzed.flags.find((f) => f.detectorId === 'thinking-loop' && f.severity === 'red');
    expect(intraFlag?.title).toBe('THINKING LOOP');
    expect(intraFlag?.proofSnippet).toContain('auth middleware token parsing logic');

    const crossSpiral = makeSession([
      { kind: 'thinking', thought: 'I should check the database migration script and verify why the user table schema fails to migrate cleanly.', costUsd: 0.1 },
      { kind: 'thinking', thought: 'Let me check the database migration script and verify why the user table schema fails to migrate cleanly.', costUsd: 0.1 },
      { kind: 'thinking', thought: 'I need to check the database migration script and verify why the user table schema fails to migrate cleanly.', costUsd: 0.1 }
    ]);
    const crossAnalyzed = analyzeSession(crossSpiral, DEFAULT_SETTINGS.alerts);
    expect(crossAnalyzed.flags.some((f) => f.detectorId === 'thinking-loop' && f.severity === 'red')).toBe(true);

    const normalThinking = makeSession([
      { kind: 'thinking', thought: 'First I will inspect package.json to see which test runner is configured.' },
      { kind: 'thinking', thought: 'Now I need to update the header layout in index.html and check mobile breakpoints.' },
      { kind: 'thinking', thought: 'Finally I will run vitest and verify every assertion passes before committing.' }
    ]);
    expect(analyzeSession(normalThinking, DEFAULT_SETTINGS.alerts).flags.filter((f) => f.detectorId === 'thinking-loop')).toHaveLength(0);
  });

  it('detects File Execution Loops (blind re-runs and repeating failing cycles, downgrading distinct errors to yellow)', () => {
    const blindRerun = makeSession([
      { kind: 'command', command: 'node scripts/sync.js', exitCode: 0, costUsd: 0.1 },
      { kind: 'command', command: 'node scripts/sync.js', exitCode: 0, costUsd: 0.1 },
      { kind: 'command', command: 'node scripts/sync.js', exitCode: 0, costUsd: 0.1 }
    ]);
    const blindAnalyzed = analyzeSession(blindRerun, DEFAULT_SETTINGS.alerts);
    expect(blindAnalyzed.flags.some((f) => f.title === 'FILE EXEC LOOP' && f.severity === 'red')).toBe(true);

    const distinctEditRunCycle = makeSession([
      { kind: 'command', command: 'python app.py', exitCode: 1, stderr: 'KeyError: user_id' },
      { kind: 'edit', fileChanges: [{ path: 'app.py', linesAdded: 1, linesRemoved: 1 }] },
      { kind: 'command', command: 'python app.py', exitCode: 1, stderr: 'TypeError: NoneType' },
      { kind: 'edit', fileChanges: [{ path: 'app.py', linesAdded: 1, linesRemoved: 1 }] },
      { kind: 'command', command: 'python app.py', exitCode: 1, stderr: 'ValueError: invalid literal' }
    ]);
    const distinctAnalyzed = analyzeSession(distinctEditRunCycle, DEFAULT_SETTINGS.alerts);
    expect(distinctAnalyzed.flags.some((f) => f.title === 'FILE EXEC LOOP' && f.severity === 'red')).toBe(false);
    expect(distinctAnalyzed.flags.some((f) => f.title === 'REPEAT SCRIPT RUNS' && f.severity === 'yellow')).toBe(true);

    const repeatingEditRunCycle = makeSession([
      { kind: 'command', command: 'python app.py', exitCode: 1, stderr: 'KeyError: user_id' },
      { kind: 'edit', fileChanges: [{ path: 'app.py', linesAdded: 1, linesRemoved: 1 }] },
      { kind: 'command', command: 'python app.py', exitCode: 1, stderr: 'TypeError: NoneType' },
      { kind: 'edit', fileChanges: [{ path: 'app.py', linesAdded: 1, linesRemoved: 1 }] },
      { kind: 'command', command: 'python app.py', exitCode: 1, stderr: 'KeyError: user_id' }
    ]);
    const repeatingAnalyzed = analyzeSession(repeatingEditRunCycle, DEFAULT_SETTINGS.alerts);
    expect(repeatingAnalyzed.flags.some((f) => f.title === 'FILE EXEC LOOP' && f.severity === 'red')).toBe(true);
  });

  it('catches retry loops across tweaked command flags, shifted line numbers, and bottom-of-traceback errors', () => {
    const tweakedCommands = makeSession([
      {
        kind: 'command',
        command: 'npm test',
        exitCode: 1,
        stderr: 'Traceback (most recent call last):\n  File "src/auth.py", line 42, in verify\nTypeError: expected str, got None'
      },
      {
        kind: 'command',
        command: 'npx vitest run src/auth.test.ts --verbose',
        exitCode: 1,
        stderr: 'Traceback (most recent call last):\n  File "src/auth.py", line 48, in verify\nTypeError: expected str, got None'
      },
      {
        kind: 'command',
        command: 'cd desktop && npm test -- --reporter=verbose 2>&1',
        exitCode: 1,
        stderr: 'Traceback (most recent call last):\n  File "src/auth.py", line 51, in verify\nTypeError: expected str, got None'
      }
    ]);
    const analyzed = analyzeSession(tweakedCommands, DEFAULT_SETTINGS.alerts);
    const loopFlag = analyzed.flags.find((f) => f.title === 'RETRY LOOP' && f.severity === 'red');
    expect(loopFlag).toBeDefined();
    expect(loopFlag?.proofSnippet).toContain('TypeError: expected str, got None');
  });

  it('catches A -> B -> A -> B ping-pong error loops and edit flip-flops', () => {
    const pingPong = makeSession([
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'AssertionError: expected 200 to be 401' },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'TypeError: cannot read properties of undefined' },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'AssertionError: expected 200 to be 401' },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'TypeError: cannot read properties of undefined' },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'AssertionError: expected 200 to be 401' }
    ]);
    const pingPongAnalyzed = analyzeSession(pingPong, DEFAULT_SETTINGS.alerts);
    expect(pingPongAnalyzed.flags.some((f) => f.title === 'PING-PONG LOOP' && f.severity === 'red')).toBe(true);

    const flipFlop = makeSession([
      { kind: 'edit', fileChanges: [{ path: 'src/auth.ts', before: 'if (exp < now)', after: 'if (exp * 1000 < now)', linesAdded: 1, linesRemoved: 1 }] },
      { kind: 'edit', fileChanges: [{ path: 'src/auth.ts', before: 'if (exp * 1000 < now)', after: 'if (exp < now)', linesAdded: 1, linesRemoved: 1 }] },
      { kind: 'edit', fileChanges: [{ path: 'src/auth.ts', before: 'if (exp < now)', after: 'if (exp * 1000 < now)', linesAdded: 1, linesRemoved: 1 }] }
    ]);
    const flipFlopAnalyzed = analyzeSession(flipFlop, DEFAULT_SETTINGS.alerts);
    expect(flipFlopAnalyzed.flags.some((f) => f.title === 'EDIT FLIP-FLOP' && f.severity === 'red')).toBe(true);
  });

  it('resets retry and re-read streaks when the user sends a new prompt and ignores spread-out reads', () => {
    const acrossUserTurns = makeSession([
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'Error: boom' },
      { kind: 'read', readTarget: 'package.json' },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'Error: boom' },
      { kind: 'read', readTarget: 'package.json' },
      { kind: 'user', toolName: 'User' },
      { kind: 'command', command: 'npm test', exitCode: 1, stderr: 'Error: boom' },
      { kind: 'read', readTarget: 'package.json' }
    ]);
    const analyzed = analyzeSession(acrossUserTurns, DEFAULT_SETTINGS.alerts);
    expect(analyzed.flags.filter((f) => f.severity === 'red')).toHaveLength(0);
  });

  it('catches paraphrased intra-thought spirals without false-flagging structured checklists', () => {
    const paraphrased = makeSession([
      {
        kind: 'thinking',
        thought:
          'Wait, maybe the auth middleware token expiration check is failing because milliseconds are compared to seconds. ' +
          'Actually, perhaps the auth middleware token expiration check fails because seconds are compared against milliseconds. ' +
          'Hold on, could the auth middleware token expiration check be failing since milliseconds are compared with seconds?'
      }
    ]);
    const paraAnalyzed = analyzeSession(paraphrased, DEFAULT_SETTINGS.alerts);
    expect(paraAnalyzed.flags.some((f) => f.title === 'THINKING LOOP' && f.severity === 'red')).toBe(true);

    const checklist = makeSession([
      {
        kind: 'thinking',
        thought:
          'Plan for the refactor:\n' +
          '- We need to update the test for login flow\n' +
          '- We need to update the test for signup flow\n' +
          '- We need to update the test for logout flow\n' +
          '- We need to update the test for password reset'
      }
    ]);
    const checkAnalyzed = analyzeSession(checklist, DEFAULT_SETTINGS.alerts);
    expect(checkAnalyzed.flags.filter((f) => f.detectorId === 'thinking-loop')).toHaveLength(0);
  });
});
