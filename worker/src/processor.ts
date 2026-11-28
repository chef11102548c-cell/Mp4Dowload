import { Worker as BullWorker, Job } from 'bullmq';
import { rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { createRedisConnection, type JobData, type JobResult } from './queue.js';
import { verifyRemoteUrlSafe } from './validate.js';
import { getVideoInfo, downloadMedia } from './ytdlp.js';
import { uploadFile, getPresignedUrl } from './storage.js';
import { config } from './config.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Strip non-ASCII and dangerous characters, then truncate. */
function sanitizeFilename(name: string, fallbackId?: string): string {
  const cleaned = name
    .replace(/[^\w\s\-().&+,]/g, '')
    .replace(/\s+/g, '_')
    .substring(0, 200)
    .trim();
  return cleaned || (fallbackId ? `media_${fallbackId}` : 'download');
}

/** Safely remove a directory tree, ignoring errors. */
async function cleanup(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Job processor
// ---------------------------------------------------------------------------
async function processJob(job: Job<JobData, JobResult>): Promise<JobResult> {
  const { url, format, quality } = job.data;
  const jobDir = path.join(config.tempDir, job.id!);

  const abortController = new AbortController();
  const timeoutTimer = setTimeout(() => {
    abortController.abort();
  }, config.jobTimeoutSeconds * 1000);

  try {
    // ── 1. Validate URL + SSRF/redirect check (defense-in-depth) ────────
    await job.updateProgress(2);
    const validation = await verifyRemoteUrlSafe(url);
    if (!validation.valid) throw new Error(validation.error);

    // ── 2. Quick metadata check ─────────────────────────────────────────
    await job.updateProgress(5);
    const info = await getVideoInfo(validation.url, abortController.signal);

    if (info.isLive) {
      throw new Error('Live streams cannot be downloaded');
    }
    if (info.duration > config.maxDurationSeconds) {
      const maxMin = Math.floor(config.maxDurationSeconds / 60);
      throw new Error(`Video exceeds the maximum duration of ${maxMin} minutes`);
    }
    if (
      info.filesizeApprox &&
      info.filesizeApprox > config.maxFileMb * 1024 * 1024
    ) {
      throw new Error(`Estimated file size exceeds the ${config.maxFileMb} MB limit`);
    }

    // ── 3. Download with yt-dlp ─────────────────────────────────────────
    await job.updateProgress(10);
    const outputFile = await downloadMedia({
      url: validation.url,
      format,
      quality,
      outputDir: jobDir,
      signal: abortController.signal,
      onProgress(percent) {
        // Map yt-dlp 0-100 → job progress 10-80
        const mapped = Math.round(10 + percent * 0.7);
        void job.updateProgress(Math.min(mapped, 80)).catch(() => {});
      },
    });

    // ── 4. Post-download size check ─────────────────────────────────────
    await job.updateProgress(80);
    const fileStat = await stat(outputFile).catch(() => null);
    if (!fileStat) {
      throw new Error('Download completed but the output file was not found');
    }
    if (fileStat.size > config.maxFileMb * 1024 * 1024) {
      throw new Error(`Output file exceeds the ${config.maxFileMb} MB limit`);
    }

    // ── 5. Upload to Cloudflare R2 ──────────────────────────────────────
    await job.updateProgress(85);
    const ext = format === 'mp4' ? 'mp4' : 'mp3';
    const contentType = format === 'mp4' ? 'video/mp4' : 'audio/mpeg';
    const safeName = sanitizeFilename(info.title, info.id);
    const r2Key = `${job.id}/${safeName}.${ext}`;
    const downloadFilename = `${safeName}.${ext}`;

    await uploadFile(outputFile, r2Key, contentType, downloadFilename);

    // ── 6. Generate presigned URL ───────────────────────────────────────
    await job.updateProgress(95);
    const downloadUrl = await getPresignedUrl(r2Key);
    const expiresAt = new Date(
      Date.now() + config.presignedUrlExpirySeconds * 1000,
    ).toISOString();

    // ── 7. Cleanup local temp files ─────────────────────────────────────
    await cleanup(jobDir);
    await job.updateProgress(100);

    return { downloadUrl, filename: downloadFilename, expiresAt };
  } catch (err) {
    await cleanup(jobDir);
    throw err;
  } finally {
    clearTimeout(timeoutTimer);
  }
}

// ---------------------------------------------------------------------------
// Start the BullMQ worker
// ---------------------------------------------------------------------------
export function startProcessor(): BullWorker<JobData, JobResult> {
  const worker = new BullWorker<JobData, JobResult>(
    'media-convert',
    processJob,
    {
      connection: createRedisConnection(),
      concurrency: config.concurrency,
    },
  );

  worker.on('completed', (job) => {
    console.log(`✓ Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`✗ Job ${job?.id} failed: ${err.message}`);
  });

  worker.on('error', (err) => {
    console.error('Worker error:', err.message);
  });

  return worker;
}
