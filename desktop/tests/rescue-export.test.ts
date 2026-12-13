import { describe, it, expect } from 'vitest';
import { getBuiltInSamples } from '../src/core/samples/built-in';
import { analyzeSession } from '../src/core/analyzer/registry';
import { buildGitUndoCommand, buildRescuePrompt } from '../src/core/rescue/prompt-builder';
import { buildMarkdownPostMortem } from '../src/core/export/markdown';

describe('rescue prompt & export generators', () => {
  const sample = analyzeSession(getBuiltInSamples()[0]);

  it('builds a secret-scrubbed Nudge current chat prompt', () => {
    const prompt = buildRescuePrompt(sample, 3, {
      mode: 'nudge',
      steerNote: 'Timestamps are in ms, not seconds — do not skip tests (key sk-ant-api03-secret1234567890)'
    });
    expect(prompt).toContain('Step 4'); // 1-based display for index 3
    expect(prompt).toContain('Timestamps are in ms, not seconds');
    expect(prompt).not.toContain('secret1234567890');
    expect(prompt).toContain('[REDACTED]');
    expect(prompt).toMatch(/avoid|do not/i);
    expect(prompt).toContain('Evidence:');
  });

  it('injects anti-loop guidance and stuck error evidence when rescuing a loop meltdown', () => {
    const loopSession = analyzeSession({
      ...sample,
      steps: [
        { ...sample.steps[2], index: 0, stderr: 'AssertionError: expected 200 to be 401' },
        { ...sample.steps[2], index: 1, stderr: 'AssertionError: expected 200 to be 401' },
        { ...sample.steps[2], index: 2, stderr: 'AssertionError: expected 200 to be 401' }
      ]
    });
    const nudge = buildRescuePrompt(loopSession, 0, { mode: 'nudge' });
    expect(nudge).toContain('Evidence: AssertionError: expected 200 to be 401');
    expect(nudge).toContain('Break the loop:');

    const fresh = buildRescuePrompt(loopSession, 0, { mode: 'fresh' });
    expect(fresh).toContain('How to Avoid Getting Stuck Again:');
    expect(fresh).toContain('Evidence: AssertionError: expected 200 to be 401');
  });

  it('builds a 0%-context Fresh session handoff prompt', () => {
    const prompt = buildRescuePrompt(sample, 3, {
      mode: 'fresh',
      steerNote: 'Keep verifyToken.test.ts intact'
    });
    expect(prompt).toContain('Fresh Session Handoff');
    expect(prompt).toContain('src/auth/verifyToken.ts');
    expect(prompt).toContain('Keep verifyToken.test.ts intact');
  });

  it('builds a Markdown Post-Mortem that hides paths when requested', () => {
    const md = buildMarkdownPostMortem(sample, { hidePaths: true });
    expect(md).toContain('# Foxback Post-Mortem');
    expect(md).not.toContain(sample.workspaceName);
    expect(md).toContain('RISKY SHORTCUT');
  });

  it('builds a safe git checkout undo command for edited files and quotes paths with spaces', () => {
    const undo = buildGitUndoCommand(sample, 0);
    expect(undo).not.toBeNull();
    expect(undo!.command).toContain('git checkout -- ');
    expect(undo!.files.length).toBeGreaterThan(0);

    const withSpace = {
      ...sample,
      steps: [
        {
          ...sample.steps[0],
          fileChanges: [
            { path: 'src/my file.ts', linesAdded: 2, linesRemoved: 10 },
            { path: 'src/auth.ts', linesAdded: 1, linesRemoved: 5 }
          ]
        }
      ]
    };
    const quoted = buildGitUndoCommand(withSpace, 0);
    expect(quoted!.command).toBe('git checkout -- "src/my file.ts" src/auth.ts');

    const noEdits = {
      ...sample,
      steps: sample.steps.map((s) => ({ ...s, fileChanges: [] }))
    };
    expect(buildGitUndoCommand(noEdits)).toBeNull();
  });
});
