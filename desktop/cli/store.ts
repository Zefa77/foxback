import fs from 'node:fs';
import path from 'node:path';
import { AppSettings, DEFAULT_SETTINGS } from '../src/core/types';

export interface PersistedRuntimeState {
  mutedSessionIds: string[];
  dismissedSessionIds: string[];
}

export function loadSettings(filePath: string): AppSettings {
  try {
    if (!fs.existsSync(filePath)) return structuredClone(DEFAULT_SETTINGS);
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      watchers: {
        ...DEFAULT_SETTINGS.watchers,
        ...(parsed.watchers ?? {})
      },
      alerts: {
        ...DEFAULT_SETTINGS.alerts,
        ...(parsed.alerts ?? {})
      }
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(filePath: string, settings: AppSettings): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(settings, null, 2), 'utf8');
}

export function loadRuntimeState(filePath: string): PersistedRuntimeState {
  try {
    if (!fs.existsSync(filePath)) {
      return { mutedSessionIds: [], dismissedSessionIds: [] };
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedRuntimeState>;
    return {
      mutedSessionIds: Array.isArray(parsed.mutedSessionIds)
        ? parsed.mutedSessionIds.filter((x): x is string => typeof x === 'string')
        : [],
      dismissedSessionIds: Array.isArray(parsed.dismissedSessionIds)
        ? parsed.dismissedSessionIds.filter((x): x is string => typeof x === 'string')
        : []
    };
  } catch {
    return { mutedSessionIds: [], dismissedSessionIds: [] };
  }
}

export function saveRuntimeState(filePath: string, state: PersistedRuntimeState): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
}
