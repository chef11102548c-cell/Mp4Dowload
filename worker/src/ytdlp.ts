import { spawn } from 'node:child_process';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface VideoInfo {
  id: string;
  title: string;
  thumbnail: string;
  duration: number;       // seconds
  channel: string;
  filesizeApprox?: number; // bytes
  isLive: boolean;
  platform: string;
}

export interface DownloadOptions {
  url: string;
  format: 'mp4' | 'mp3';
  quality: string;        // "360" | "720" | "1080" | "128" | "192" | "320"
  outputDir: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

// ---------------------------------------------------------------------------
// Get video metadata (yt-dlp --dump-json)
// ---------------------------------------------------------------------------
export async function getVideoInfo(
  url: string,
  signal?: AbortSignal,
): Promise<VideoInfo> {
  return new Promise((resolve, reject) => {
    const args = [
      '--dump-json',
      '--no-playlist',
      '--no-warnings',
      '--no-call-home',
      '--prefer-free-formats',
      '--socket-timeout', '20',
      url,
    ];

    const proc = spawn('yt-dlp', args, {
      timeout: 30_000,
      signal,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    proc.on('error', (err) => {
      if (err.name === 'AbortError') {
        reject(new Error('Job timed out while fetching video metadata'));
        return;
      }
      reject(new Error(`Failed to run yt-dlp: ${err.message}`));
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(parseYtdlpError(stderr)));
        return;
      }

      try {
        const firstLine = stdout.trim().split('\n')[0];
        const info = JSON.parse(firstLine);

        resolve({
          id: String(info.id ?? ''),
          title: String(info.title ?? 'Untitled'),
          thumbnail: String(info.thumbnail ?? ''),
          duration: Number(info.duration ?? 0),
          channel: String(info.channel ?? info.uploader ?? info.creator ?? 'Unknown'),
          filesizeApprox: info.filesize_approx ?? info.filesize ?? undefined,
          isLive: Boolean(info.is_live),
          platform: String(info.extractor_key ?? info.extractor ?? 'unknown'),
        });
      } catch {
        reject(new Error('Failed to parse video information'));
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Download media file
// ---------------------------------------------------------------------------
export async function downloadMedia(opts: DownloadOptions): Promise<string> {
  const { url, format, quality, outputDir, onProgress, signal } = opts;

  await mkdir(outputDir, { recursive: true });

  const outputTemplate = path.join(outputDir, 'output.%(ext)s');

  const args: string[] = [
    '--no-playlist',
    '--no-warnings',
    '--no-call-home',
    '--newline',
    '--no-part',
    '--restrict-filenames',
    '--socket-timeout', '20',
    '--max-filesize', `${config.maxFileMb}M`,
    '-o', outputTemplate,
  ];

  if (format === 'mp4') {
    args.push(
      '-f',
      `bestvideo[height<=${quality}][ext=mp4]+bestaudio[ext=m4a]`
        + `/bestvideo[height<=${quality}]+bestaudio`
        + `/best[height<=${quality}]`
        + `/best`,
      '--merge-output-format', 'mp4',
    );
  } else {
    args.push(
      '-x',
      '--audio-format', 'mp3',
      '--audio-quality', `${quality}K`,
    );
  }

  args.push(url);

  return new Promise((resolve, reject) => {
    const proc = spawn('yt-dlp', args, {
      timeout: config.jobTimeoutSeconds * 1000,
      signal,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';

    const parseProgress = (chunk: Buffer) => {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        const match = line.match(/\[download\]\s+([\d.]+)%/);
        if (match && onProgress) {
          onProgress(parseFloat(match[1]));
        }
      }
    };

    proc.stdout.on('data', parseProgress);
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
      parseProgress(chunk);
    });

    proc.on('error', (err) => {
      if (err.name === 'AbortError') {
        reject(new Error('Job timed out during conversion'));
        return;
      }
      reject(new Error(`Failed to run yt-dlp: ${err.message}`));
    });

    proc.on('close', async (code) => {
      if (code !== 0) {
        reject(new Error(parseYtdlpError(stderr)));
        return;
      }

      try {
        const expectedExt = format === 'mp4' ? '.mp4' : '.mp3';
        const files = await readdir(outputDir);

        const exact = files.find((f) => f.endsWith(expectedExt));
        if (exact) {
          resolve(path.join(outputDir, exact));
          return;
        }

        const fallback = files.find((f) => f.startsWith('output'));
        if (fallback) {
          resolve(path.join(outputDir, fallback));
          return;
        }

        reject(new Error('Download completed but the output file was not found'));
      } catch {
        reject(new Error('Download completed but the output file was not found'));
      }
    });
  });
}

// ---------------------------------------------------------------------------
// User-friendly error messages
// ---------------------------------------------------------------------------
function parseYtdlpError(stderr: string): string {
  const lc = stderr.toLowerCase();

  if (lc.includes('file is larger than max-filesize') || lc.includes('aborting'))
    return `File size exceeds the ${config.maxFileMb} MB limit`;

  if (lc.includes('private video') || lc.includes('is private'))
    return 'This video is private and cannot be downloaded';

  if (lc.includes('sign in') || lc.includes('login required') || lc.includes('age-restricted'))
    return 'This video requires sign-in or is age-restricted';

  if (lc.includes('not available') || lc.includes('geo') || lc.includes('blocked'))
    return 'This video is not available in your region or has been blocked';

  if (lc.includes('removed') || lc.includes('deleted') || lc.includes('terminated'))
    return 'This video has been removed or deleted';

  if (lc.includes('copyright'))
    return 'This video is blocked due to copyright';

  if (lc.includes('live') || lc.includes('premieres'))
    return 'Live streams and premieres cannot be downloaded';

  if (lc.includes('url') || lc.includes('unsupported') || lc.includes('no video'))
    return 'Could not find a downloadable video at this URL';

  if (lc.includes('429') || lc.includes('too many'))
    return 'Too many requests — please try again later';

  return 'Failed to process this video. It may be unavailable or unsupported.';
}
