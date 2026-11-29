// ---------------------------------------------------------------------------
// HTTP client for calling the Worker service
// ---------------------------------------------------------------------------

export class WorkerError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WorkerError';
    this.status = status;
  }
}

async function workerFetch(
  path: string,
  init?: RequestInit,
  timeoutMs = 12000,
): Promise<Response> {
  const workerUrl = (process.env.WORKER_URL || 'http://localhost:3001').replace(/\/+$/, '');
  const workerSecret = process.env.WORKER_SECRET || '';
  const url = `${workerUrl}${path}`;

  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: init?.signal ?? AbortSignal.timeout(timeoutMs),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${workerSecret}`,
        ...init?.headers,
      },
    });
  } catch (err: unknown) {
    if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new WorkerError('Worker request timed out', 504);
    }
    throw err;
  }
}

// ── Types ───────────────────────────────────────────────────────────────────

export interface VideoInfoResponse {
  id: string;
  title: string;
  thumbnail: string;
  duration: number;
  channel: string;
  platform: string;
}

export interface CreateJobResponse {
  jobId: string;
}

export interface JobStatusResponse {
  status: 'queued' | 'processing' | 'done' | 'error';
  progress: number;
  downloadUrl?: string;
  filename?: string;
  expiresAt?: string;
  error?: string;
}

// ── API helpers ─────────────────────────────────────────────────────────────

export async function fetchVideoInfo(url: string): Promise<VideoInfoResponse> {
  const res = await workerFetch(
    '/jobs/info',
    {
      method: 'POST',
      body: JSON.stringify({ url }),
    },
    25000,
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new WorkerError(data.error || 'Failed to fetch video info', res.status);
  }
  return data as VideoInfoResponse;
}

export async function createJob(
  url: string,
  format: 'mp4' | 'mp3',
  quality: string,
): Promise<CreateJobResponse> {
  const res = await workerFetch('/jobs', {
    method: 'POST',
    body: JSON.stringify({ url, format, quality }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new WorkerError(data.error || 'Failed to create job', res.status);
  }
  return data as CreateJobResponse;
}

export async function fetchJobStatus(jobId: string): Promise<JobStatusResponse> {
  const res = await workerFetch(`/jobs/${encodeURIComponent(jobId)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new WorkerError(data.error || 'Failed to fetch job status', res.status);
  }
  return data as JobStatusResponse;
}
