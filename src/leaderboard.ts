import type { TokenStore, LeaderboardStats, LeaderboardUser } from "./types.js";

interface RankInfo {
  rank: string;
  badge: string;
}

export function getRank(totalTokens: number): RankInfo {
  if (totalTokens >= 1_000_000_000) return { rank: "Gigachad Maxxer", badge: "👑" };
  if (totalTokens >= 100_000_000) return { rank: "TokenMaxxer", badge: "🥇" };
  if (totalTokens >= 10_000_000) return { rank: "Context Gorger", badge: "🥈" };
  if (totalTokens >= 1_000_000) return { rank: "Prompt Jockey", badge: "🥉" };
  return { rank: "Token Dabbler", badge: "🌱" };
}

export function computeStreak(dailyDates: string[]): number {
  if (dailyDates.length === 0) return 0;
  const sorted = [...dailyDates].sort().reverse();
  const today = new Date().toISOString().slice(0, 10);

  // Check if latest activity is today or yesterday
  if (sorted[0] !== today && sorted[0] !== getPreviousDate(today)) return 0;

  let streak = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === getPreviousDate(sorted[i - 1])) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

function getPreviousDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function buildLeaderboardStats(store: TokenStore, windowDays: number = 30): LeaderboardStats {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - windowDays);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const users: LeaderboardUser[] = [];

  for (const [_id, userData] of Object.entries(store.users)) {
    let totalTokens = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    let totalCost = 0;
    let sessionsCount = 0;
    const modelBreakdown: Record<string, number> = {};
    const dailyBreakdown: LeaderboardUser["dailyBreakdown"] = [];

    const sortedDates = Object.keys(userData.daily).filter(d => d >= cutoffStr).sort();

    for (const date of sortedDates) {
      const day = userData.daily[date];
      totalTokens += day.totalTokens;
      inputTokens += day.inputTokens;
      outputTokens += day.outputTokens;
      totalCost += day.cost;
      sessionsCount += day.sessions;

      for (const [model, tokens] of Object.entries(day.models)) {
        modelBreakdown[model] = (modelBreakdown[model] || 0) + tokens;
      }

      dailyBreakdown.push({
        date,
        tokens: day.totalTokens,
        cost: day.cost,
        input: day.inputTokens,
        output: day.outputTokens,
      });
    }

    const allDates = Object.keys(userData.daily);
    const { rank, badge } = getRank(totalTokens);

    users.push({
      name: userData.name,
      totalTokens,
      inputTokens,
      outputTokens,
      totalCost,
      sessionsCount,
      dailyBreakdown,
      modelBreakdown,
      rank,
      badge,
      streakDays: computeStreak(allDates),
    });
  }

  users.sort((a, b) => b.totalTokens - a.totalTokens);

  return {
    users,
    generatedAt: new Date().toISOString(),
    windowDays,
  };
}

export function formatTokens(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return `${n}`;
}
