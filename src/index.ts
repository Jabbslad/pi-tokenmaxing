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

    // Start the web server
    startServer(store);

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
        store.addTokens(userName, today, msg.usage, msg.model || "unknown");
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

  // Register /leaderboard command
  pi.registerCommand("leaderboard", {
    description: "Open the TokenMaxxing leaderboard in your browser",
    handler: async (_args, ctx) => {
      startServer(store);
      const url = getServerUrl();

      // Try to open browser
      const platform = process.platform;
      const cmd = platform === "darwin" ? "open" : "xdg-open";
      try {
        await pi.exec(cmd, [url], { timeout: 5000 });
      } catch {
        // Fallback: just show the URL
      }

      ctx.ui.notify(`🏆 Leaderboard: ${url}`, "info");
    },
  });

  // Alias
  pi.registerCommand("tokenmaxxing", {
    description: "Open the TokenMaxxing leaderboard (alias for /leaderboard)",
    handler: async (args, ctx) => {
      const commands = pi.getCommands();
      const lb = commands.find(c => c.name === "leaderboard");
      if (lb) {
        startServer(store);
        const url = getServerUrl();
        const platform = process.platform;
        const cmd = platform === "darwin" ? "open" : "xdg-open";
        try {
          await pi.exec(cmd, [url], { timeout: 5000 });
        } catch {}
        ctx.ui.notify(`🏆 Leaderboard: ${url}`, "info");
      }
    },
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
