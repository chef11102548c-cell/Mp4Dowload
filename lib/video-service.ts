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

export async function getYouTubeClient() {
  return Innertube.create({ generate_session_locally: true });
}

export async function fetchYouTubeInfo(url: string): Promise<VideoInfoResponse> {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) {
    throw new Error('ลิงก์ YouTube ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
  }

  const yt = await getYouTubeClient();
  const info = await yt.getBasicInfo(videoId, { client: 'IOS' });
  const basic = info.basic_info;

  const title = basic.title || 'วิดีโอ YouTube';
  const authorName = basic.author || basic.channel?.name || 'youtube';
  const author = authorName.startsWith('@') ? authorName : `@${authorName}`;
  const duration = formatDuration(Number(basic.duration || 0));
  const thumbnails = basic.thumbnail || [];
  const thumbnail = thumbnails[0]?.url || '';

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
    .sort((a, b) => {
      const heightDiff = (b.height || 0) - (a.height || 0);
      if (heightDiff !== 0) return heightDiff;
      const aAvc = a.mime_type?.includes('avc1') ? 1 : 0;
      const bAvc = b.mime_type?.includes('avc1') ? 1 : 0;
      return bAvc - aAvc;
    });

  const best1080 = mp4Videos[0];
  const best720 = mp4Videos.find(
    (f) => (f.height || 0) <= 720 && f.itag !== best1080?.itag
  );

  const options: DownloadOption[] = [];

  if (best1080) {
    const qLabel = best1080.quality_label || `${best1080.height || 1080}p`;
    const maxHeight = best1080.height || 1080;
    const filename = sanitizeFilename(title, 'mp4');
    options.push({
      id: `yt-mp4-${best1080.itag}`,
      format: 'mp4',
      label: `MP4 ${qLabel}`,
      sublabel: 'ความคมชัดสูงสุด',
      downloadUrl: `/api/download?platform=youtube&type=mp4&maxHeight=${maxHeight}&filename=${encodeURIComponent(filename)}&url=${encodeURIComponent(url)}`,
      filename,
      variant: 'primary',
    });
  } else if (combined[0]) {
    const fallback = combined[0];
    const qLabel = fallback.quality_label || `${fallback.height || 360}p`;
    const maxHeight = fallback.height || 360;
    const filename = sanitizeFilename(title, 'mp4');
    options.push({
      id: `yt-mp4-${fallback.itag}`,
      format: 'mp4',
      label: `MP4 ${qLabel}`,
      sublabel: 'พร้อมเสียง',
      downloadUrl: `/api/download?platform=youtube&type=mp4&maxHeight=${maxHeight}&filename=${encodeURIComponent(filename)}&url=${encodeURIComponent(url)}`,
      filename,
      variant: 'primary',
    });
  }

  if (best720) {
    const qLabel = best720.quality_label || `${best720.height || 720}p`;
    const maxHeight = best720.height || 720;
    const filename = sanitizeFilename(`${title}-${qLabel}`, 'mp4');
    options.push({
      id: `yt-mp4-${best720.itag}`,
      format: 'mp4',
      label: `MP4 ${qLabel}`,
      sublabel: 'ขนาดเล็กกว่า',
      downloadUrl: `/api/download?platform=youtube&type=mp4&maxHeight=${maxHeight}&filename=${encodeURIComponent(filename)}&url=${encodeURIComponent(url)}`,
      filename,
      variant: 'primary',
    });
  }

  const filenameMp3 = sanitizeFilename(title, 'mp3');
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
    title,
    author,
    duration,
    thumbnail,
    options,
  };
}
