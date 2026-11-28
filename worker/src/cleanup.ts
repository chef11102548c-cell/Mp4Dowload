import cron from 'node-cron';
import { spawn } from 'node:child_process';
import { readdir, stat, rm } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

// Delete temp job directories older than 30 minutes
const MAX_AGE_MS = 30 * 60 * 1000;

async function cleanupTempFiles(): Promise<void> {
  try {
    let entries: string[];
    try {
      entries = await readdir(config.tempDir);
    } catch {
      return;
    }

    const now = Date.now();
    let cleaned = 0;

    for (const entry of entries) {
      const entryPath = path.join(config.tempDir, entry);
      try {
        const stats = await stat(entryPath);
        if (stats.isDirectory() && now - stats.mtimeMs > MAX_AGE_MS) {
          await rm(entryPath, { recursive: true, force: true });
          cleaned++;
        }
      } catch {
        // skip entries we can't stat
      }
    }

    if (cleaned > 0) {
      console.log(
        `Cleanup: removed ${cleaned} stale temp director${cleaned === 1 ? 'y' : 'ies'}`,
      );
    }
  } catch (err) {
    console.error('Cleanup error:', err);
  }
}

function runYtdlpUpdate(): void {
  const proc = spawn('yt-dlp', ['-U'], {
    timeout: 60_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  proc.stdout.on('data', (d: Buffer) => { output += d.toString(); });
  proc.stderr.on('data', (d: Buffer) => { output += d.toString(); });

  proc.on('error', (err) => {
    console.error('yt-dlp auto-update failed:', err.message);
  });

  proc.on('close', (code) => {
    const trimmed = output.trim();
    if (code === 0) {
      console.log(`yt-dlp update check complete: ${trimmed || 'ok'}`);
    } else {
      console.error(`yt-dlp update exited (${code}): ${trimmed}`);
    }
  });
}

/**
 * Schedule the temp-file cleanup to run every 5 minutes.
 */
export function startCleanupCron(): void {
  cron.schedule('*/5 * * * *', () => {
    cleanupTempFiles().catch(console.error);
  });
  console.log('Cleanup cron scheduled (every 5 min)');
}

/**
 * Schedule daily yt-dlp auto-update at 03:00 container time.
 */
export function startYtdlpUpdateCron(): void {
  cron.schedule('0 3 * * *', () => {
    runYtdlpUpdate();
  });
  console.log('yt-dlp daily update cron scheduled (03:00)');
}
