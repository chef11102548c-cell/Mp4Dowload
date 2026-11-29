# SaveClip — เว็บแอปแปลงและดาวน์โหลดวิดีโอ MP4 / MP3 (YouTube & TikTok)

ระบบแบ่งการทำงานออกเป็น 2 ส่วนเพื่อความเสถียรและปลอดภัย:

1. **`web/` (Firebase App Hosting — Next.js App Router — Blaze plan)**: หน้าเว็บ UI (รองรับภาษาไทย/อังกฤษ, Dark mode, Responsive) และ API routes บาง ๆ สำหรับตรวจสอบ URL, ตรวจ Cloudflare Turnstile, ทำ Rate Limit ผ่าน Upstash Redis และส่งต่อคำขอไปหา Worker
2. **`worker/` (VPS + Docker — Fastify + BullMQ + Redis)**: รับงานผ่าน HTTP (ยืนยันตัวตนด้วย Bearer secret), ดึง metadata และดาวน์โหลด/แปลงไฟล์ด้วย `yt-dlp` + `ffmpeg` (รันด้วย `spawn` แบบ array args เท่านั้น), อัปโหลดขึ้น Cloudflare R2 และส่งคืน Presigned URL อายุ 20 นาที

> **หมายเหตุสำคัญ:** ห้ามรัน `yt-dlp` หรือ `ffmpeg` บน Firebase App Hosting เด็ดขาด งานประมวลผลไฟล์ทั้งหมดทำงานบน Docker Worker ใน VPS เท่านั้น

---

## โครงสร้างโปรเจกต์

```text
Mp4/
├── web/                              # Next.js (Deploy บน Firebase App Hosting)
│   ├── app/
│   │   ├── page.tsx                  # หน้าหลัก
│   │   ├── terms/page.tsx            # ข้อกำหนดการใช้งาน
│   │   ├── privacy/page.tsx          # นโยบายความเป็นส่วนตัว
│   │   ├── takedown/page.tsx         # หน้าแจ้งลบเนื้อหา (DMCA / Takedown)
│   │   └── api/
│   │       ├── info/route.ts         # POST /api/info
│   │       ├── convert/route.ts      # POST /api/convert
│   │       └── status/route.ts       # GET  /api/status?id=...
│   ├── components/                   # UI components & Turnstile widget
│   ├── dictionaries/                 # th.json, en.json
│   ├── hooks/                        # use-language.ts
│   ├── lib/                          # validate-url, ratelimit, turnstile, worker-client, i18n
│   ├── apphosting.yaml
│   ├── next.config.mjs
│   ├── .env.example
│   └── package.json
├── worker/                           # Node.js Worker (Deploy บน VPS ด้วย Docker)
│   ├── src/
│   │   ├── server.ts                 # Fastify server + Bearer auth + health check
│   │   ├── routes.ts                 # /jobs/info, /jobs, /jobs/:id
│   │   ├── queue.ts                  # BullMQ queue + Redis connection
│   │   ├── processor.ts              # ประมวลผลคิว + อัปโหลด R2 + สร้าง presigned URL
│   │   ├── ytdlp.ts                  # เรียก yt-dlp ด้วย spawn(args[])
│   │   ├── storage.ts                # Cloudflare R2 S3 client
│   │   ├── validate.ts               # URL whitelist, SSRF/DNS/redirect check, Zod schemas
│   │   ├── cleanup.ts                # Cron ลบไฟล์ temp + อัปเดต yt-dlp ทุกวัน
│   │   └── config.ts                 # โหลด environment variables
│   ├── scripts/
│   │   └── update-ytdlp.sh           # สคริปต์อัปเดต yt-dlp
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── .env.example
│   └── package.json
├── firebase.json
└── README.md
```

---

## ขั้นตอนที่ 1: ตั้งค่า Cloudflare R2 (Storage + ลบไฟล์อัตโนมัติ)

1. เข้าสู่ [Cloudflare Dashboard](https://dash.cloudflare.com/) → เมนู **R2 Object Storage** → กด **Create bucket**
2. ตั้งชื่อ Bucket เช่น `media-downloads` (ใช้ Location แบบ Automatic)
3. **ตั้ง Lifecycle Rule เพื่อลบไฟล์เก่าอัตโนมัติ** (ป้องกันไฟล์ค้างใน Bucket):
   - เข้าไปที่ Bucket → แท็บ **Settings** → ส่วน **Object lifecycle rules** → กด **Add rule**
   - ตั้งชื่อ Rule เช่น `expire-downloads`
   - Scope: **Apply to all objects in the bucket**
   - Action: **Delete uploaded objects** → ตั้งจำนวนวันเป็น `1` day (เป็นค่าต่ำสุดของ R2 lifecycle; ส่วน Presigned URL จะหมดอายุใน **20 นาที** ตามโค้ดใน `worker/src/config.ts`)
4. **สร้าง API Token สำหรับ Worker**:
   - กลับไปหน้า R2 Overview → กด **Manage R2 API Tokens** → **Create API token**
   - Permissions: **Object Read & Write**
   - Specify bucket(s): เลือกเฉพาะ `media-downloads`
   - กด Create แล้วจดค่าเก็บไว้:
     - `R2_ACCOUNT_ID` (ดูได้จากหน้า R2 Overview ด้านขวา หรือ URL ของ Endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`)
     - `R2_ACCESS_KEY_ID`
     - `R2_SECRET_ACCESS_KEY`
     - `R2_BUCKET=media-downloads`

---

## ขั้นตอนที่ 2: ตั้งค่า Cloudflare Turnstile (กัน Bot)

1. เข้าสู่ [Cloudflare Dashboard](https://dash.cloudflare.com/) → เมนู **Turnstile** → กด **Add widget**
2. ตั้งชื่อ Widget และเพิ่ม **Hostname** ของเว็บคุณ (เช่น `yourdomain.com`, `*.hosted.app` และ `localhost` สำหรับทดสอบ)
3. เลือก Widget Mode: **Managed** (แนะนำ)
4. กด Create แล้วจดค่าเก็บไว้:
   - **Site Key** → ใส่ใน `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
   - **Secret Key** → ใส่ใน `TURNSTILE_SECRET_KEY`

---

## ขั้นตอนที่ 3: ตั้งค่า Upstash Redis (Rate Limit บน Firebase App Hosting)

1. เข้าสู่ [Upstash Console](https://console.upstash.com/) → **Create Database**
2. เลือก Region ที่ใกล้ผู้ใช้งาน (เช่น `ap-southeast-1` Singapore)
3. ในหน้ารายละเอียด Database คัดลอกค่า REST API:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`

> Rate limit ที่ตั้งไว้ใน `web/lib/ratelimit.ts`:
> - `POST /api/info`: สูงสุด **30 ครั้ง / ชั่วโมง / IP** (เก็บ IP แบบ SHA-256 hash)
> - `POST /api/convert`: สูงสุด **10 ครั้ง / ชั่วโมง / IP**

---

## ขั้นตอนที่ 4: สร้าง Shared Secret

สร้างรหัสลับแบบสุ่มสำหรับใช้ยืนยันตัวตนระหว่าง `web` (Firebase App Hosting) และ `worker` (VPS):

```bash
openssl rand -hex 32
```

นำค่าเดียวกันนี้ไปใส่ใน `WORKER_SECRET` ของทั้ง `web` และ `worker`

---

## ขั้นตอนที่ 5: Deploy Worker บน VPS ด้วย Docker

### 5.1 เตรียม VPS และติดตั้ง Docker

```bash
# ตัวอย่างบน Ubuntu / Debian
sudo apt update && sudo apt install -y curl git
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker
```

### 5.2 โคลนโค้ดและตั้งค่า `.env`

```bash
git clone <your-repo-url> mp4-app
cd mp4-app/worker
cp .env.example .env
nano .env
```

กรอกค่าใน `worker/.env` ให้ครบ:

```env
PORT=3001
WORKER_SECRET=<ค่าจาก openssl rand -hex 32>
REDIS_URL=redis://redis:6379
R2_ACCOUNT_ID=<Cloudflare Account ID>
R2_ACCESS_KEY_ID=<R2 Access Key ID>
R2_SECRET_ACCESS_KEY=<R2 Secret Access Key>
R2_BUCKET=media-downloads
MAX_DURATION_SECONDS=1800
MAX_FILE_MB=500
JOB_TIMEOUT_SECONDS=600
CONCURRENCY=2
TEMP_DIR=/tmp/media-worker
```

### 5.3 Build และรัน Docker Compose

```bash
docker compose up -d --build
```

ตรวจสอบสถานะ container และ logs:

```bash
docker compose ps
docker compose logs -f worker
```

ทดสอบ health check ภายใน VPS:

```bash
curl http://127.0.0.1:3001/health
```

### 5.4 เปิด HTTPS ให้ Worker (เลือกอย่างใดอย่างหนึ่ง)

`docker-compose.yml` bind พอร์ตไว้เฉพาะ `127.0.0.1:3001` เพื่อความปลอดภัย ควรวาง Reverse Proxy ที่รองรับ HTTPS ไว้ด้านหน้า:

**ตัวเลือก A: Caddy (ออก SSL อัตโนมัติ, ง่ายที่สุด)**

ติดตั้ง Caddy แล้วแก้ไข `/etc/caddy/Caddyfile`:

```caddyfile
worker.yourdomain.com {
    reverse_proxy 127.0.0.1:3001
}
```

จากนั้นรัน `sudo systemctl reload caddy`

**ตัวเลือก B: Cloudflare Tunnel (`cloudflared`) — ไม่ต้องเปิดพอร์ต Firewall**

1. สร้าง Tunnel ใน Cloudflare Zero Trust → Tunnels
2. ชี้ Public Hostname `worker.yourdomain.com` ไปที่ `http://127.0.0.1:3001`
3. รัน `cloudflared` บน VPS (และปิดพอร์ตขาเข้าอื่น ๆ ด้วย `ufw`)

### 5.5 ระบบอัปเดต `yt-dlp` อัตโนมัติ

- **ในตัว Container เอง:** `worker/src/cleanup.ts` ตั้ง `node-cron` ให้รัน `yt-dlp -U` ทุกวันเวลา `03:00` โดยใช้สิทธิ์ non-root user (`worker`) ที่เป็นเจ้าของไบนารี `/home/worker/bin/yt-dlp`
- **ผ่าน Host Cron (ทางเลือกเสริม):** สามารถตั้ง `crontab -e` บน VPS ให้เรียกสคริปต์ `worker/scripts/update-ytdlp.sh` ได้เช่นกัน:

```cron
0 3 * * * /path/to/mp4-app/worker/scripts/update-ytdlp.sh >> /var/log/ytdlp-update.log 2>&1
```

---

## ขั้นตอนที่ 6: Deploy Web บน Firebase App Hosting

1. เปิดใช้งาน **Blaze plan** ใน Firebase Console และติดตั้ง Firebase CLI (`npm install -g firebase-tools` แล้ว `firebase login`)
2. สร้าง App Hosting Backend (`firebase apphosting:backends:create` โดยตั้ง backend ID เป็น `saveclip-web` และ Root directory เป็น `web` หรือเชื่อมต่อ GitHub Repository ใน Firebase Console → App Hosting โดยตั้ง App root directory เป็น `web`)
3. ตั้งค่า Secrets ใน Google Cloud Secret Manager และให้สิทธิ์ Backend:
   ```bash
   firebase apphosting:secrets:set WORKER_SECRET
   firebase apphosting:secrets:set TURNSTILE_SECRET_KEY
   firebase apphosting:secrets:set UPSTASH_REDIS_REST_TOKEN
   firebase apphosting:secrets:grantaccess WORKER_SECRET,TURNSTILE_SECRET_KEY,UPSTASH_REDIS_REST_TOKEN --backend saveclip-web
   ```
4. แก้ไขค่า Environment Variables ที่ไม่ใช่ความลับใน `web/apphosting.yaml` (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_DMCA_EMAIL`, `WORKER_URL`, `UPSTASH_REDIS_REST_URL`) หรือตั้ง Override ใน Firebase Console → App Hosting → Settings → Environment (โดยตัวแปร `NEXT_PUBLIC_*` ต้องเปิด `availability: [BUILD, RUNTIME]` เพื่อฝังค่าตอน `next build`)
5. Deploy ได้ 2 วิธี:
   - **ผ่าน GitHub Integration:** Push โค้ดขึ้น Branch ที่เชื่อมต่อไว้ ระบบจะ Build และ Deploy อัตโนมัติ
   - **ผ่าน Firebase CLI:** รันจาก root ของโปรเจกต์ `firebase deploy --only apphosting:saveclip-web`
6. หมายเหตุเรื่อง `headers()` และ `maxDuration`: security headers และ `Cache-Control: no-store, max-age=0` สำหรับ `/api/*` ถูกกำหนดไว้ใน `web/next.config.mjs` แล้ว (แทนที่ `vercel.json` เดิม) ส่วน `worker-client.ts` มี timeout 25 วินาทีสำหรับ `/api/info` และ 12 วินาทีสำหรับ `/api/convert` และ `/api/status`

---

## ขั้นตอนที่ 7: วิธีทดสอบระบบ

### 7.1 ทดสอบ Worker โดยตรง (บน VPS)

1. ตรวจว่าไม่มี token จะต้องได้ `401`:

```bash
curl -i https://worker.yourdomain.com/jobs/info \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ"}'
```

2. ทดสอบ `POST /jobs/info` พร้อม Bearer token:

```bash
curl -s https://worker.yourdomain.com/jobs/info \
  -H "Authorization: Bearer YOUR_WORKER_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ"}'
```

3. ทดสอบปฏิเสธ Playlist / SSRF:

```bash
curl -i https://worker.yourdomain.com/jobs/info \
  -H "Authorization: Bearer YOUR_WORKER_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"url":"http://127.0.0.1:8080/admin"}'
# คาดหวัง HTTP 400
```

4. ทดสอบสร้างงานและเช็คสถานะ:

```bash
curl -s -X POST https://worker.yourdomain.com/jobs \
  -H "Authorization: Bearer YOUR_WORKER_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ","format":"mp3","quality":"192"}'
# ได้ {"jobId":"..."}

curl -s https://worker.yourdomain.com/jobs/<JOB_ID> \
  -H "Authorization: Bearer YOUR_WORKER_SECRET"
```

### 7.2 ทดสอบ End-to-End ผ่านหน้าเว็บ

1. เปิด URL ของ Firebase App Hosting (เช่น `https://<backend>.hosted.app` หรือ Custom Domain) ในเบราว์เซอร์ (ทดสอบทั้งบน Desktop และมือถือ, โหมดสว่าง/มืด, และปุ่มสลับภาษา TH/EN)
2. รอ Turnstile ยืนยันอัตโนมัติ วางลิงก์ YouTube หรือ TikTok แล้วกด **ตรวจสอบ**
3. ตรวจว่าแสดง thumbnail, ชื่อคลิป, ความยาว, ชื่อช่อง ถูกต้อง
4. เลือกรูปแบบ `MP4 (360p / 720p / 1080p)` หรือ `MP3 (128 / 192 / 320 kbps)`
5. ติ๊กช่องยอมรับสิทธิ์การใช้งาน แล้วกด **เริ่มแปลง**
6. สังเกต progress bar อัปเดตทุก 2 วินาที เมื่อเสร็จจะมีปุ่ม **ดาวน์โหลด** (ลิงก์ชี้ไปที่ Cloudflare R2 โดยตรง) พร้อมตัวนับเวลาถอยหลัง 20 นาที
