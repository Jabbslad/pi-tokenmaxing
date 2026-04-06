# 🏆 TokenMaxxing

A Pi extension that tracks AI token usage across all sessions and serves a web-based leaderboard with charts — inspired by Meta's internal "Claudeonomics" leaderboard.

## Features

- **Automatic tracking** — Scans all Pi session files and tracks live usage
- **Web dashboard** — Charts showing daily tokens, model breakdown, cost trends, and activity heatmap
- **Leaderboard** — Ranked table with fun titles (Token Dabbler → Gigachad Maxxer)
- **Live status** — Footer shows current session tokens and rank
- **Multi-user** — Import data from teammates for competitive leaderboards

## Installation

### As a Pi package (recommended)

Add to your Pi settings (`~/.pi/agent/settings.json`):

```json
{
  "packages": [
    "/path/to/pi-tokenmaxing"
  ]
}
```

### Quick test

```bash
pi -e /path/to/pi-tokenmaxing/src/index.ts
```

## Usage

### Commands

| Command | Description |
|---------|-------------|
| `/leaderboard` | Open the web dashboard in your browser |
| `/tokenmaxxing` | Alias for `/leaderboard` |
| `/leaderboard-import <path>` | Import another user's `data.json` |

### Dashboard

The dashboard runs at `http://localhost:3141` and includes:

- 📊 **Daily Token Usage** — Stacked bar chart (input vs output)
- 🤖 **Model Breakdown** — Donut chart by model
- 💰 **Cost Over Time** — Line chart with cumulative spend
- 🗓️ **Activity Heatmap** — GitHub-style contribution grid
- 🏆 **Leaderboard Table** — Ranked by total tokens

### Rank Titles

| Tokens (30d) | Badge | Title |
|-------------|-------|-------|
| < 1M | 🌱 | Token Dabbler |
| 1M – 10M | 🥉 | Prompt Jockey |
| 10M – 100M | 🥈 | Context Gorger |
| 100M – 1B | 🥇 | TokenMaxxer |
| 1B+ | 👑 | Gigachad Maxxer |

## Configuration

Set `PI_TOKENMAXXING_USER` env var to override the username (defaults to OS username).

## Data

Token data is stored at `~/.pi/agent/tokenmaxing/data.json`. Share this file with teammates to build a multi-user leaderboard.

## How It Works

1. On session start, scans all existing Pi session JSONL files
2. Extracts `usage` data from assistant messages (tokens, cost, model)
3. Aggregates by user and day
4. Serves a web dashboard via local HTTP server (port 3141)
5. Tracks new usage in real-time as you use Pi
