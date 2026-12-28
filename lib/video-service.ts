import { spawn } from 'node:child_process';
import { chmodSync, createWriteStream, existsSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Innertube } from 'youtubei.js';
import type { DownloadOption, Platform, VideoInfoResponse } from './video-types';

export function detectPlatform(rawUrl: string): Platform | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'tiktok.com' ||
      host.endsWith('.tiktok.com') ||
      host === 'vm.tiktok.com' ||
      host === 'vt.tiktok.com'
    ) {
      return 'tiktok';
    }
    if (
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be'
    ) {
      return 'youtube';
    }
    return null;
  } catch {
    return null;
  }
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id || null;
    }
    if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live')
      ) {
        return parts[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '0:00';
  }
  const secs = Math.floor(totalSeconds);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) {
    return `${h}:${pad(m)}:${pad(s)}`;
  }
  return `${m}:${pad(s)}`;
}

export function sanitizeFilename(name: string, ext: 'mp4' | 'mp3'): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return `${cleaned || 'clipload-video'}.${ext}`;
}

interface TikWmData {
  title?: string;
  cover?: string;
  origin_cover?: string;
  duration?: number;
  play?: string;
  hdplay?: string;
  wmplay?: string;
  music?: string;
  music_info?: {
    play?: string;
    title?: string;
  };
  author?: {
    unique_id?: string;
    nickname?: string;
  };
}

interface TikWmResponse {
  code: number;
  msg?: string;
  data?: TikWmData;
}

export async function fetchTikTokInfo(url: string): Promise<VideoInfoResponse> {
  const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`;
  const res = await fetch(apiUrl, {
    method: 'GET',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error('ไม่สามารถเชื่อมต่อบริการดึงข้อมูล TikTok ได้ในขณะนี้');
  }

  const json = (await res.json()) as TikWmResponse;
  if (json.code !== 0 || !json.data) {
    throw new Error(
      json.msg || 'ไม่พบคลิป TikTok จากลิงก์นี้ กรุณาตรวจสอบลิงก์อีกครั้ง'
    );
  }

  const data = json.data;
  const title = data.title?.trim() || 'วิดีโอ TikTok';
  const authorRaw = data.author?.unique_id || data.author?.nickname || 'tiktok';
  const author = authorRaw.startsWith('@') ? authorRaw : `@${authorRaw}`;
  const duration = formatDuration(data.duration ?? 0);
  const thumbnail = data.cover || data.origin_cover || '';

  const options: DownloadOption[] = [];

  const hdUrl = data.hdplay || data.play;
  const sdUrl = data.play || data.wmplay;
  const mp3Url = data.music || data.music_info?.play;

  if (hdUrl) {
    const filename = sanitizeFilename(title, 'mp4');
    options.push({
      id: 'tiktok-1080p',
      format: 'mp4',
      label: 'MP4 1080p',
      sublabel: 'ไม่มีลายน้ำ',
      downloadUrl: `/api/download?platform=tiktok&type=mp4&filename=${encodeURIComponent(filename)}&mediaUrl=${encodeURIComponent(hdUrl)}`,
      filename,
      variant: 'primary',
    });
  }

  if (sdUrl) {
    const filename = sanitizeFilename(`${title}-720p`, 'mp4');
    options.push({
      id: 'tiktok-720p',
      format: 'mp4',
      label: 'MP4 720p',
      sublabel: 'ขนาดเล็กกว่า',
      downloadUrl: `/api/download?platform=tiktok&type=mp4&filename=${encodeURIComponent(filename)}&mediaUrl=${encodeURIComponent(sdUrl)}`,
      filename,
      variant: 'primary',
    });
  }

  if (mp3Url) {
    const filename = sanitizeFilename(title, 'mp3');
    options.push({
      id: 'tiktok-mp3',
      format: 'mp3',
      label: 'MP3',
      sublabel: 'เฉพาะเสียง',
      downloadUrl: `/api/download?platform=tiktok&type=mp3&filename=${encodeURIComponent(filename)}&mediaUrl=${encodeURIComponent(mp3Url)}`,
      filename,
      variant: 'dark',
    });
  }

  if (options.length === 0) {
    throw new Error('ไม่พบไฟล์สำหรับดาวน์โหลดจากคลิปนี้');
  }

  return {
    platform: 'tiktok',
    title,
    author,
    duration,
    thumbnail,
    options,
  };
}

function parseCookiesText(): string {
  const raw = process.env.YOUTUBE_COOKIES?.trim();
  if (!raw) {
    return '';
  }

  let content = raw;
  if (!raw.includes('\t') && !raw.includes('\n') && !raw.includes('\\n')) {
    try {
      const decoded = Buffer.from(raw, 'base64').toString('utf8');
      if (decoded.includes('\t') || decoded.includes('youtube.com')) {
        content = decoded;
      }
    } catch {
      // Use raw value as-is
    }
  } else if (raw.includes('\\n') && !raw.includes('\n')) {
    content = raw.replace(/\\n/g, '\n');
  }
  return content;
}

export function getYouTubeCookieHeader(): string {
  const content = parseCookiesText();
  if (!content) return '';
  const pairs: string[] = [];
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const cols = trimmed.split('\t');
    if (cols.length >= 7) {
      pairs.push(`${cols[5]}=${cols[6]}`);
    }
  }
  return pairs.join('; ');
}

export async function getYouTubeClient() {
  const cookie = getYouTubeCookieHeader();
  return Innertube.create({
    generate_session_locally: true,
    ...(cookie ? { cookie } : {}),
  });
}

interface YtDlpJsonFormat {
  format_id?: string;
  ext?: string;
  height?: number;
  vcodec?: string;
  acodec?: string;
  format_note?: string;
}

interface YtDlpJsonInfo {
  title?: string;
  uploader?: string;
  channel?: string;
  duration?: number;
  thumbnail?: string;
  formats?: YtDlpJsonFormat[];
}

export function getYouTubeCookiesArgs(): string[] {
  const content = parseCookiesText();
  if (!content) {
    return [];
  }

  const cookiePath = path.join(os.tmpdir(), 'clipload-yt-cookies.txt');
  writeFileSync(cookiePath, content, 'utf8');
  return ['--cookies', cookiePath];
}

/** Proxy for every yt-dlp request to YouTube (metadata and media downloads). */
export function getYouTubeProxyArgs(): string[] {
  const proxy = process.env.YOUTUBE_PROXY?.trim();
  if (!proxy) return [];

  let parsed: URL;
  try {
    parsed = new URL(proxy);
  } catch {
    throw new Error('YOUTUBE_PROXY must be a valid proxy URL');
  }
  if (
    !['http:', 'https:', 'socks4:', 'socks4a:', 'socks5:', 'socks5h:'].includes(
      parsed.protocol
    )
  ) {
    throw new Error('YOUTUBE_PROXY must use http, https, socks4, or socks5');
  }
  return ['--proxy', proxy];
}

export async function ensureYtDlpBinary(): Promise<string> {
  if (process.platform === 'win32') {
    const winBin = path.join(
      process.cwd(),
      'node_modules',
      'youtube-dl-exec',
      'bin',
      'yt-dlp.exe'
    );
    return existsSync(winBin) ? winBin : 'yt-dlp.exe';
  }

  // On Linux serverless environments (e.g. Vercel) without python3, use standalone yt-dlp_linux
  const tmpBin = path.join(os.tmpdir(), 'yt-dlp_linux');
  if (existsSync(tmpBin)) {
    return tmpBin;
  }

  const res = await fetch(
    'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux'
  );
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download yt-dlp_linux (HTTP ${res.status})`);
  }
  const readable = Readable.fromWeb(
    res.body as unknown as import('node:stream/web').ReadableStream
  );
  await pipeline(readable, createWriteStream(tmpBin));
  chmodSync(tmpBin, 0o755);
  return tmpBin;
}

async function fetchYtDlpInfo(url: string): Promise<YtDlpJsonInfo> {
  const bin = await ensureYtDlpBinary();
  const cookieArgs = getYouTubeCookiesArgs();
  const proxyArgs = getYouTubeProxyArgs();

  return new Promise((resolve, reject) => {
    const proc = spawn(
      bin,
      [
        ...cookieArgs,
        ...proxyArgs,
        '--js-runtimes',
        `node:${process.execPath}`,
        '--dump-single-json',
        '--no-warnings',
        '--no-playlist',
        url,
      ],
      { windowsHide: true }
    );
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (c) => {
      stdout += c.toString();
    });
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0 && stdout.trim()) {
        try {
          resolve(JSON.parse(stdout) as YtDlpJsonInfo);
        } catch (err) {
          reject(err);
        }
      } else {
        reject(new Error(stderr.slice(-300) || `yt-dlp exit ${code}`));
      }
    });
  });
}

export async function fetchYouTubeInfo(url: string): Promise<VideoInfoResponse> {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) {
    throw new Error('ลิงก์ YouTube ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
  }

  let title = '';
  let authorName = '';
  let durationSec = 0;
  let thumbnail = '';
  let has1080 = false;
  let bestHeight = 1080;
  let has720 = false;
  let hasFormats = false;

  const tryYtDlp = async () => {
    const ytdlpData = await fetchYtDlpInfo(url);
    const videoFormats = (ytdlpData.formats || []).filter(
      (f) => f.vcodec && f.vcodec !== 'none' && (f.height || 0) <= 1080
    );
    if (videoFormats.length > 0) {
      hasFormats = true;
      title = ytdlpData.title || '';
      authorName = ytdlpData.uploader || ytdlpData.channel || '';
      durationSec = Number(ytdlpData.duration || 0);
      thumbnail = ytdlpData.thumbnail || '';
      const sortedHeights = videoFormats
        .map((f) => f.height || 0)
        .sort((a, b) => b - a);
      bestHeight = sortedHeights[0] || 1080;
      has1080 = true;
      has720 = sortedHeights.some((h) => h <= 720 && h < bestHeight);
    }
  };

  const tryYoutubeJs = async () => {
    const yt = await getYouTubeClient();
    const info = await yt.getBasicInfo(videoId, { client: 'IOS' });
    const basic = info.basic_info;

    const adaptive = info.streaming_data?.adaptive_formats || [];
    const combined = info.streaming_data?.formats || [];

    const mp4Videos = adaptive
      .filter(
        (f) =>
          f.has_video &&
          !f.has_audio &&
          f.url &&
          f.mime_type?.includes('video/mp4') &&
          (f.height || 0) <= 1080
      )
      .sort((a, b) => (b.height || 0) - (a.height || 0));

    if (mp4Videos.length > 0 || combined.length > 0) {
      hasFormats = true;
      title = basic.title || '';
      authorName = basic.author || basic.channel?.name || '';
      durationSec = Number(basic.duration || 0);
      thumbnail = (basic.thumbnail || [])[0]?.url || '';
      if (mp4Videos[0]) {
        has1080 = true;
        bestHeight = mp4Videos[0].height || 1080;
        has720 = mp4Videos.some(
          (f) => (f.height || 0) <= 720 && (f.height || 0) < bestHeight
        );
      } else if (combined[0]) {
        has1080 = true;
        bestHeight = combined[0].height || 360;
      }
    }
  };

  const hasCookies = Boolean(process.env.YOUTUBE_COOKIES?.trim());
  const hasProxy = Boolean(process.env.YOUTUBE_PROXY?.trim());

  if (hasProxy || hasCookies) {
    try {
      await tryYtDlp();
    } catch (err) {
      console.error(
        hasProxy ? '[YouTube yt-dlp proxy request failed]' : '[YouTube yt-dlp error]',
        hasProxy ? undefined : err
      );
    }
    if (!hasFormats && !hasProxy) {
      try {
        await tryYoutubeJs();
      } catch (err) {
        console.error('[YouTube youtubei.js error]', err);
      }
    }
  } else {
    try {
      await tryYoutubeJs();
    } catch (err) {
      console.error('[YouTube youtubei.js error]', err);
    }
    if (!hasFormats) {
      try {
        await tryYtDlp();
      } catch (err) {
        console.error('[YouTube yt-dlp error]', err);
      }
    }
  }

  if (!hasFormats) {
    throw new Error(
      'YouTube บล็อกการดึงข้อมูลจากเซิร์ฟเวอร์ Cloud (Vercel) ชั่วคราว กรุณาลองใหม่อีกครั้ง หรือใช้งานบนเครื่องเซิร์ฟเวอร์ส่วนตัว'
    );
  }

  const finalTitle = title.trim() || 'วิดีโอ YouTube';
  const rawAuthor = authorName.trim() || 'youtube';
  const author = rawAuthor.startsWith('@') ? rawAuthor : `@${rawAuthor}`;
  const duration = formatDuration(durationSec);

  const options: DownloadOption[] = [];

  if (has1080) {
    const filename = sanitizeFilename(finalTitle, 'mp4');
    options.push({
      id: `yt-mp4-${bestHeight}`,
      format: 'mp4',
      label: `MP4 ${bestHeight}p`,
      sublabel: bestHeight >= 1080 ? 'ความคมชัดสูงสุด' : 'พร้อมเสียง',
      downloadUrl: `/api/download?platform=youtube&type=mp4&maxHeight=${bestHeight}&filename=${encodeURIComponent(filename)}&url=${encodeURIComponent(url)}`,
      filename,
      variant: 'primary',
    });
  }

  if (has720) {
    const filename = sanitizeFilename(`${finalTitle}-720p`, 'mp4');
    options.push({
      id: 'yt-mp4-720',
      format: 'mp4',
      label: 'MP4 720p',
      sublabel: 'ขนาดเล็กกว่า',
      downloadUrl: `/api/download?platform=youtube&type=mp4&maxHeight=720&filename=${encodeURIComponent(filename)}&url=${encodeURIComponent(url)}`,
      filename,
      variant: 'primary',
    });
  }

  const filenameMp3 = sanitizeFilename(finalTitle, 'mp3');
  options.push({
    id: 'yt-mp3-auto',
    format: 'mp3',
    label: 'MP3',
    sublabel: 'เฉพาะเสียง',
    downloadUrl: `/api/download?platform=youtube&type=mp3&filename=${encodeURIComponent(filenameMp3)}&url=${encodeURIComponent(url)}`,
    filename: filenameMp3,
    variant: 'dark',
  });

  return {
    platform: 'youtube',
    title: finalTitle,
    author,
    duration,
    thumbnail,
    options,
  };
}
