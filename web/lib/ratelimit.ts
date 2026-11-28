import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

// ---------------------------------------------------------------------------
// Lazy Upstash Redis & Ratelimit initialization (safe during `next build`)
// ---------------------------------------------------------------------------
let infoLimiterInstance: Ratelimit | null = null;
let convertLimiterInstance: Ratelimit | null = null;

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    return null;
  }
  return new Redis({ url, token });
}

export async function checkInfoRateLimit(key: string): Promise<{ success: boolean }> {
  if (!infoLimiterInstance) {
    const redis = getRedis();
    if (!redis) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Rate limit Redis is not configured');
      }
      return { success: true };
    }
    infoLimiterInstance = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(30, '1 h'),
      analytics: false,
      prefix: 'rl:info',
    });
  }
  return infoLimiterInstance.limit(key);
}

export async function checkConvertRateLimit(key: string): Promise<{ success: boolean }> {
  if (!convertLimiterInstance) {
    const redis = getRedis();
    if (!redis) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Rate limit Redis is not configured');
      }
      return { success: true };
    }
    convertLimiterInstance = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, '1 h'),
      analytics: false,
      prefix: 'rl:convert',
    });
  }
  return convertLimiterInstance.limit(key);
}

// ---------------------------------------------------------------------------
// Helper: hash an IP so we don't store raw IPs in Redis
// ---------------------------------------------------------------------------
export async function hashIP(ip: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(ip + (process.env.WORKER_SECRET || 'salt'));
  const hash = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hash);
  return Array.from(bytes.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
