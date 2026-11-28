import { z } from 'zod';
import { URL } from 'node:url';
import { isIP } from 'node:net';

// ---------------------------------------------------------------------------
// Same whitelist as the worker — defense-in-depth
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

const REJECTED_PATTERNS: RegExp[] = [
  /[?&]list=/i,
  /\/playlist\b/i,
  /\/channel\b/i,
  /\/c\//i,
  /\/live\b/i,
  /\/streams\b/i,
];

function isPrivateIP(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!isIP(normalized)) return false;
  const v4 = normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;
  if (isIP(v4) === 4) {
    const p = v4.split('.').map(Number);
    if (p.length !== 4) return true;
    if (p[0] === 10) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 127) return true;
    if (p[0] === 0) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    if (p[0] >= 224) return true;
    return false;
  }
  return (
    normalized === '::' ||
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('ff')
  );
}

export type UrlResult =
  | { valid: true; url: string }
  | { valid: false; error: string };

export function validateMediaUrl(raw: string): UrlResult {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { valid: false, error: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTP/HTTPS URLs are allowed' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Invalid URL' };
  }

  if (isPrivateIP(parsed.hostname)) {
    return { valid: false, error: 'Invalid URL' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return { valid: false, error: 'Only YouTube and TikTok links are supported' };
  }

  const full = parsed.pathname + parsed.search;
  for (const p of REJECTED_PATTERNS) {
    if (p.test(full)) {
      return { valid: false, error: 'Playlists, channels, and live streams are not supported' };
    }
  }

  if (host.includes('youtube.com') || host === 'youtu.be') {
    const isWatch = /[?&]v=[\w-]+/.test(parsed.search);
    const isShort = host === 'youtu.be' && /^\/[\w-]+/.test(parsed.pathname);
    const isShorts = /^\/shorts\/[\w-]+/.test(parsed.pathname);
    const isEmbed = /^\/embed\/[\w-]+/.test(parsed.pathname);

    if (!isWatch && !isShort && !isShorts && !isEmbed) {
      return { valid: false, error: 'Please provide a valid YouTube video URL' };
    }
  }

  if (host.includes('tiktok.com')) {
    const isTikTokVideo = /\/@[^/]+\/video\/\d+/.test(parsed.pathname);
    const isShortLink =
      host === 'vm.tiktok.com' ||
      /^\/[A-Za-z0-9]+\/?$/.test(parsed.pathname);
    const isTikTokPhoto = /\/@[^/]+\/photo\/\d+/.test(parsed.pathname);

    if (!isTikTokVideo && !isShortLink && !isTikTokPhoto) {
      return { valid: false, error: 'Please provide a valid TikTok video URL' };
    }
  }

  return { valid: true, url: parsed.toString() };
}

// Zod schemas for API request bodies
export const infoBodySchema = z.object({
  url: z.string().url().max(2048),
  turnstileToken: z.string().min(1),
});

export const convertBodySchema = z.discriminatedUnion('format', [
  z.object({
    url: z.string().url().max(2048),
    format: z.literal('mp4'),
    quality: z.enum(['360', '720', '1080']),
    turnstileToken: z.string().min(1),
    acceptedTerms: z.literal(true),
  }),
  z.object({
    url: z.string().url().max(2048),
    format: z.literal('mp3'),
    quality: z.enum(['128', '192', '320']),
    turnstileToken: z.string().min(1),
    acceptedTerms: z.literal(true),
  }),
]);
