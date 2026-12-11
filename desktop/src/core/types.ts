export type AgentId = string;

export type Severity = 'red' | 'yellow';

export type StepKind = 'user' | 'edit' | 'command' | 'read' | 'thinking' | 'other';

export interface StepMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolName?: string;
}

export interface FileChange {
  path: string;
  before?: string;
  after?: string;
  diff?: string;
  linesAdded: number;
  linesRemoved: number;
}

export interface MeltdownFlag {
  id: string;
  detectorId: string;
  title: string;
  severity: Severity;
  stepIndex: number;
  detail: string;
  wastedUsd?: number;
  /** Step indices that form the evidence chain for this alert */
  evidenceSteps?: number[];
  /** Secret-scrubbed short proof snippet (stderr, diff line, or file read) */
  proofSnippet?: string;
}

export interface Step {
  index: number;
  timestamp: string;
  kind: StepKind;
  toolName: string;
  thought?: string;
  response?: string;
  command?: string;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  readTarget?: string;
  readRange?: string;
  readSnippet?: string;
  fileChanges: FileChange[];
  /** Preserved full step messages for v2 side-by-side API forking */
  messages: StepMessage[];
  model?: string;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  costUsd: number;
  contextPercent: number;
  durationMs: number;
  flags: MeltdownFlag[];
}

export interface Session {
  id: string;
  agentId: AgentId;
  agentLabel: string;
  /** Human-readable chat name (derived from first user prompt or clean fallback) */
  title?: string;
  workspaceName: string;
  sourcePath: string;
  startedAt: string;
  updatedAt: string;
  isLive: boolean;
  isSample?: boolean;
  /** Optional branch metadata for v2 What-If API forking */
  parentSessionId?: string;
  forkedFromStep?: number;
  steps: Step[];
  flags: MeltdownFlag[];
  totalCostUsd: number;
  totalTokens: number;
  wastedCostUsd: number;
  wastedSteps: number;
  wastedDurationMs: number;
  peakContextPercent: number;
  fileHeat: Record<string, number>;
}

export interface ParseSessionMeta {
  id: string;
  sourcePath: string;
  workspaceName?: string;
  isLive?: boolean;
}

export interface AgentPlugin {
  id: AgentId;
  label: string;
  shortLabel: string;
  accentColor: string;
  defaultGlob: string;
  defaultBaseDir: (homeDir: string) => string;
  canParse: (sourcePath: string, sampleLine: string) => boolean;
  parseJsonl: (raw: string, meta: ParseSessionMeta) => Session;
}

export interface DetectorPlugin {
  id: string;
  name: string;
  configurable: boolean;
  analyze: (session: Session, settings: AlertSettings) => MeltdownFlag[];
}

export interface AlertSettings {
  notificationsEnabled: boolean;
  dollarCapEnabled: boolean;
  dollarCapUsd: number;
  contextPercentThreshold: number;
  retryLoopCount: number;
  massDeletionLines: number;
}

export interface AgentWatcherConfig {
  enabled: boolean;
  customDir: string;
}

export interface AppSettings {
  watchers: Record<string, AgentWatcherConfig>;
  alerts: AlertSettings;
  theme: 'dark' | 'light' | 'system';
  primaryMetric: 'dollars' | 'tokens';
  autoHideTrivial: boolean;
  launchAtLogin: boolean;
  dismissedFirstRunBanner: boolean;
}

export interface FoxbackStateSnapshot {
  sessions: Session[];
  settings: AppSettings;
  paused: boolean;
  mutedSessionIds: string[];
  dismissedSessionIds: string[];
  homeDir: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  watchers: {
    claude: { enabled: true, customDir: '' },
    codex: { enabled: true, customDir: '' },
    antigravity: { enabled: true, customDir: '' },
    gemini: { enabled: true, customDir: '' },
    cursor: { enabled: true, customDir: '' }
  },
  alerts: {
    notificationsEnabled: true,
    dollarCapEnabled: false,
    dollarCapUsd: 2.0,
    contextPercentThreshold: 85,
    retryLoopCount: 3,
    massDeletionLines: 100
  },
  theme: 'dark',
  primaryMetric: 'dollars',
  autoHideTrivial: true,
  launchAtLogin: false,
  dismissedFirstRunBanner: false
};
