import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { config } from './config.js';

// ---------------------------------------------------------------------------
// Redis connection factory – each consumer (Queue / Worker) gets its own
// connection so they don't interfere with each other's blocking calls.
// ---------------------------------------------------------------------------
export function createRedisConnection(): IORedis {
  return new IORedis(config.redisUrl, {
    maxRetriesPerRequest: null, // required by BullMQ
    enableReadyCheck: false,
  });
}

// ---------------------------------------------------------------------------
// Shared queue instance (used by the HTTP routes to add & query jobs)
// ---------------------------------------------------------------------------
export const mediaQueue = new Queue<JobData, JobResult>('media-convert', {
  connection: createRedisConnection(),
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: { age: 3600 },   // keep completed jobs 1 h for status polling
    removeOnFail: { age: 3600 },
  },
});

// ---------------------------------------------------------------------------
// Type definitions shared between queue and processor
// ---------------------------------------------------------------------------
export interface JobData {
  url: string;
  format: 'mp4' | 'mp3';
  quality: string;
}

export interface JobResult {
  downloadUrl: string;
  filename: string;
  expiresAt: string;
}
