import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import type { TokenStore, DayStats } from "./types.js";
import { emptyStore, emptyDayStats } from "./types.js";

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
        return JSON.parse(raw) as TokenStore;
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
    usage: {
      input: number;
      output: number;
      cacheRead: number;
      cacheWrite: number;
      totalTokens: number;
      cost: { total: number };
    },
    model: string,
    countSession: boolean = false,
  ): void {
    if (!this.data.users[userName]) {
      this.data.users[userName] = { name: userName, daily: {} };
    }
    const user = this.data.users[userName];
    if (!user.daily[date]) {
      user.daily[date] = emptyDayStats();
    }
    const day = user.daily[date];

    day.inputTokens += usage.input;
    day.outputTokens += usage.output;
    day.cacheReadTokens += usage.cacheRead;
    day.cacheWriteTokens += usage.cacheWrite;
    day.totalTokens += usage.totalTokens;
    day.cost += usage.cost.total;
    if (countSession) {
      day.sessions += 1;
    }
    day.models[model] = (day.models[model] || 0) + usage.totalTokens;
  }
}
