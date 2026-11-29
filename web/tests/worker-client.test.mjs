import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchVideoInfo,
  createJob,
  fetchJobStatus,
  WorkerError,
} from '../lib/worker-client.ts';

test('worker-client attaches an AbortSignal to fetch calls', async () => {
  const originalFetch = globalThis.fetch;
  const capturedSignals = [];

  globalThis.fetch = async (_url, init) => {
    capturedSignals.push(init?.signal);
    return new Response(
      JSON.stringify({ id: '1', title: 't', thumbnail: '', duration: 10, channel: 'c', platform: 'youtube', jobId: 'j1', status: 'queued', progress: 0 }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    await fetchVideoInfo('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await createJob('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'mp4', '720');
    await fetchJobStatus('00000000-0000-0000-0000-000000000000');

    assert.equal(capturedSignals.length, 3);
    for (const signal of capturedSignals) {
      assert.ok(signal instanceof AbortSignal, 'Expected AbortSignal to be passed to fetch');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('worker-client maps TimeoutError/AbortError to WorkerError with status 504', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () => {
    throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  };

  try {
    await assert.rejects(
      () => fetchVideoInfo('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
      (err) => err instanceof WorkerError && err.status === 504 && err.message === 'Worker request timed out',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
