import { z } from 'zod';
import { URL } from 'node:url';
import { isIP } from 'node:net';
import { lookup } from 'node:dns/promises';

// ---------------------------------------------------------------------------
// Domain whitelist
// ---------------------------------------------------------------------------
const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'tiktok.com',
  'www.tiktok.com',
  'vm.tiktok.com',
]);

// Patterns that indicate playlists, channels, or live streams (YouTube)
const REJECTED_PATH_PATTERNS: RegExp[] = [
  /[?&]list=/i,
  /\/playlist\b/i,
  /\/channel\b/i,
  /\/c\//i,
  /\/live\b/i,
  /\/streams\b/i,
];

// ---------------------------------------------------------------------------
// SSRF prevention – reject private / reserved IPs (IPv4 & IPv6)
// ---------------------------------------------------------------------------
export function isPrivateIP(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!isIP(normalized)) return false;

  // Strip IPv4-mapped IPv6 prefix (::ffff:127.0.0.1)
  const v4 = normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;

  if (isIP(v4) === 4) {
    const parts = v4.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 10) return true;                          // 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
    if (a === 192 && b === 168) return true;             // 192.168.0.0/16
    if (a === 127) return true;                          // 127.0.0.0/8
    if (a === 0) return true;                            // 0.0.0.0/8
    if (a === 169 && b === 254) return true;             // link-local / cloud metadata
    if (a === 100 && b >= 64 && b <= 127) return true;   // CGNAT 100.64.0.0/10
    if (a >= 224) return true;                           // multicast / reserved
    return false;
  }

  // IPv6 reserved / private checks
  if (
    normalized === '::' ||
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('ff')
  ) {
    return true;
  }

  return false;
}

// ---------------------------------------------------------------------------
// URL validator
// ---------------------------------------------------------------------------
export type UrlValidation =
  | { valid: true; url: string }
  | { valid: false; error: string };

export function validateMediaUrl(raw: string): UrlValidation {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { valid: false, error: 'Invalid URL format' };
  }

  // Protocol check
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTP/HTTPS URLs are allowed' };
  }

  // Reject credentials in URL (e.g. https://user@youtube.com)
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Credentials in URL are not allowed' };
  }

  // SSRF check
  if (isPrivateIP(parsed.hostname)) {
    return { valid: false, error: 'Private/internal URLs are not allowed' };
  }

  // Domain check
  if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      valid: false,
      error: 'Domain not supported. Only YouTube and TikTok links are allowed.',
    };
  }

  const fullPath = parsed.pathname + parsed.search;

  // YouTube-specific checks
  if (
    parsed.hostname.includes('youtube.com') ||
    parsed.hostname === 'youtu.be'
  ) {
    for (const pattern of REJECTED_PATH_PATTERNS) {
      if (pattern.test(fullPath)) {
        return {
          valid: false,
          error:
            'Playlists, channels, and live streams are not supported. Please provide a single video URL.',
        };
      }
    }

    // Must look like a watch page or short URL
    const isWatch = /[?&]v=[\w-]+/.test(parsed.search);
    const isShort = parsed.hostname === 'youtu.be' && /^\/[\w-]+/.test(parsed.pathname);
    const isShorts = /^\/shorts\/[\w-]+/.test(parsed.pathname);
    const isEmbed = /^\/embed\/[\w-]+/.test(parsed.pathname);

    if (!isWatch && !isShort && !isShorts && !isEmbed) {
      return {
        valid: false,
        error: 'Please provide a valid YouTube video URL.',
      };
    }
  }

  // TikTok-specific checks
  if (parsed.hostname.includes('tiktok.com')) {
    const isTikTokVideo = /\/@[^/]+\/video\/\d+/.test(parsed.pathname);
    const isShortLink =
      parsed.hostname === 'vm.tiktok.com' ||
      /^\/[A-Za-z0-9]+\/?$/.test(parsed.pathname);
    const isTikTokPhoto = /\/@[^/]+\/photo\/\d+/.test(parsed.pathname);

    if (!isTikTokVideo && !isShortLink && !isTikTokPhoto) {
      return {
        valid: false,
        error: 'Please provide a valid TikTok video URL.',
      };
    }
  }

  return { valid: true, url: parsed.toString() };
}

// ---------------------------------------------------------------------------
// Async SSRF check: DNS resolution & HTTP redirect target verification
// ---------------------------------------------------------------------------
async function assertHostNotPrivate(hostname: string): Promise<void> {
  if (isPrivateIP(hostname)) {
    throw new Error('Private/internal URLs are not allowed');
  }
  const records = await lookup(hostname, { all: true }).catch(() => null);
  if (!records || records.length === 0) {
    throw new Error('Could not resolve media hostname');
  }
  for (const record of records) {
    if (isPrivateIP(record.address)) {
      throw new Error('Private/internal network targets are not allowed');
    }
  }
}

export async function verifyRemoteUrlSafe(initialUrl: string): Promise<UrlValidation> {
  const staticCheck = validateMediaUrl(initialUrl);
  if (!staticCheck.valid) return staticCheck;

  let currentUrl = staticCheck.url;

  try {
    for (let hop = 0; hop < 3; hop++) {
      const parsed = new URL(currentUrl);
      if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
        return { valid: false, error: 'Redirects to unsupported domains are not allowed' };
      }
      await assertHostNotPrivate(parsed.hostname);

      const res = await fetch(currentUrl, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);

      if (!res) break;

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) break;

        const nextUrl = new URL(location, currentUrl);
        if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') {
          return { valid: false, error: 'Invalid redirect protocol' };
        }
        if (!ALLOWED_HOSTS.has(nextUrl.hostname.toLowerCase())) {
          return { valid: false, error: 'Redirects to unsupported domains are not allowed' };
        }
        await assertHostNotPrivate(nextUrl.hostname);
        currentUrl = nextUrl.toString();
        continue;
      }

      break;
    }

    return { valid: true, url: staticCheck.url };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Invalid media URL';
    return { valid: false, error: msg };
  }
}

// ---------------------------------------------------------------------------
// Zod schemas for request validation
// ---------------------------------------------------------------------------
export const infoRequestSchema = z.object({
  url: z.string().url().max(2048),
});

export const jobRequestSchema = z.object({
  url: z.string().url().max(2048),
  format: z.enum(['mp4', 'mp3']),
  quality: z.string(),
});

export const formatQualitySchema = z.discriminatedUnion('format', [
  z.object({
    format: z.literal('mp4'),
    quality: z.enum(['360', '720', '1080']),
  }),
  z.object({
    format: z.literal('mp3'),
    quality: z.enum(['128', '192', '320']),
  }),
]);

export const jobIdParamSchema = z.string().uuid();
