import { describe, it, expect } from 'vitest';
import { AGENT_PLUGINS, parseSessionContent } from '../src/core/parsers/registry';
import { getBuiltInSamples } from '../src/core/samples/built-in';
import { describeStep, groupStepsForFeed } from '../src/core/step-summary';

describe('agent parsers & built-in samples', () => {
  it('registers Claude Code, Codex CLI, and Antigravity plug-ins', () => {
    const ids = AGENT_PLUGINS.map((p) => p.id);
    expect(ids).toEqual(['claude', 'codex', 'antigravity']);
  });

  it('parses Claude Code JSONL with edits, bash commands, usage, and secret scrubbing', () => {
    const raw = [
      JSON.stringify({
        type: 'user',
        timestamp: '2026-12-08T10:00:00Z',
        message: { role: 'user', content: 'Fix verifyToken expiry bug' }
      }),
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-12-08T10:00:05Z',
        message: {
          role: 'assistant',
          model: 'claude-3-7-sonnet-20250219',
          usage: { input_tokens: 12000, cache_read_input_tokens: 4000, output_tokens: 600 },
          content: [
            { type: 'thinking', thinking: 'Checking verifyToken.ts with key sk-ant-api03-verysecretkey123456' },
            {
              type: 'tool_use',
              id: 't1',
              name: 'Edit',
              input: {
                file_path: 'C:\\repo\\src\\verifyToken.ts',
                old_string: 'return exp < Date.now();',
                new_string: 'return exp * 1000 < Date.now();'
              }
            }
          ]
        }
      }),
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-12-08T10:00:12Z',
        message: {
          role: 'assistant',
          model: 'claude-3-7-sonnet-20250219',
          usage: { input_tokens: 14000, output_tokens: 200 },
          content: [
            { type: 'tool_use', id: 't2', name: 'Bash', input: { command: 'npm test' } }
          ]
        }
      }),
      JSON.stringify({
        type: 'user',
        timestamp: '2026-12-08T10:00:16Z',
        message: {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: 't2', is_error: true, content: 'FAIL verifyToken.test.ts' }
          ]
        }
      })
    ].join('\n');

    const session = parseSessionContent(raw, 'C:/Users/dev/.claude/projects/auth-fix/sess-1.jsonl');
    expect(session.agentId).toBe('claude');
    expect(session.workspaceName).toBe('auth-fix');
    expect(session.steps.length).toBe(2);
    expect(session.steps[0].kind).toBe('edit');
    expect(session.steps[0].fileChanges[0].path).toBe('C:/repo/src/verifyToken.ts');
    expect(session.steps[0].thought).not.toContain('verysecretkey123456');
    expect(session.steps[0].costUsd).toBeGreaterThan(0);
    expect(session.steps[0].messages.length).toBeGreaterThan(0);
    expect(session.steps[1].kind).toBe('command');
    expect(session.steps[1].exitCode).toBe(1);
    expect(session.steps[1].stderr).toContain('FAIL');
  });

  it('parses Codex CLI JSONL (timestamp, ordinal, type, payload, metadata)', () => {
    const raw = [
      JSON.stringify({
        timestamp: '2026-12-08T11:00:00Z',
        ordinal: 1,
        type: 'exec_command',
        payload: { command: 'npx prisma migrate dev', exit_code: 1, stderr: 'Error: P3006 migration failed' },
        metadata: { workspace: 'stripe-db', model: 'o3-mini', input_tokens: 8000, output_tokens: 300 }
      }),
      JSON.stringify({
        timestamp: '2026-12-08T11:00:09Z',
        ordinal: 2,
        type: 'apply_patch',
        payload: {
          path: 'prisma/schema.prisma',
          before: 'model User { id Int }',
          after: 'model User { id String @id }'
        },
        metadata: { workspace: 'stripe-db', model: 'o3-mini', input_tokens: 9500, output_tokens: 450 }
      })
    ].join('\n');

    const session = parseSessionContent(raw, 'C:/Users/dev/.codex/sessions/run-1.jsonl');
    expect(session.agentId).toBe('codex');
    expect(session.workspaceName).toBe('stripe-db');
    expect(session.steps).toHaveLength(2);
    expect(session.steps[0].kind).toBe('command');
    expect(session.steps[0].exitCode).toBe(1);
    expect(session.steps[1].kind).toBe('edit');
    expect(session.steps[1].fileChanges[0].path).toBe('prisma/schema.prisma');
  });

  it('parses Antigravity transcript.jsonl', () => {
    const raw = [
      JSON.stringify({
        step_index: 0,
        source: 'assistant',
        type: 'tool_call',
        status: 'ok',
        created_at: '2026-12-08T12:00:00Z',
        model: 'gemini-2.5-pro',
        input_tokens: 22000,
        cache_read_tokens: 10000,
        output_tokens: 750,
        thinking: 'Inspecting sidebar component before editing',
        tool_calls: [{ name: 'read_file', args: { Path: 'src/Sidebar.tsx' } }],
        content: 'export function Sidebar() {}'
      }),
      JSON.stringify({
        step_index: 1,
        source: 'assistant',
        type: 'tool_call',
        status: 'error',
        created_at: '2026-12-08T12:00:10Z',
        model: 'gemini-2.5-pro',
        input_tokens: 25000,
        cache_read_tokens: 12000,
        output_tokens: 400,
        error: 'Command exited with code 1',
        tool_calls: [{ name: 'run_command', args: { CommandLine: 'npm run build' } }],
        content: 'TS2322: Type string is not assignable to number'
      })
    ].join('\n');

    const session = parseSessionContent(
      raw,
      'C:/Users/dev/.gemini/antigravity/brain/conv-1/.system_generated/logs/transcript.jsonl'
    );
    expect(session.agentId).toBe('antigravity');
    expect(session.steps).toHaveLength(2);
    expect(session.steps[0].kind).toBe('read');
    expect(session.steps[0].readTarget).toBe('src/Sidebar.tsx');
    expect(session.steps[1].kind).toBe('command');
    expect(session.steps[1].exitCode).toBe(1);
    expect(session.totalTokens).toBeGreaterThan(0);
  });

  it('skips truncated/malformed JSONL lines and handles missing token/model metadata without NaN', () => {
    const raw = [
      JSON.stringify({
        timestamp: '2026-12-08T11:00:00Z',
        ordinal: 1,
        type: 'exec_command',
        payload: { command: 'echo ok', exit_code: 0, stdout: 'ok' }
      }),
      '{"timestamp":"2026-12-08T11:00:05Z","ordinal":2,"type":"trunc' // partial mid-write line
    ].join('\n');

    const session = parseSessionContent(raw, 'C:/Users/dev/.codex/sessions/partial.jsonl');
    expect(session.steps).toHaveLength(1);
    expect(session.steps[0].costUsd).toBe(0);
    expect(session.steps[0].contextPercent).toBe(0);
    expect(Number.isNaN(session.totalCostUsd)).toBe(false);
  });

  it('parses generic Open JSON exports', () => {
    const raw = JSON.stringify({
      workspaceName: 'custom-app',
      steps: [
        { toolName: 'edit_file', path: 'src/index.ts', before: 'a', after: 'b', thought: 'Update' }
      ]
    });
    const session = parseSessionContent(raw, 'export.json');
    expect(session.agentId).toBe('custom');
    expect(session.workspaceName).toBe('custom-app');
    expect(session.steps).toHaveLength(1);
    expect(session.steps[0].kind).toBe('edit');
  });

  it('provides the 2 built-in realistic sample sessions', () => {
    const samples = getBuiltInSamples();
    expect(samples).toHaveLength(2);
    expect(samples[0].isSample).toBe(true);
    expect(samples[0].workspaceName).toContain('Deleted Auth Test');
    expect(samples[1].workspaceName).toContain('Runaway Migration');
  });

  it('extracts real chat titles from Antigravity <USER_REQUEST> and filters GENERIC noise blobs', () => {
    const raw = [
      JSON.stringify({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        status: 'DONE',
        created_at: '2026-12-09T04:53:09Z',
        content:
          '<USER_REQUEST>\nChange Foxback chat names and simplify the layout\n</USER_REQUEST>\n<ADDITIONAL_METADATA>time</ADDITIONAL_METADATA>'
      }),
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: '2026-12-09T04:53:10Z',
        model: 'gemini-2.5-pro',
        input_tokens: 15000,
        output_tokens: 200,
        tool_calls: [
          { name: 'read_file', args: { Path: '"C:\\\\repo\\\\src\\\\Sidebar.tsx"' } },
          { name: 'read_file', args: { Path: '"C:\\\\repo\\\\src\\\\TopBar.tsx"' } }
        ]
      }),
      JSON.stringify({
        step_index: 2,
        source: 'MODEL',
        type: 'GENERIC',
        status: 'DONE',
        created_at: '2026-12-09T04:53:12Z',
        content: 'export const TopBar = () => null;'
      })
    ].join('\n');

    const session = parseSessionContent(
      raw,
      'C:/Users/dev/.gemini/antigravity/brain/34207c25-c2b9-451d-b96e-db66e94ec4bd/.system_generated/logs/transcript.jsonl'
    );
    expect(session.title).toBe('Change Foxback chat names and simplify the layout');
    expect(session.steps).toHaveLength(3); // 1 user prompt + 2 read steps (GENERIC filtered out)
    expect(session.steps[0].kind).toBe('user');
    expect(session.steps[1].readTarget).toBe('C:/repo/src/Sidebar.tsx');
    expect(session.steps[2].readTarget).toBe('C:/repo/src/TopBar.tsx');

    const grouped = groupStepsForFeed(session.steps);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].type).toBe('step');
    expect(grouped[1].type).toBe('read-group');
    if (grouped[1].type === 'read-group') {
      expect(grouped[1].label).toBe('Read 2 files');
    }
    expect(describeStep(session.steps[0]).title).toBe('You asked');
  });
});
