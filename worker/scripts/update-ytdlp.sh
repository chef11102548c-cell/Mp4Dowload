#!/usr/bin/env sh
set -eu

# Update yt-dlp either directly (inside container) or via docker compose (from VPS host cron)
if command -v yt-dlp >/dev/null 2>&1; then
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] Updating yt-dlp inside container..."
  yt-dlp -U
  yt-dlp --version
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
COMPOSE_FILE="$SCRIPT_DIR/../docker-compose.yml"

if command -v docker >/dev/null 2>&1 && [ -f "$COMPOSE_FILE" ]; then
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] Updating yt-dlp in worker container..."
  docker compose -f "$COMPOSE_FILE" exec -T worker yt-dlp -U
  docker compose -f "$COMPOSE_FILE" exec -T worker yt-dlp --version
  exit 0
fi

echo "Error: Neither yt-dlp nor docker compose worker container was found." >&2
exit 1
