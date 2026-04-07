import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import type { Store } from "./store.js";

const SESSIONS_DIR = join(homedir(), ".pi", "agent", "sessions");

interface UsageData {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  totalTokens: number;
  cost: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    total: number;
  };
}

interface ContentBlock {
  type: string;
  name?: string;
}

interface SessionEntry {
  type: string;
  id?: string;
  cwd?: string;
  message?: {
    role: string;
    usage?: UsageData;
    model?: string;
    provider?: string;
    timestamp?: number;
    stopReason?: string;
    content?: ContentBlock[];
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

function extractProjectName(cwd: string): string {
  // Extract a readable project name from the cwd path
  // e.g. /home/user/dev/myproject -> myproject
  const parts = cwd.replace(/\/+$/, "").split("/");
  return parts[parts.length - 1] || cwd;
}

function scanSessionFile(
  filePath: string,
  store: Store,
  userName: string,
): "scanned" | "skipped" {
  const content = readFileSync(filePath, "utf-8");
  const lines = content.trim().split("\n");
  if (lines.length === 0) return "skipped";

  // Parse header to get session ID and project
  let sessionId: string | undefined;
  let projectName: string = "unknown";
  try {
    const header = JSON.parse(lines[0]);
    if (header.type === "session" && header.id) {
      sessionId = header.id;
      if (header.cwd) {
        projectName = extractProjectName(header.cwd);
      }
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
        const provider = msg.provider || "unknown";
        const stopReason = msg.stopReason || "unknown";

        // Extract tool call names from content
        const toolCalls: Record<string, number> = {};
        if (msg.content) {
          for (const block of msg.content) {
            if (block.type === "toolCall" && block.name) {
              toolCalls[block.name] = (toolCalls[block.name] || 0) + 1;
            }
          }
        }

        store.addTokens(userName, date, {
          usage: msg.usage,
          model,
          provider,
          stopReason,
          toolCalls,
          project: projectName,
          countSession: !sessionCounted,
        });
        sessionCounted = true;
      }
    } catch {
      // skip malformed lines
    }
  }

  store.markSessionScanned(sessionId);
  return "scanned";
}
