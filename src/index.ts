import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import type { AssistantMessage } from "@mariozechner/pi-ai";
import { userInfo, hostname } from "node:os";
import { Store } from "./store.js";
import { scanAllSessions } from "./scanner.js";
import { formatTokens, getRank, buildLeaderboardStats } from "./leaderboard.js";
import { startServer, stopServer, getServerUrl } from "./server.js";

export default function tokenMaxxing(pi: ExtensionAPI) {
  const store = new Store();
  const userName = process.env.PI_TOKENMAXXING_USER || userInfo().username;
  let sessionTokens = 0;
  let sessionCost = 0;

  pi.on("session_start", async (_event, ctx) => {
    // Scan existing sessions in the background
    try {
      const { scanned } = scanAllSessions(store, userName);
      if (scanned > 0) {
        store.save();
      }
    } catch (err) {
      // Non-fatal: scanning failure shouldn't break the session
    }

    // Reset session counters
    sessionTokens = 0;
    sessionCost = 0;

    // Set initial status
    updateStatus(ctx);
  });

  pi.on("turn_end", async (event, ctx) => {
    if (event.message?.role === "assistant") {
      const msg = event.message as AssistantMessage;
      if (msg.usage) {
        const today = new Date().toISOString().slice(0, 10);
        const model = msg.model || "unknown";
        const provider = msg.provider || "unknown";
        const stopReason = msg.stopReason || "unknown";

        // Extract tool calls from content
        const toolCalls: Record<string, number> = {};
        if (msg.content) {
          for (const block of msg.content) {
            if (block.type === "toolCall" && "name" in block) {
              toolCalls[block.name] = (toolCalls[block.name] || 0) + 1;
            }
          }
        }

        // Get project name from cwd
        const cwd = ctx.cwd || process.cwd();
        const project = cwd.split("/").pop() || "unknown";

        store.addTokens(userName, today, {
          usage: msg.usage,
          model,
          provider,
          stopReason,
          toolCalls,
          project,
          countSession: false,
        });
        store.save();

        sessionTokens += msg.usage.totalTokens;
        sessionCost += msg.usage.cost.total;
        updateStatus(ctx);
      }
    }
  });

  pi.on("session_shutdown", async () => {
    stopServer();
  });

  function updateStatus(ctx: { ui: { setStatus: (id: string, text: string) => void; theme: any }; hasUI: boolean }) {
    if (!ctx.hasUI) return;
    const theme = ctx.ui.theme;
    const stats = buildLeaderboardStats(store.getData(), 30);
    const user = stats.users.find(u => u.name === userName);
    const monthTokens = user?.totalTokens || 0;
    const { badge, rank } = getRank(monthTokens);

    const parts = [
      theme.fg("accent", `🔥 ${formatTokens(sessionTokens)}`),
      theme.fg("dim", "session"),
      theme.fg("dim", "│"),
      theme.fg("accent", formatTokens(monthTokens)),
      theme.fg("dim", "30d"),
      theme.fg("dim", "│"),
      `${badge} ${theme.fg("dim", rank)}`,
    ];

    ctx.ui.setStatus("tokenmaxing", parts.join(" "));
  }

  function openLeaderboard(ctx: any) {
    startServer(store, {
      onShutdown: () => ctx.ui.notify("🏆 Leaderboard server stopped", "info"),
    });
    const url = getServerUrl();

    const platform = process.platform;
    const cmd = platform === "darwin" ? "open" : "xdg-open";
    pi.exec(cmd, [url], { timeout: 5000 }).catch(() => {});

    ctx.ui.notify(`🏆 Leaderboard: ${url}`, "info");
  }

  // Register /leaderboard command
  pi.registerCommand("leaderboard", {
    description: "Open the TokenMaxxing leaderboard in your browser",
    handler: async (_args, ctx) => openLeaderboard(ctx),
  });

  // Alias
  pi.registerCommand("tokenmaxxing", {
    description: "Open the TokenMaxxing leaderboard (alias for /leaderboard)",
    handler: async (_args, ctx) => openLeaderboard(ctx),
  });

  // Import command for multi-user
  pi.registerCommand("leaderboard-import", {
    description: "Import token data from another user's data.json",
    handler: async (args, ctx) => {
      if (!args) {
        ctx.ui.notify("Usage: /leaderboard-import <path-to-data.json>", "warning");
        return;
      }

      try {
        const { readFileSync } = await import("node:fs");
        const { resolve } = await import("node:path");
        const filePath = resolve(ctx.cwd, args.trim());
        const raw = readFileSync(filePath, "utf-8");
        const imported = JSON.parse(raw);

        if (!imported.users) {
          ctx.ui.notify("Invalid data file: no users found", "error");
          return;
        }

        // Merge imported users into store
        const currentData = store.getData();
        let usersImported = 0;

        for (const [userId, userData] of Object.entries(imported.users) as [string, any][]) {
          if (!currentData.users[userId]) {
            currentData.users[userId] = userData;
            usersImported++;
          } else {
            // Merge daily data
            const existing = currentData.users[userId];
            for (const [date, dayData] of Object.entries(userData.daily) as [string, any][]) {
              if (!existing.daily[date]) {
                existing.daily[date] = dayData;
              }
            }
            usersImported++;
          }
        }

        store.save();
        ctx.ui.notify(`✅ Imported data for ${usersImported} user(s)`, "info");
      } catch (err) {
        ctx.ui.notify(`Failed to import: ${err}`, "error");
      }
    },
  });
}
