export interface TokenStore {
  version: 1;
  users: Record<string, UserData>;
  scannedSessions: string[];
}

export interface UserData {
  name: string;
  daily: Record<string, DayStats>;
}

export interface DayStats {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  cost: number;
  sessions: number;
  models: Record<string, number>;
}

export interface LeaderboardUser {
  name: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  totalCost: number;
  sessionsCount: number;
  dailyBreakdown: Array<{
    date: string;
    tokens: number;
    cost: number;
    input: number;
    output: number;
  }>;
  modelBreakdown: Record<string, number>;
  rank: string;
  badge: string;
  streakDays: number;
}

export interface LeaderboardStats {
  users: LeaderboardUser[];
  generatedAt: string;
  windowDays: number;
}

export function emptyDayStats(): DayStats {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: 0,
    cost: 0,
    sessions: 0,
    models: {},
  };
}

export function emptyStore(): TokenStore {
  return { version: 1, users: {}, scannedSessions: [] };
}
