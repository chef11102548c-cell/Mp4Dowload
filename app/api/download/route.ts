import { spawn } from 'node:child_process';
import { createReadStream, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import ffmpegPath from 'ffmpeg-static';
import { NextRequest, NextResponse } from 'next/server';
import {
  extractYouTubeVideoId,
  getYouTubeClient,
  sanitizeFilename,
} from '@/lib/video-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAllowedMediaHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return (
      host.endsWith('tiktokcdn.com') ||
      host.endsWith('tiktokcdn-us.com') ||
      host.endsWith('tiktokv.com') ||
      host.endsWith('tiktok.com') ||
      host.endsWith('tikwm.com') ||
      host.endsWith('muscdn.com') ||
      host.endsWith('byteoversea.com') ||
      host.endsWith('ibytedtos.com')
    );
  } catch {
    return false;
  }
}

function buildContentDisposition(filename: string): string {
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, '_') || 'clip';
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

function runFfmpeg(args: string[]): Promise<void> {
  const bin = ffmpegPath;
  if (!bin) {
    return Promise.reject(new Error('ไม่พบ ffmpeg สำหรับรวมไฟล์วิดีโอ'));
  }
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-300)}`));
      }
    });
  });
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const platform = searchParams.get('platform');
  const type = searchParams.get('type') === 'mp3' ? 'mp3' : 'mp4';
  const rawFilename = searchParams.get('filename') || `clipload.${type}`;
  const filename = sanitizeFilename(
    rawFilename.replace(/\.(mp4|mp3)$/i, ''),
    type
  );
  const contentType = type === 'mp3' ? 'audio/mpeg' : 'video/mp4';

  try {
    if (platform === 'tiktok') {
      const mediaUrl = searchParams.get('mediaUrl') || '';
      if (!mediaUrl || !isAllowedMediaHost(mediaUrl)) {
        return NextResponse.json(
          { error: 'ลิงก์ไฟล์ไม่ถูกต้องหรือไม่รองรับ' },
          { status: 400 }
        );
      }

      const upstream = await fetch(mediaUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://www.tiktok.com/',
        },
      });

      if (!upstream.ok || !upstream.body) {
        return NextResponse.json(
          { error: 'ไม่สามารถดาวน์โหลดไฟล์จากต้นทางได้' },
          { status: 502 }
        );
      }

      const headers = new Headers();
      headers.set('Content-Type', contentType);
      headers.set('Content-Disposition', buildContentDisposition(filename));
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        headers.set('Content-Length', contentLength);
      }

      return new NextResponse(upstream.body, { status: 200, headers });
    }

    if (platform === 'youtube') {
      const url = searchParams.get('url') || '';
      const itagParam = searchParams.get('itag');
      const videoId = extractYouTubeVideoId(url);
      if (!videoId) {
        return NextResponse.json(
          { error: 'ลิงก์ YouTube ไม่ถูกต้อง' },
          { status: 400 }
        );
      }

      const yt = await getYouTubeClient();
      const info = await yt.getBasicInfo(videoId, { client: 'IOS' });
      const adaptive = info.streaming_data?.adaptive_formats || [];
      const combined = info.streaming_data?.formats || [];

      const bestAudio =
        adaptive
          .filter(
            (f) =>
              f.has_audio &&
              !f.has_video &&
              f.url &&
              f.mime_type?.includes('audio/mp4')
          )
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0] ||
        adaptive.find((f) => f.has_audio && f.url);

      if (type === 'mp3') {
        if (!bestAudio?.url || !ffmpegPath) {
          return NextResponse.json(
            { error: 'ไม่พบไฟล์เสียงสำหรับวิดีโอนี้' },
            { status: 404 }
          );
        }

        const tmpMp3 = path.join(
          os.tmpdir(),
          `clipload-${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`
        );
        await runFfmpeg([
          '-y',
          '-i',
          bestAudio.url,
          '-vn',
          '-acodec',
          'libmp3lame',
          '-q:a',
          '2',
          tmpMp3,
        ]);

        const stat = await fs.stat(tmpMp3);
        const nodeStream = createReadStream(tmpMp3);
        nodeStream.on('close', () => {
          fs.unlink(tmpMp3).catch(() => {});
        });

        const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
        const headers = new Headers();
        headers.set('Content-Type', 'audio/mpeg');
        headers.set('Content-Disposition', buildContentDisposition(filename));
        headers.set('Content-Length', String(stat.size));
        return new NextResponse(webStream, { status: 200, headers });
      }

      const targetItag = itagParam ? Number(itagParam) : undefined;
      const selectedVideo =
        adaptive.find((f) => f.itag === targetItag && f.url) ||
        adaptive
          .filter(
            (f) =>
              f.has_video &&
              !f.has_audio &&
              f.url &&
              f.mime_type?.includes('video/mp4') &&
              (f.height || 0) <= 1080
          )
          .sort((a, b) => (b.height || 0) - (a.height || 0))[0];

      if (selectedVideo?.url && bestAudio?.url && ffmpegPath) {
        const tmpMp4 = path.join(
          os.tmpdir(),
          `clipload-${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`
        );
        await runFfmpeg([
          '-y',
          '-i',
          selectedVideo.url,
          '-i',
          bestAudio.url,
          '-c:v',
          'copy',
          '-c:a',
          'copy',
          '-movflags',
          '+faststart',
          tmpMp4,
        ]);

        const stat = await fs.stat(tmpMp4);
        const nodeStream = createReadStream(tmpMp4);
        nodeStream.on('close', () => {
          fs.unlink(tmpMp4).catch(() => {});
        });

        const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
        const headers = new Headers();
        headers.set('Content-Type', 'video/mp4');
        headers.set('Content-Disposition', buildContentDisposition(filename));
        headers.set('Content-Length', String(stat.size));
        return new NextResponse(webStream, { status: 200, headers });
      }

      // Fallback to combined format if adaptive muxing isn't possible
      const fallbackCombined =
        combined.find((f) => f.itag === targetItag && f.url) || combined[0];
      if (fallbackCombined?.url) {
        const upstream = await fetch(fallbackCombined.url);
        if (upstream.ok && upstream.body) {
          const headers = new Headers();
          headers.set('Content-Type', 'video/mp4');
          headers.set('Content-Disposition', buildContentDisposition(filename));
          return new NextResponse(upstream.body, { status: 200, headers });
        }
      }

      return NextResponse.json(
        { error: 'ไม่สามารถดึงไฟล์วิดีโอจาก YouTube ได้' },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { error: 'แพลตฟอร์มไม่ถูกต้อง' },
      { status: 400 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการดาวน์โหลดไฟล์';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
