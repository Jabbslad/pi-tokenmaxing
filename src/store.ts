import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import type { TokenStore, DayStats } from "./types.js";
import { emptyStore, emptyDayStats, CURRENT_STORE_VERSION } from "./types.js";

const STORE_DIR = join(homedir(), ".pi", "agent", "tokenmaxing");
const STORE_PATH = join(STORE_DIR, "data.json");

export class Store {
  private data: TokenStore;

  constructor() {
    this.data = this.load();
  }

  private load(): TokenStore {
    try {
      if (existsSync(STORE_PATH)) {
        const raw = readFileSync(STORE_PATH, "utf-8");
        const parsed = JSON.parse(raw);

        // If store version is outdated, force full rescan to populate new fields
        if (!parsed.version || parsed.version < CURRENT_STORE_VERSION) {
          return emptyStore();
        }

        return parsed as TokenStore;
      }
    } catch {
      // corrupt file, start fresh
    }
    return emptyStore();
  }

  save(): void {
    mkdirSync(STORE_DIR, { recursive: true });
    const tmp = STORE_PATH + ".tmp";
    writeFileSync(tmp, JSON.stringify(this.data, null, 2), "utf-8");
    renameSync(tmp, STORE_PATH);
  }

  getData(): TokenStore {
    return this.data;
  }

  isSessionScanned(sessionId: string): boolean {
    return this.data.scannedSessions.includes(sessionId);
  }

  markSessionScanned(sessionId: string): void {
    if (!this.data.scannedSessions.includes(sessionId)) {
      this.data.scannedSessions.push(sessionId);
    }
  }

  addTokens(
    userName: string,
    date: string,
    params: {
      usage: {
        input: number;
        output: number;
        cacheRead: number;
        cacheWrite: number;
        totalTokens: number;
        cost: { input: number; output: number; cacheRead: number; cacheWrite: number; total: number };
      };
      model: string;
      provider: string;
      stopReason: string;
      toolCalls: Record<string, number>;
      project: string;
      countSession: boolean;
    },
  ): void {
    if (!this.data.users[userName]) {
      this.data.users[userName] = { name: userName, daily: {} };
    }
    const user = this.data.users[userName];
    if (!user.daily[date]) {
      user.daily[date] = emptyDayStats();
    }
    const day = user.daily[date];
    const { usage, model, provider, stopReason, toolCalls, project, countSession } = params;

    // Token counts
    day.inputTokens += usage.input;
    day.outputTokens += usage.output;
    day.cacheReadTokens += usage.cacheRead;
    day.cacheWriteTokens += usage.cacheWrite;
    day.totalTokens += usage.totalTokens;

    // Cost
    day.cost += usage.cost.total;
    day.costBreakdown.input += usage.cost.input;
    day.costBreakdown.output += usage.cost.output;
    day.costBreakdown.cacheRead += usage.cost.cacheRead;
    day.costBreakdown.cacheWrite += usage.cost.cacheWrite;

    // Model & provider
    day.models[model] = (day.models[model] || 0) + usage.totalTokens;
    day.providers[provider] = (day.providers[provider] || 0) + usage.totalTokens;

    // Tool calls
    for (const [tool, count] of Object.entries(toolCalls)) {
      day.toolCalls[tool] = (day.toolCalls[tool] || 0) + count;
    }

    // Stop reason
    day.stopReasons[stopReason] = (day.stopReasons[stopReason] || 0) + 1;

    // Project
    day.projects[project] = (day.projects[project] || 0) + usage.totalTokens;

    // Counters
    day.messageCount += 1;
    if (countSession) {
      day.sessions += 1;
    }
  }
}
