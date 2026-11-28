import { type FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { mediaQueue, type JobData } from './queue.js';
import {
  verifyRemoteUrlSafe,
  infoRequestSchema,
  jobRequestSchema,
  formatQualitySchema,
  jobIdParamSchema,
} from './validate.js';
import { getVideoInfo } from './ytdlp.js';
import { config } from './config.js';

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  // ─────────────────────────────────────────────────────────────────────────
  // POST /jobs/info — return video metadata without starting a download
  // ─────────────────────────────────────────────────────────────────────────
  app.post('/jobs/info', async (request, reply) => {
    const parsed = infoRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .status(400)
        .send({ error: 'Invalid request', details: parsed.error.flatten() });
    }

    const urlCheck = await verifyRemoteUrlSafe(parsed.data.url);
    if (!urlCheck.valid) {
      return reply.status(400).send({ error: urlCheck.error });
    }

    try {
      const info = await getVideoInfo(urlCheck.url);

      if (info.isLive) {
        return reply.status(400).send({ error: 'Live streams are not supported' });
      }

      if (info.duration > config.maxDurationSeconds) {
        const maxMin = Math.floor(config.maxDurationSeconds / 60);
        return reply
          .status(400)
          .send({ error: `Video exceeds the maximum duration of ${maxMin} minutes` });
      }

      if (
        info.filesizeApprox &&
        info.filesizeApprox > config.maxFileMb * 1024 * 1024
      ) {
        return reply
          .status(400)
          .send({ error: `Estimated file size exceeds the ${config.maxFileMb} MB limit` });
      }

      return reply.send({
        id: info.id,
        title: info.title,
        thumbnail: info.thumbnail,
        duration: info.duration,
        channel: info.channel,
        platform: info.platform,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      return reply.status(422).send({ error: message });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // POST /jobs — enqueue a conversion job
  // ─────────────────────────────────────────────────────────────────────────
  app.post('/jobs', async (request, reply) => {
    const parsed = jobRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .status(400)
        .send({ error: 'Invalid request', details: parsed.error.flatten() });
    }

    const fq = formatQualitySchema.safeParse({
      format: parsed.data.format,
      quality: parsed.data.quality,
    });
    if (!fq.success) {
      return reply
        .status(400)
        .send({ error: 'Invalid format or quality', details: fq.error.flatten() });
    }

    const urlCheck = await verifyRemoteUrlSafe(parsed.data.url);
    if (!urlCheck.valid) {
      return reply.status(400).send({ error: urlCheck.error });
    }

    const jobId = randomUUID();
    const jobData: JobData = {
      url: urlCheck.url,
      format: parsed.data.format,
      quality: parsed.data.quality,
    };

    await mediaQueue.add('convert', jobData, { jobId });

    return reply.status(201).send({ jobId });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // GET /jobs/:id — poll job status
  // ─────────────────────────────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>('/jobs/:id', async (request, reply) => {
    const idParsed = jobIdParamSchema.safeParse(request.params.id);
    if (!idParsed.success) {
      return reply.status(400).send({ error: 'Invalid job ID' });
    }

    const job = await mediaQueue.getJob(idParsed.data);
    if (!job) {
      return reply.status(404).send({ error: 'Job not found' });
    }

    const state = await job.getState();
    const progress =
      typeof job.progress === 'number' ? job.progress : 0;

    switch (state) {
      case 'completed':
        return reply.send({
          status: 'done' as const,
          progress: 100,
          downloadUrl: job.returnvalue?.downloadUrl ?? null,
          filename: job.returnvalue?.filename ?? null,
          expiresAt: job.returnvalue?.expiresAt ?? null,
        });

      case 'failed':
        return reply.send({
          status: 'error' as const,
          progress: 0,
          error: job.failedReason || 'An unknown error occurred',
        });

      case 'active':
        return reply.send({
          status: 'processing' as const,
          progress,
        });

      default:
        return reply.send({
          status: 'queued' as const,
          progress: 0,
        });
    }
  });
}
