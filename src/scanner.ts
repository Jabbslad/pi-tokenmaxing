import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import type { Store } from "./store.js";

const SESSIONS_DIR = join(homedir(), ".pi", "agent", "sessions");

interface SessionEntry {
  type: string;
  id?: string;
  message?: {
    role: string;
    usage?: {
      input: number;
      output: number;
      cacheRead: number;
      cacheWrite: number;
      totalTokens: number;
      cost: { total: number };
    };
    model?: string;
    provider?: string;
    timestamp?: number;
  };
}

export function scanAllSessions(store: Store, userName: string): { scanned: number; skipped: number } {
  let scanned = 0;
  let skipped = 0;

  if (!existsSync(SESSIONS_DIR)) return { scanned, skipped };

  const projectDirs = readdirSync(SESSIONS_DIR, { withFileTypes: true });

  for (const dir of projectDirs) {
    if (!dir.isDirectory()) continue;
    const projectPath = join(SESSIONS_DIR, dir.name);
    const files = readdirSync(projectPath, { withFileTypes: true });

    for (const file of files) {
      if (!file.name.endsWith(".jsonl")) continue;
      const filePath = join(projectPath, file.name);

      try {
        const result = scanSessionFile(filePath, store, userName);
        if (result === "scanned") scanned++;
        else skipped++;
      } catch {
        skipped++;
      }
    }
  }

  return { scanned, skipped };
}

function scanSessionFile(
  filePath: string,
  store: Store,
  userName: string,
): "scanned" | "skipped" {
  const content = readFileSync(filePath, "utf-8");
  const lines = content.trim().split("\n");
  if (lines.length === 0) return "skipped";

  // Parse header to get session ID
  let sessionId: string | undefined;
  try {
    const header = JSON.parse(lines[0]);
    if (header.type === "session" && header.id) {
      sessionId = header.id;
    }
  } catch {
    return "skipped";
  }

  if (!sessionId) return "skipped";
  if (store.isSessionScanned(sessionId)) return "skipped";

  let sessionCounted = false;

  for (let i = 1; i < lines.length; i++) {
    try {
      const entry: SessionEntry = JSON.parse(lines[i]);
      if (
        entry.type === "message" &&
        entry.message?.role === "assistant" &&
        entry.message.usage
      ) {
        const msg = entry.message;
        const date = msg.timestamp
          ? new Date(msg.timestamp).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10);
        const model = msg.model || "unknown";

        store.addTokens(userName, date, msg.usage, model, !sessionCounted);
        sessionCounted = true;
      }
    } catch {
      // skip malformed lines
    }
  }

  store.markSessionScanned(sessionId);
  return "scanned";
}
