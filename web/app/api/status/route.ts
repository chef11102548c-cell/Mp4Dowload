import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { fetchJobStatus, WorkerError } from '@/lib/worker-client';

const idSchema = z.string().uuid();

export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id');
    const parsed = idSchema.safeParse(id);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Missing or invalid job ID' }, { status: 400 });
    }

    const status = await fetchJobStatus(parsed.data);
    return NextResponse.json(status);
  } catch (err: unknown) {
    if (err instanceof WorkerError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
