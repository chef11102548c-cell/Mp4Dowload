# Firebase App Hosting Migration Design (SaveClip)

**Date:** 2026-11-29
**Scope:** Migrate `web/` deployment target from Vercel to Firebase App Hosting (Blaze plan) while keeping `worker/` on VPS (Docker) and preserving Cloudflare R2, Cloudflare Turnstile, and Upstash Redis.

---

## 1. Architecture Overview

- **`web/` (Firebase App Hosting — Next.js 14 App Router)**: Serves the UI and thin API routes (`/api/info`, `/api/convert`, `/api/status`) on Cloud Run managed by Firebase App Hosting.
- **`worker/` (VPS + Docker — Fastify + BullMQ + Redis)**: Unchanged. Continues to run `yt-dlp`, `ffmpeg`, Cloudflare R2 uploads, and daily cleanup/update cron.
- **Supporting services**: Unchanged — Cloudflare R2 (storage + 1-day lifecycle rule), Cloudflare Turnstile (bot verification), Upstash Redis (rate limiting).

---

## 2. File Changes

### 2.1 Move HTTP Headers into `web/next.config.mjs` & Remove `web/vercel.json`

Firebase App Hosting ignores `vercel.json`. All HTTP headers currently in `web/vercel.json` are moved into `async headers()` inside `web/next.config.mjs`:

1. For `source: '/:path*'` (equivalent to `/(.*)`):
   - `X-Content-Type-Options: nosniff`
   - `X-Frame-Options: DENY`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
2. For `source: '/api/:path*'` (equivalent to `/api/(.*)`):
   - `Cache-Control: no-store, max-age=0`

Existing `reactStrictMode: true` and `images.remotePatterns` in `web/next.config.mjs` remain intact. `web/vercel.json` is deleted.

### 2.2 Add `web/apphosting.yaml`

Located at `web/apphosting.yaml` (the Next.js app root directory for App Hosting):

- **`runConfig`**:
  - `cpu: 1`
  - `memoryMiB: 512`
  - `concurrency: 80`
  - `minInstances: 0`
  - `maxInstances: 10`
- **`env`**:
  - Build + Runtime public variables (`availability: [BUILD, RUNTIME]`):
    - `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (value placeholder to be set in `apphosting.yaml` or overridden in Firebase Console)
    - `NEXT_PUBLIC_DMCA_EMAIL` (value placeholder `dmca@yourdomain.com`)
  - Runtime-only non-secret variables (`availability: [RUNTIME]`):
    - `WORKER_URL` (value placeholder `https://worker.yourdomain.com`)
    - `UPSTASH_REDIS_REST_URL` (value placeholder `https://your-db.upstash.io`)
  - Runtime-only secrets (`availability: [RUNTIME]`, using Cloud Secret Manager `secret:`):
    - `WORKER_SECRET` (`secret: WORKER_SECRET`)
    - `TURNSTILE_SECRET_KEY` (`secret: TURNSTILE_SECRET_KEY`)
    - `UPSTASH_REDIS_REST_TOKEN` (`secret: UPSTASH_REDIS_REST_TOKEN`)

### 2.3 Add Root `firebase.json` & Update `.gitignore`

- **`firebase.json`** at repository root (`Mp4/firebase.json`):
  - Defines `"apphosting"` array with `"backendId": "saveclip-web"`, `"rootDir": "web"`, and `"ignore"` excluding `node_modules`, `.git`, `.next`, `worker`, `docs`, `firebase-debug.log`, and `firebase-debug.*.log`.
  - Supports local CLI deployment (`firebase deploy --only apphosting:saveclip-web`) while GitHub integration uses `web` as the App root directory in Firebase Console.
- **`.gitignore`** at repository root:
  - Add `.firebase/` and `firebase-debug*.log` so local Firebase CLI cache/logs are never committed.

### 2.4 Add Request Timeouts in `web/lib/worker-client.ts`

On Cloud Run (Firebase App Hosting), an unreachable VPS worker could leave `fetch` hanging until the container request timeout. Update `workerFetch` in `web/lib/worker-client.ts` to accept an optional `timeoutMs` (default `12000`) via `AbortSignal.timeout(timeoutMs)` (unless `init?.signal` is already supplied):
- `fetchVideoInfo`: `25000` ms (matches `maxDuration = 30` headroom)
- `createJob`: `12000` ms (matches `maxDuration = 15` headroom)
- `fetchJobStatus`: `12000` ms (matches `maxDuration = 15` headroom)

If a timeout (`DOMException` with `name === 'TimeoutError'` or `'AbortError'`) occurs, throw `new WorkerError('Worker request timed out', 504)` so API routes return a clean JSON `504` instead of an unhandled `500`.

### 2.5 Update `README.md`

- Replace Vercel references in the overview, project tree, Turnstile hostname instructions (add `*.hosted.app` / custom domain), Upstash section, and Step 6 ("Deploy Web บน Vercel" -> "Deploy Web บน Firebase App Hosting"):
  - Prerequisite: Firebase project on **Blaze plan** and Firebase CLI (`npm i -g firebase-tools`).
  - Secret Manager setup commands (`firebase apphosting:secrets:set` and `firebase apphosting:secrets:grantaccess` for `WORKER_SECRET`, `TURNSTILE_SECRET_KEY`, `UPSTASH_REDIS_REST_TOKEN`).
  - Option A: Deploy via GitHub integration in Firebase Console (Root directory: `web`).
  - Option B: Deploy from local machine via `firebase deploy --only apphosting:saveclip-web`.
  - Note on `NEXT_PUBLIC_*` variables needing `BUILD` availability and how `web/next.config.mjs` replaces `vercel.json`.

---

## 3. Verification Plan

1. **Automated / Local Build & Lint**:
   - Run `npm run lint` and `npm run build` in `web/`.
   - Write a small Node verification test (or script using `node --test`) checking:
     - `web/next.config.mjs` exports `headers()` returning the expected security headers on `/:path*` and `Cache-Control: no-store, max-age=0` on `/api/:path*`.
     - `web/lib/worker-client.ts` passes `AbortSignal` timeout and maps timeout errors to `WorkerError(..., 504)`.
2. **Runtime Header Check**:
   - Verify headers against a local `next start` probe (if runnable in environment) or inspect compiled Next.js routes manifest (`.next/routes-manifest.json`) to confirm headers are compiled into the build output.
