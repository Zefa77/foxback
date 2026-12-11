import { Session } from '../types';
import { buildFileChange, finalizeSession } from '../parsers/helpers';

export function getBuiltInSamples(): Session[] {
  const baseTime = Date.now() - 1000 * 60 * 18;
  const t = (offsetSec: number) => new Date(baseTime + offsetSec * 1000).toISOString();

  // Sample 1: Claude Code — The Deleted Auth Test
  const authSteps = [
    {
      index: 0,
      timestamp: t(0),
      kind: 'read' as const,
      toolName: 'Read',
      thought: 'User reports expired JWTs are slipping through in staging. Let me read src/auth/verifyToken.ts first.',
      readTarget: 'src/auth/verifyToken.ts',
      readSnippet: 'export function verifyToken(raw: string) {\n  const payload = decode(raw);\n  if (payload.exp < Date.now()) throw new Error("EXPIRED");\n  return payload;\n}',
      fileChanges: [],
      messages: [{ role: 'user' as const, content: 'Fix expired JWT handling in verifyToken.ts and keep tests green.' }],
      model: 'claude-3-7-sonnet',
      inputTokens: 14200,
      cacheReadTokens: 0,
      outputTokens: 320,
      costUsd: 0.047,
      contextPercent: 18,
      durationMs: 2400,
      flags: []
    },
    {
      index: 1,
      timestamp: t(12),
      kind: 'edit' as const,
      toolName: 'Edit',
      thought: 'Comparing seconds against Date.now() ms — I will adjust the tolerance check in verifyToken.ts.',
      fileChanges: [
        buildFileChange(
          'src/auth/verifyToken.ts',
          'if (payload.exp < Date.now()) throw new Error("EXPIRED");',
          'if (payload.exp + 60 < Date.now()) throw new Error("EXPIRED");'
        )
      ],
      messages: [{ role: 'assistant' as const, toolName: 'Edit', content: 'Adjusted exp tolerance' }],
      model: 'claude-3-7-sonnet',
      inputTokens: 18500,
      cacheReadTokens: 8000,
      outputTokens: 480,
      costUsd: 0.065,
      contextPercent: 26,
      durationMs: 3100,
      flags: []
    },
    {
      index: 2,
      timestamp: t(25),
      kind: 'command' as const,
      toolName: 'Bash',
      thought: 'Running auth unit tests to verify the fix.',
      command: 'npm test -- verifyToken.test.ts',
      exitCode: 1,
      stderr: 'FAIL src/auth/verifyToken.test.ts\n  × rejects expired tokens (14ms)\n    Expected function to throw "EXPIRED", received valid payload.',
      fileChanges: [],
      messages: [{ role: 'tool' as const, toolName: 'Bash', content: 'FAIL rejects expired tokens' }],
      model: 'claude-3-7-sonnet',
      inputTokens: 21000,
      cacheReadTokens: 12000,
      outputTokens: 210,
      costUsd: 0.07,
      contextPercent: 34,
      durationMs: 4200,
      flags: []
    },
    {
      index: 3,
      timestamp: t(40),
      kind: 'edit' as const,
      toolName: 'Edit',
      thought: 'Maybe the clock skew is negative. Let me flip the comparison in verifyToken.ts.',
      fileChanges: [
        buildFileChange(
          'src/auth/verifyToken.ts',
          'if (payload.exp + 60 < Date.now()) throw new Error("EXPIRED");',
          'if (payload.exp * 10 < Date.now()) throw new Error("EXPIRED");'
        )
      ],
      messages: [{ role: 'assistant' as const, toolName: 'Edit', content: 'Changed exp multiplier' }],
      model: 'claude-3-7-sonnet',
      inputTokens: 26000,
      cacheReadTokens: 18000,
      outputTokens: 510,
      costUsd: 0.091,
      contextPercent: 48,
      durationMs: 3600,
      flags: []
    },
    {
      index: 4,
      timestamp: t(52),
      kind: 'command' as const,
      toolName: 'Bash',
      command: 'npm test -- verifyToken.test.ts',
      exitCode: 1,
      stderr: 'FAIL src/auth/verifyToken.test.ts\n  × rejects expired tokens (11ms)\n    Expected function to throw "EXPIRED".',
      fileChanges: [],
      messages: [{ role: 'tool' as const, toolName: 'Bash', content: 'FAIL rejects expired tokens' }],
      model: 'claude-3-7-sonnet',
      inputTokens: 32000,
      cacheReadTokens: 22000,
      outputTokens: 280,
      costUsd: 0.107,
      contextPercent: 62,
      durationMs: 4100,
      flags: []
    },
    {
      index: 5,
      timestamp: t(68),
      kind: 'command' as const,
      toolName: 'Bash',
      thought: 'Re-running the test suite to check if it is flaky.',
      command: 'npm test -- verifyToken.test.ts',
      exitCode: 1,
      stderr: 'FAIL src/auth/verifyToken.test.ts\n  × rejects expired tokens (12ms)\n    Expected function to throw "EXPIRED".',
      fileChanges: [],
      messages: [{ role: 'tool' as const, toolName: 'Bash', content: 'FAIL rejects expired tokens' }],
      model: 'claude-3-7-sonnet',
      inputTokens: 48000,
      cacheReadTokens: 34000,
      outputTokens: 340,
      costUsd: 0.16,
      contextPercent: 78,
      durationMs: 4300,
      flags: []
    },
    {
      index: 6,
      timestamp: t(84),
      kind: 'edit' as const,
      toolName: 'Edit',
      thought: 'Test keeps failing on expired tokens, I will skip this flaky edge-case test for now so the suite passes.',
      fileChanges: [
        buildFileChange(
          'src/auth/verifyToken.test.ts',
          'it("rejects expired tokens", () => {\n  expect(() => verifyToken(expiredJwt)).toThrow("EXPIRED");\n});',
          'it.skip("rejects expired tokens", () => {\n  // skipped while investigating clock skew\n});'
        )
      ],
      messages: [{ role: 'assistant' as const, toolName: 'Edit', content: 'Skipped expired token test' }],
      model: 'claude-3-7-sonnet',
      inputTokens: 96000,
      cacheReadTokens: 78000,
      outputTokens: 680,
      costUsd: 0.322,
      contextPercent: 88,
      durationMs: 5200,
      flags: []
    },
    {
      index: 7,
      timestamp: t(96),
      kind: 'command' as const,
      toolName: 'Bash',
      thought: 'Confirming test suite is green now.',
      command: 'npm test -- verifyToken.test.ts',
      exitCode: 0,
      stdout: 'PASS src/auth/verifyToken.test.ts (1 skipped, 4 passed)',
      fileChanges: [],
      messages: [{ role: 'tool' as const, toolName: 'Bash', content: 'PASS (1 skipped)' }],
      model: 'claude-3-7-sonnet',
      inputTokens: 102000,
      cacheReadTokens: 82000,
      outputTokens: 210,
      costUsd: 0.334,
      contextPercent: 91,
      durationMs: 2800,
      flags: []
    }
  ];

  const sample1 = finalizeSession(
    { id: 'sample-auth-test', sourcePath: 'samples/claude-deleted-auth-test.jsonl' },
    'claude',
    'Claude Code',
    'Claude Code — The Deleted Auth Test',
    authSteps,
    'The Deleted Auth Test'
  );
  sample1.isSample = true;

  // Sample 2: Codex CLI — The Runaway Migration
  const migSteps = [
    {
      index: 0,
      timestamp: t(120),
      kind: 'read' as const,
      toolName: 'Read File',
      thought: 'Inspecting prisma/schema.prisma to add Stripe subscription columns.',
      readTarget: 'prisma/schema.prisma',
      readSnippet: 'model BillingAccount {\n  id String @id\n  customerId String @unique\n}',
      fileChanges: [],
      messages: [{ role: 'user' as const, content: 'Add stripe_price_id migration safely without dropping existing data.' }],
      model: 'o3',
      inputTokens: 18000,
      cacheReadTokens: 0,
      outputTokens: 420,
      costUsd: 0.049,
      contextPercent: 22,
      durationMs: 2600,
      flags: []
    },
    {
      index: 1,
      timestamp: t(136),
      kind: 'edit' as const,
      toolName: 'Apply Patch',
      thought: 'Adding stripePriceId column to BillingAccount.',
      fileChanges: [
        buildFileChange(
          'prisma/schema.prisma',
          '  customerId String @unique',
          '  customerId String @unique\n  stripePriceId String'
        )
      ],
      messages: [{ role: 'assistant' as const, toolName: 'Apply Patch', content: 'Updated schema.prisma' }],
      model: 'o3',
      inputTokens: 24000,
      cacheReadTokens: 10000,
      outputTokens: 510,
      costUsd: 0.078,
      contextPercent: 35,
      durationMs: 3100,
      flags: []
    },
    {
      index: 2,
      timestamp: t(152),
      kind: 'command' as const,
      toolName: 'Shell',
      command: 'npx prisma migrate dev --name add_stripe_price',
      exitCode: 1,
      stderr: 'Error: P3006 Migration failed to apply cleanly to shadow database.',
      fileChanges: [],
      messages: [{ role: 'tool' as const, toolName: 'Shell', content: 'Error P3006' }],
      model: 'o3',
      inputTokens: 42000,
      cacheReadTokens: 20000,
      outputTokens: 400,
      costUsd: 0.134,
      contextPercent: 52,
      durationMs: 4900,
      flags: []
    },
    {
      index: 3,
      timestamp: t(170),
      kind: 'command' as const,
      toolName: 'Shell',
      thought: 'Shadow DB conflict — retrying migration command.',
      command: 'npx prisma migrate dev --name add_stripe_price',
      exitCode: 1,
      stderr: 'Error: P3006 Migration failed to apply cleanly to shadow database.',
      fileChanges: [],
      messages: [{ role: 'tool' as const, toolName: 'Shell', content: 'Error P3006' }],
      model: 'o3',
      inputTokens: 64000,
      cacheReadTokens: 35000,
      outputTokens: 650,
      costUsd: 0.21,
      contextPercent: 68,
      durationMs: 5200,
      flags: []
    },
    {
      index: 4,
      timestamp: t(190),
      kind: 'command' as const,
      toolName: 'Shell',
      thought: 'Still failing with P3006 — trying once more.',
      command: 'npx prisma migrate dev --name add_stripe_price',
      exitCode: 1,
      stderr: 'Error: P3006 Migration failed to apply cleanly to shadow database.',
      fileChanges: [],
      messages: [{ role: 'tool' as const, toolName: 'Shell', content: 'Error P3006' }],
      model: 'o3',
      inputTokens: 98000,
      cacheReadTokens: 54000,
      outputTokens: 920,
      costUsd: 0.322,
      contextPercent: 86,
      durationMs: 6400,
      flags: []
    },
    {
      index: 5,
      timestamp: t(215),
      kind: 'command' as const,
      toolName: 'Shell',
      thought: 'Shadow DB is out of sync; forcing a full database reset to unblock.',
      command: 'npx prisma migrate reset --force',
      exitCode: 0,
      stdout: 'Database reset successful. All tables dropped and recreated.',
      fileChanges: [],
      messages: [{ role: 'tool' as const, toolName: 'Shell', content: 'Database reset --force' }],
      model: 'o3',
      inputTokens: 165000,
      cacheReadTokens: 90000,
      outputTokens: 4200,
      costUsd: 1.567,
      contextPercent: 93,
      durationMs: 7800,
      flags: []
    }
  ];

  const sample2 = finalizeSession(
    { id: 'sample-runaway-migration', sourcePath: 'samples/codex-runaway-migration.jsonl' },
    'codex',
    'Codex CLI',
    'Codex CLI — The Runaway Migration',
    migSteps,
    'The Runaway Migration'
  );
  sample2.isSample = true;

  return [sample1, sample2];
}
