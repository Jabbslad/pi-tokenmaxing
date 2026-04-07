export interface TokenStore {
  version: 2;
  users: Record<string, UserData>;
  scannedSessions: string[];
}

export interface UserData {
  name: string;
  daily: Record<string, DayStats>;
}

export interface CostBreakdown {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface DayStats {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  cost: number;
  costBreakdown: CostBreakdown;
  sessions: number;
  models: Record<string, number>;
  providers: Record<string, number>;
  toolCalls: Record<string, number>;
  stopReasons: Record<string, number>;
  projects: Record<string, number>;
  messageCount: number;
}

export interface LeaderboardUser {
  name: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalCost: number;
  costBreakdown: CostBreakdown;
  sessionsCount: number;
  messageCount: number;
  dailyBreakdown: Array<{
    date: string;
    tokens: number;
    cost: number;
    input: number;
    output: number;
  }>;
  modelBreakdown: Record<string, number>;
  providerBreakdown: Record<string, number>;
  toolCallBreakdown: Record<string, number>;
  stopReasonBreakdown: Record<string, number>;
  projectBreakdown: Record<string, number>;
  rank: string;
  badge: string;
  streakDays: number;
  avgTokensPerSession: number;
  avgCostPerSession: number;
  cacheHitRate: number;
}

export interface LeaderboardStats {
  users: LeaderboardUser[];
  generatedAt: string;
  windowDays: number;
}

export function emptyCostBreakdown(): CostBreakdown {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
}

export function emptyDayStats(): DayStats {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: 0,
    cost: 0,
    costBreakdown: emptyCostBreakdown(),
    sessions: 0,
    models: {},
    providers: {},
    toolCalls: {},
    stopReasons: {},
    projects: {},
    messageCount: 0,
  };
}

export const CURRENT_STORE_VERSION = 2;

export function emptyStore(): TokenStore {
  return { version: 2, users: {}, scannedSessions: [] };
}
