import Fastify from 'fastify';
import { mkdir } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
import { registerRoutes } from './routes.js';
import { startProcessor } from './processor.js';
import { startCleanupCron, startYtdlpUpdateCron } from './cleanup.js';

function isValidToken(provided: string, expected: string): boolean {
  if (!expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function main(): Promise<void> {
  if (!config.workerSecret) {
    throw new Error('WORKER_SECRET environment variable must be set');
  }

  // Ensure the temp directory exists
  await mkdir(config.tempDir, { recursive: true });

  // ── Fastify instance ────────────────────────────────────────────────────
  const app = Fastify({
    logger: {
      level: 'info',
    },
    trustProxy: true,
    bodyLimit: 1_048_576,            // 1 MB max body — we only receive JSON
  });

  // ── Auth middleware — every request except /health must carry the secret ─
  app.addHook('onRequest', async (request, reply) => {
    if (request.url === '/health') return;

    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return reply.status(401).send({ error: 'Missing authorization' });
    }

    const token = header.slice(7);
    if (!isValidToken(token, config.workerSecret)) {
      return reply.status(401).send({ error: 'Invalid authorization' });
    }
  });

  // ── Health check (no auth) ──────────────────────────────────────────────
  app.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));

  // ── API routes ──────────────────────────────────────────────────────────
  await registerRoutes(app);

  // ── Start the BullMQ processor ──────────────────────────────────────────
  const worker = startProcessor();
  console.log(
    `BullMQ processor started (concurrency: ${config.concurrency})`,
  );

  // ── Start background crons (temp cleanup + daily yt-dlp update) ─────────
  startCleanupCron();
  startYtdlpUpdateCron();

  // ── Graceful shutdown ───────────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    console.log(`\n${signal} received — shutting down…`);
    await worker.close();
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // ── Start listening ─────────────────────────────────────────────────────
  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`Worker HTTP server listening on :${config.port}`);
}

main().catch((err) => {
  console.error('Fatal — failed to start worker:', err);
  process.exit(1);
});
