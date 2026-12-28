import { spawn } from 'node:child_process';
import { createReadStream, existsSync, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import ffmpegPath from 'ffmpeg-static';
import { NextRequest, NextResponse } from 'next/server';
import {
  extractYouTubeVideoId,
  getYouTubeCookiesArgs,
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

function getYtDlpBinary(): string {
  const binName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const localBin = path.join(
    process.cwd(),
    'node_modules',
    'youtube-dl-exec',
    'bin',
    binName
  );
  if (existsSync(localBin)) {
    return localBin;
  }
  return binName;
}

function runProcess(bin: string, args: string[]): Promise<void> {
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
        reject(new Error(`yt-dlp exited with code ${code}: ${stderr.slice(-400)}`));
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
      const maxHeightParam = Number(searchParams.get('maxHeight') || '1080');
      const maxHeight =
        Number.isFinite(maxHeightParam) && maxHeightParam > 0
          ? Math.min(maxHeightParam, 1080)
          : 1080;

      const videoId = extractYouTubeVideoId(url);
      if (!videoId) {
        return NextResponse.json(
          { error: 'ลิงก์ YouTube ไม่ถูกต้อง' },
          { status: 400 }
        );
      }

      const ytdlpBin = getYtDlpBinary();
      const uid = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const ffmpegArgs = ffmpegPath ? ['--ffmpeg-location', ffmpegPath] : [];
      const cookieArgs = getYouTubeCookiesArgs();

      if (type === 'mp3') {
        const outTemplate = path.join(os.tmpdir(), `clipload-${uid}.%(ext)s`);
        const outFile = path.join(os.tmpdir(), `clipload-${uid}.mp3`);

        await runProcess(ytdlpBin, [
          ...cookieArgs,
          ...ffmpegArgs,
          '-x',
          '--audio-format',
          'mp3',
          '--audio-quality',
          '2',
          '--no-playlist',
          '-o',
          outTemplate,
          url,
        ]);

        const stat = await fs.stat(outFile);
        const nodeStream = createReadStream(outFile);
        nodeStream.on('close', () => {
          fs.unlink(outFile).catch(() => {});
        });

        const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
        const headers = new Headers();
        headers.set('Content-Type', 'audio/mpeg');
        headers.set('Content-Disposition', buildContentDisposition(filename));
        headers.set('Content-Length', String(stat.size));
        return new NextResponse(webStream, { status: 200, headers });
      }

      const outMp4 = path.join(os.tmpdir(), `clipload-${uid}.mp4`);
      const formatSelector = `bestvideo[height<=${maxHeight}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${maxHeight}]+bestaudio/best[height<=${maxHeight}]`;

      await runProcess(ytdlpBin, [
        ...cookieArgs,
        ...ffmpegArgs,
        '-f',
        formatSelector,
        '--merge-output-format',
        'mp4',
        '--no-playlist',
        '-o',
        outMp4,
        url,
      ]);

      const stat = await fs.stat(outMp4);
      const nodeStream = createReadStream(outMp4);
      nodeStream.on('close', () => {
        fs.unlink(outMp4).catch(() => {});
      });

      const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
      const headers = new Headers();
      headers.set('Content-Type', 'video/mp4');
      headers.set('Content-Disposition', buildContentDisposition(filename));
      headers.set('Content-Length', String(stat.size));
      return new NextResponse(webStream, { status: 200, headers });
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
