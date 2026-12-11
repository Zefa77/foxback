import { describe, it, expect } from 'vitest';
import { scrubSecrets, normalizePath, anonymizePaths } from '../src/core/privacy/scrubber';

describe('privacy scrubber', () => {
  it('masks OpenAI, Anthropic, GitHub, AWS, Bearer, and .env secrets', () => {
    const input = [
      'ANTHROPIC_API_KEY=sk-ant-api03-secret1234567890abcdef',
      'OPENAI=sk-proj-abc1234567890xyz987654',
      'GH=ghp_1234567890abcdef1234567890abcdef1234',
      'AWS=AKIAIOSFODNN7EXAMPLE',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
      'DATABASE_PASSWORD=super_secret_pw'
    ].join('\n');
    const out = scrubSecrets(input);
    expect(out).not.toContain('secret1234567890');
    expect(out).not.toContain('sk-proj-');
    expect(out).not.toContain('ghp_123456');
    expect(out).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(out).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(out).not.toContain('super_secret_pw');
    expect(out).toContain('[REDACTED]');
  });

  it('normalizes Windows backslashes and anonymizes home/workspace paths', () => {
    expect(normalizePath('C:\\Users\\alex\\repo\\src\\auth.ts')).toBe('C:/Users/alex/repo/src/auth.ts');
    const masked = anonymizePaths('Edited C:\\Users\\alex\\my-secret-repo\\src\\auth.ts', 'my-secret-repo');
    expect(masked).not.toContain('alex');
    expect(masked).not.toContain('my-secret-repo');
    expect(masked).toContain('src/auth.ts');
  });
});
