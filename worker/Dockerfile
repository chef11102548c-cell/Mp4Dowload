# ── Stage 1: Build TypeScript ───────────────────────────────────────────────
FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json* tsconfig.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY src ./src
RUN npm run build

# ── Stage 2: Production runtime ─────────────────────────────────────────────
FROM node:22-slim AS runner

ENV NODE_ENV=production

# Install runtime dependencies: ffmpeg, python3 (for yt-dlp), curl, ca-certificates
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    ffmpeg \
    python3 \
  && rm -rf /var/lib/apt/lists/*

# Create dedicated non-root user with fixed UID/GID
RUN groupadd -r -g 1001 worker \
  && useradd -r -u 1001 -g worker -m -d /home/worker -s /usr/sbin/nologin worker \
  && mkdir -p /home/worker/bin /tmp/media-worker /app/scripts \
  && chown -R worker:worker /home/worker /tmp/media-worker /app

# Install latest yt-dlp into user-writable directory so `yt-dlp -U` works without root
RUN curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    -o /home/worker/bin/yt-dlp \
  && chmod 0755 /home/worker/bin/yt-dlp \
  && chown worker:worker /home/worker/bin/yt-dlp

ENV PATH="/home/worker/bin:${PATH}"

WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi \
  && npm cache clean --force

COPY --from=builder --chown=worker:worker /app/dist ./dist
COPY --chown=worker:worker scripts/update-ytdlp.sh ./scripts/update-ytdlp.sh
RUN chmod 0755 ./scripts/update-ytdlp.sh \
  && chown -R worker:worker /app

USER worker

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server.js"]
