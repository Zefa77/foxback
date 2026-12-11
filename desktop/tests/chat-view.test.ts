import { describe, it, expect } from 'vitest';
import { buildChatTurns, explainFlagPlainly } from '../src/core/chat-view';
import { MeltdownFlag, Step } from '../src/core/types';

function makeStep(partial: Partial<Step> & { index: number }): Step {
  return {
    index: partial.index,
    timestamp: new Date(1700000000000 + partial.index * 1000).toISOString(),
    kind: partial.kind ?? 'thinking',
    toolName: partial.toolName ?? 'assistant',
    thought: partial.thought,
    response: partial.response,
    command: partial.command,
    exitCode: partial.exitCode,
    stdout: partial.stdout,
    stderr: partial.stderr,
    readTarget: partial.readTarget,
    readSnippet: partial.readSnippet,
    fileChanges: partial.fileChanges ?? [],
    messages: partial.messages ?? [],
    inputTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    costUsd: partial.costUsd ?? 0,
    contextPercent: partial.contextPercent ?? 0,
    durationMs: 1000,
    flags: partial.flags ?? []
  };
}

describe('chat-view grouping and plain-English flag explanations', () => {
  it('translates technical meltdown flags into plain English', () => {
    const loopFlag: MeltdownFlag = {
      id: 'f1',
      detectorId: 'retry-loop',
      title: 'RETRY LOOP',
      severity: 'red',
      stepIndex: 3,
      detail: 'Command failed 3 times in a row: "npm test"'
    };
    const explained = explainFlagPlainly(loopFlag);
    expect(explained.headline).toBe('Stuck in a loop');
    expect(explained.explanation).toContain('npm test');

    const shortcutFlag: MeltdownFlag = {
      id: 'f2',
      detectorId: 'risky-shortcut',
      title: 'RISKY SHORTCUT',
      severity: 'red',
      stepIndex: 4,
      detail: 'Skipped test (test.skip / it.skip) in verifyToken.ts'
    };
    expect(explainFlagPlainly(shortcutFlag).headline).toBe('Took a risky shortcut');
  });

  it('groups consecutive assistant steps into one chat turn and keeps tool actions tucked inside', () => {
    const flag: MeltdownFlag = {
      id: 'f1',
      detectorId: 'retry-loop',
      title: 'RETRY LOOP',
      severity: 'red',
      stepIndex: 3,
      detail: 'Command failed 3 times in a row: "npm test"'
    };

    const steps: Step[] = [
      makeStep({ index: 0, kind: 'user', response: 'Fix the auth test.' }),
      makeStep({ index: 1, kind: 'read', readTarget: 'src/auth.ts' }),
      makeStep({ index: 2, kind: 'edit', fileChanges: [{ path: 'src/auth.ts', linesAdded: 2, linesRemoved: 1 }] }),
      makeStep({
        index: 3,
        kind: 'command',
        command: 'npm test',
        exitCode: 1,
        response: 'I updated auth.ts, but the test is still failing.',
        flags: [flag]
      })
    ];

    const turns = buildChatTurns(steps);
    expect(turns).toHaveLength(2);
    expect(turns[0].role).toBe('user');
    if (turns[0].role === 'user') {
      expect(turns[0].text).toBe('Fix the auth test.');
    }

    expect(turns[1].role).toBe('assistant');
    if (turns[1].role === 'assistant') {
      expect(turns[1].responses).toEqual(['I updated auth.ts, but the test is still failing.']);
      expect(turns[1].actions).toHaveLength(3);
      expect(turns[1].flags).toHaveLength(1);
      expect(turns[1].flags[0].id).toBe('f1');
    }
  });
});
