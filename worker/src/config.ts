import 'dotenv/config';

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  workerSecret: process.env.WORKER_SECRET || '',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  r2: {
    accountId: process.env.R2_ACCOUNT_ID || '',
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
    bucket: process.env.R2_BUCKET || 'media-downloads',
  },
  maxDurationSeconds: parseInt(process.env.MAX_DURATION_SECONDS || '1800', 10),
  maxFileMb: parseInt(process.env.MAX_FILE_MB || '500', 10),
  jobTimeoutSeconds: parseInt(process.env.JOB_TIMEOUT_SECONDS || '600', 10),
  concurrency: parseInt(process.env.CONCURRENCY || '2', 10),
  presignedUrlExpirySeconds: 20 * 60, // 20 minutes
  tempDir: process.env.TEMP_DIR || '/tmp/media-worker',
} as const;
