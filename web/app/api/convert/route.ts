import { NextRequest, NextResponse } from 'next/server';
import { validateMediaUrl, convertBodySchema } from '@/lib/validate-url';
import { verifyTurnstile } from '@/lib/turnstile';
import { checkConvertRateLimit, hashIP } from '@/lib/ratelimit';
import { createJob, WorkerError } from '@/lib/worker-client';

export const maxDuration = 15;
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = convertBodySchema.safeParse(body);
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
    const { success: rateLimitOk } = await checkConvertRateLimit(hashedIp);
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

    const result = await createJob(
      urlCheck.url,
      parsed.data.format,
      parsed.data.quality,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof WorkerError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
