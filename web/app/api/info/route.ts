import { NextRequest, NextResponse } from 'next/server';
import { validateMediaUrl, infoBodySchema } from '@/lib/validate-url';
import { verifyTurnstile } from '@/lib/turnstile';
import { checkInfoRateLimit, hashIP } from '@/lib/ratelimit';
import { fetchVideoInfo, WorkerError } from '@/lib/worker-client';

export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const SUPPORTED_FORMATS = {
  mp4: ['360', '720', '1080'],
  mp3: ['128', '192', '320'],
} as const;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = infoBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const turnstile = await verifyTurnstile(parsed.data.turnstileToken);
    if (!turnstile.success) {
      return NextResponse.json(
        { error: turnstile.error || 'Bot verification failed' },
        { status: 403 },
      );
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      '127.0.0.1';
    const hashedIp = await hashIP(ip);
    const { success: rateLimitOk } = await checkInfoRateLimit(hashedIp);
    if (!rateLimitOk) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429 },
      );
    }

    const urlCheck = validateMediaUrl(parsed.data.url);
    if (!urlCheck.valid) {
      return NextResponse.json({ error: urlCheck.error }, { status: 400 });
    }

    const info = await fetchVideoInfo(urlCheck.url);
    return NextResponse.json({
      ...info,
      formats: SUPPORTED_FORMATS,
    });
  } catch (err: unknown) {
    if (err instanceof WorkerError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
