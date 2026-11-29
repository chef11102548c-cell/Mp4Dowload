# Firebase App Hosting Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the SaveClip Next.js web frontend (`web/`) from Vercel to Firebase App Hosting (Blaze plan) while keeping `worker/` on VPS (Docker) and preserving Cloudflare R2, Turnstile, and Upstash Redis.

**Architecture:** Move HTTP security and API cache headers from `web/vercel.json` into `web/next.config.mjs`, add `web/apphosting.yaml` (Cloud Run compute config + build/runtime env & Secret Manager bindings) and root `firebase.json` (Firebase CLI App Hosting mapping to `rootDir: "web"`), add explicit `AbortSignal.timeout` + `504` error mapping in `web/lib/worker-client.ts`, and update `README.md` with Firebase App Hosting deployment instructions.

**Tech Stack:** Next.js 14.2 (`^14.2.0`), TypeScript, Firebase App Hosting (`apphosting.yaml`, `firebase.json`), Node.js 24 (`node --test` for verification).

## Global Constraints

- Keep `worker/` on VPS + Docker untouched; do not run `yt-dlp` or `ffmpeg` in `web/`.
- Preserve existing `web/next.config.mjs` settings (`reactStrictMode: true` and `images.remotePatterns`).
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `NEXT_PUBLIC_DMCA_EMAIL` must have `availability: [BUILD, RUNTIME]` in `web/apphosting.yaml`.
- Secrets (`WORKER_SECRET`, `TURNSTILE_SECRET_KEY`, `UPSTASH_REDIS_REST_TOKEN`) must use `secret:` (Secret Manager) with `availability: [RUNTIME]` in `web/apphosting.yaml`.
- Non-secret runtime variables (`WORKER_URL`, `UPSTASH_REDIS_REST_URL`) must have `availability: [RUNTIME]` in `web/apphosting.yaml`.
- Note on git commits in sandbox: if `.git/index.lock` cannot be created inside the sandbox, skip `git commit` inside sandbox and report changes clearly for user commit.

---

### Task 1: Move HTTP Headers to `web/next.config.mjs` and Remove `web/vercel.json`

**Files:**
- Test: `web/tests/next-config.test.mjs`
- Modify: `web/next.config.mjs:1-14`
- Delete: `web/vercel.json`

**Interfaces:**
- Produces: `nextConfig.headers(): Promise<Array<{ source: string; headers: Array<{ key: string; value: string }> }>>` exported as default from `web/next.config.mjs`.

- [ ] **Step 1: Write the failing test**

Create `web/tests/next-config.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import nextConfig from '../next.config.mjs';

test('next.config.mjs defines security and API cache headers', async () => {
  assert.equal(typeof nextConfig.headers, 'function');
  const rules = await nextConfig.headers();

  const globalRule = rules.find((r) => r.source === '/:path*');
  assert.ok(globalRule, 'Expected /:path* header rule');
  assert.deepEqual(globalRule.headers, [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ]);

  const apiRule = rules.find((r) => r.source === '/api/:path*');
  assert.ok(apiRule, 'Expected /api/:path* header rule');
  assert.deepEqual(apiRule.headers, [
    { key: 'Cache-Control', value: 'no-store, max-age=0' },
  ]);
});

test('next.config.mjs preserves reactStrictMode and remotePatterns, and vercel.json is removed', () => {
  assert.equal(nextConfig.reactStrictMode, true);
  assert.ok(Array.isArray(nextConfig.images?.remotePatterns));
  assert.equal(nextConfig.images.remotePatterns.length, 4);

  const vercelJsonPath = path.resolve(import.meta.dirname, '..', 'vercel.json');
  assert.equal(fs.existsSync(vercelJsonPath), false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test web/tests/next-config.test.mjs`
Expected: FAIL (`AssertionError: 'undefined' == 'function'`)

- [ ] **Step 3: Update `web/next.config.mjs` and delete `web/vercel.json`**

Update `web/next.config.mjs`:

```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ytimg.com' },
      { protocol: 'https', hostname: 'img.youtube.com' },
      { protocol: 'https', hostname: '*.tiktokcdn.com' },
      { protocol: 'https', hostname: 'p16-sign-sg.tiktokcdn.com' },
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
        ],
      },
    ];
  },
};

export default nextConfig;
```

Delete `web/vercel.json`:
Run: `Remove-Item web/vercel.json` (PowerShell)

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test web/tests/next-config.test.mjs`
Expected: PASS (2/2 tests pass)

---

### Task 2: Add `web/apphosting.yaml`, Root `firebase.json`, and Update `.gitignore`

**Files:**
- Test: `web/tests/firebase-config.test.mjs`
- Create: `web/apphosting.yaml`
- Create: `firebase.json`
- Modify: `.gitignore:1-16`

**Interfaces:**
- Produces: `web/apphosting.yaml` with `runConfig` and `env` declarations; root `firebase.json` with `apphosting` backend mapping (`backendId: "saveclip-web"`, `rootDir: "web"`).

- [ ] **Step 1: Write the failing test**

Create `web/tests/firebase-config.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..', '..');

test('web/apphosting.yaml defines runConfig and all 7 env variables with proper availability', () => {
  const yamlPath = path.join(repoRoot, 'web', 'apphosting.yaml');
  assert.equal(fs.existsSync(yamlPath), true);
  const content = fs.readFileSync(yamlPath, 'utf8');

  for (const key of ['cpu: 1', 'memoryMiB: 512', 'concurrency: 80', 'minInstances: 0', 'maxInstances: 10']) {
    assert.ok(content.includes(key), `Missing runConfig entry: ${key}`);
  }

  for (const envVar of [
    'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
    'NEXT_PUBLIC_DMCA_EMAIL',
    'WORKER_URL',
    'UPSTASH_REDIS_REST_URL',
    'WORKER_SECRET',
    'TURNSTILE_SECRET_KEY',
    'UPSTASH_REDIS_REST_TOKEN',
  ]) {
    assert.ok(content.includes(`variable: ${envVar}`), `Missing env variable: ${envVar}`);
  }

  assert.ok(content.includes('secret: WORKER_SECRET'));
  assert.ok(content.includes('secret: TURNSTILE_SECRET_KEY'));
  assert.ok(content.includes('secret: UPSTASH_REDIS_REST_TOKEN'));
  assert.ok(content.includes('- BUILD'));
  assert.ok(content.includes('- RUNTIME'));
});

test('firebase.json configures apphosting rootDir to web and .gitignore ignores .firebase/', () => {
  const fbPath = path.join(repoRoot, 'firebase.json');
  assert.equal(fs.existsSync(fbPath), true);
  const fbConfig = JSON.parse(fs.readFileSync(fbPath, 'utf8'));

  assert.ok(Array.isArray(fbConfig.apphosting));
  assert.equal(fbConfig.apphosting[0].backendId, 'saveclip-web');
  assert.equal(fbConfig.apphosting[0].rootDir, 'web');
  assert.ok(fbConfig.apphosting[0].ignore.includes('worker'));

  const gitignore = fs.readFileSync(path.join(repoRoot, '.gitignore'), 'utf8');
  assert.ok(gitignore.includes('.firebase/'));
  assert.ok(gitignore.includes('firebase-debug*.log'));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test web/tests/firebase-config.test.mjs`
Expected: FAIL (`AssertionError: false == true`)

- [ ] **Step 3: Create `web/apphosting.yaml`, `firebase.json`, and update `.gitignore`**

Create `web/apphosting.yaml`:

```yaml
# Firebase App Hosting configuration for SaveClip (web/)
# Docs: https://firebase.google.com/docs/app-hosting/configure

runConfig:
  cpu: 1
  memoryMiB: 512
  concurrency: 80
  minInstances: 0
  maxInstances: 10

env:
  # Public build-time + runtime variables (embedded into client bundle at build time)
  # Replace placeholder values below or override in Firebase Console -> App Hosting -> Settings -> Environment
  - variable: NEXT_PUBLIC_TURNSTILE_SITE_KEY
    value: your-turnstile-site-key
    availability:
      - BUILD
      - RUNTIME

  - variable: NEXT_PUBLIC_DMCA_EMAIL
    value: dmca@yourdomain.com
    availability:
      - BUILD
      - RUNTIME

  # Runtime-only non-secret configuration
  - variable: WORKER_URL
    value: https://worker.yourdomain.com
    availability:
      - RUNTIME

  - variable: UPSTASH_REDIS_REST_URL
    value: https://your-db.upstash.io
    availability:
      - RUNTIME

  # Runtime-only secrets stored in Google Cloud Secret Manager
  # Set via: firebase apphosting:secrets:set <SECRET_NAME>
  - variable: WORKER_SECRET
    secret: WORKER_SECRET
    availability:
      - RUNTIME

  - variable: TURNSTILE_SECRET_KEY
    secret: TURNSTILE_SECRET_KEY
    availability:
      - RUNTIME

  - variable: UPSTASH_REDIS_REST_TOKEN
    secret: UPSTASH_REDIS_REST_TOKEN
    availability:
      - RUNTIME
```

Create `firebase.json`:

```json
{
  "apphosting": [
    {
      "backendId": "saveclip-web",
      "rootDir": "web",
      "ignore": [
        "node_modules",
        ".git",
        ".next",
        "worker",
        "docs",
        "firebase-debug.log",
        "firebase-debug.*.log",
        "functions"
      ]
    }
  ]
}
```

Update `.gitignore` by appending Firebase CLI cache/log entries:

```gitignore
# Firebase
.firebase/
firebase-debug*.log
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test web/tests/firebase-config.test.mjs`
Expected: PASS (2/2 tests pass)

---

### Task 3: Add Request Timeouts & `504` Error Mapping to `web/lib/worker-client.ts`

**Files:**
- Test: `web/tests/worker-client.test.mjs`
- Modify: `web/lib/worker-client.ts:14-93`

**Interfaces:**
- Modifies internal `workerFetch(path: string, init?: RequestInit, timeoutMs?: number): Promise<Response>`
- Preserves public exports: `WorkerError`, `fetchVideoInfo(url: string)`, `createJob(url: string, format: 'mp4' | 'mp3', quality: string)`, `fetchJobStatus(jobId: string)`

- [ ] **Step 1: Write the failing test**

Create `web/tests/worker-client.test.mjs`:

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test web/tests/worker-client.test.mjs`
Expected: FAIL (`Expected AbortSignal to be passed to fetch` and `DOMException` instead of `WorkerError(504)`)

- [ ] **Step 3: Update `web/lib/worker-client.ts`**

Update `workerFetch`, `fetchVideoInfo`, `createJob`, and `fetchJobStatus` in `web/lib/worker-client.ts`:

```ts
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
```

And pass `25000` in `fetchVideoInfo`:

```ts
export async function fetchVideoInfo(url: string): Promise<VideoInfoResponse> {
  const res = await workerFetch(
    '/jobs/info',
    {
      method: 'POST',
      body: JSON.stringify({ url }),
    },
    25000,
  );
  // ... existing response handling
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test web/tests/worker-client.test.mjs`
Expected: PASS (2/2 tests pass)

---

### Task 4: Update `README.md` for Firebase App Hosting and Run Full Verification

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update `README.md`**

Update all Vercel deployment references in `README.md` to **Firebase App Hosting**:
- Intro & project tree: update `web/` target from Vercel to Firebase App Hosting, list `web/apphosting.yaml` and root `firebase.json`, remove `web/vercel.json`.
- Step 2 (Cloudflare Turnstile): add `*.hosted.app` (Firebase App Hosting default domain) alongside `yourdomain.com` and `localhost`.
- Step 3 (Upstash Redis): update heading from `(Rate Limit บน Vercel)` to `(Rate Limit บน Firebase App Hosting)`.
- Step 4 (Shared Secret): update `web` target label from `(Vercel)` to `(Firebase App Hosting)`.
- Step 6: replace Vercel deployment steps with Firebase App Hosting setup:
  1. Enable **Blaze plan** in Firebase Console and install Firebase CLI (`npm install -g firebase-tools`, `firebase login`).
  2. Create App Hosting backend (`firebase apphosting:backends:create` with backend ID `saveclip-web` and root directory `web`, or connect GitHub repo in Firebase Console).
  3. Set runtime secrets in Cloud Secret Manager and grant access:
     ```bash
     firebase apphosting:secrets:set WORKER_SECRET
     firebase apphosting:secrets:set TURNSTILE_SECRET_KEY
     firebase apphosting:secrets:set UPSTASH_REDIS_REST_TOKEN
     firebase apphosting:secrets:grantaccess WORKER_SECRET,TURNSTILE_SECRET_KEY,UPSTASH_REDIS_REST_TOKEN --backend saveclip-web
     ```
  4. Update non-secret values in `web/apphosting.yaml` (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_DMCA_EMAIL`, `WORKER_URL`, `UPSTASH_REDIS_REST_URL`) or override them in Firebase Console (`App Hosting -> Settings -> Environment`), noting that `NEXT_PUBLIC_*` requires `BUILD` availability.
  5. Deploy either by pushing to the connected GitHub branch or running `firebase deploy --only apphosting:saveclip-web`.
  6. Note that security headers and `/api/*` `Cache-Control: no-store` are configured in `web/next.config.mjs` (`headers()`).
- Step 7.2: update "เปิด URL ของ Vercel" to "เปิด URL ของ Firebase App Hosting (`https://<backend>.hosted.app` หรือ Custom Domain)".

- [ ] **Step 2: Run all unit tests, lint, and production build**

Run:
1. `node --test web/tests/*.test.mjs` (Expected: all 6 tests pass)
2. `npm --prefix web run lint` (Expected: exit code 0)
3. `npm --prefix web run build` (Expected: exit code 0, `.next/routes-manifest.json` contains compiled headers for `/:path*` and `/api/:path*`)
