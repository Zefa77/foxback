import { describe, it, expect } from 'vitest';
import { getBuiltInSamples } from '../src/core/samples/built-in';
import { analyzeSession } from '../src/core/analyzer/registry';
import { buildRescuePrompt } from '../src/core/rescue/prompt-builder';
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
});
