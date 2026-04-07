import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Store } from "./store.js";
import { buildLeaderboardStats } from "./leaderboard.js";

const PORT = 3141;
const IDLE_TIMEOUT_MS = 10_000; // shut down 10s after last request

let server: Server | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let onShutdown: (() => void) | null = null;

// Resolve the directory containing this file
const __srcdir = dirname(fileURLToPath(import.meta.url));

export function startServer(store: Store, opts?: { onShutdown?: () => void }): void {
  if (server) return;
  onShutdown = opts?.onShutdown || null;

  const dashboardPath = join(__srcdir, "dashboard.html");

  server = createServer((req, res) => {
    resetIdleTimer();
    const url = new URL(req.url || "/", `http://localhost:${PORT}`);

    if (url.pathname === "/api/stats") {
      const days = parseInt(url.searchParams.get("days") || "30", 10);
      const stats = buildLeaderboardStats(store.getData(), days);
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(JSON.stringify(stats));
      return;
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      try {
        const html = readFileSync(dashboardPath, "utf-8");
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(html);
      } catch (err) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("Failed to load dashboard");
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  });

  server.listen(PORT, "127.0.0.1", () => {
    // Server started silently
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      // Port already in use (another pi instance), that's fine
      server = null;
    }
  });
}

function resetIdleTimer(): void {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => stopServer(), IDLE_TIMEOUT_MS);
}

export function stopServer(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (server) {
    server.close();
    server = null;
    if (onShutdown) {
      onShutdown();
      onShutdown = null;
    }
  }
}

export function isServerRunning(): boolean {
  return server !== null;
}

export function getServerUrl(): string {
  return `http://localhost:${PORT}`;
}
