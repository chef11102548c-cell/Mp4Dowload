# ClipLoad

เว็บแอปพลิเคชันสำหรับดาวน์โหลดคลิปวิดีโอเป็นไฟล์ **MP4** หรือ **MP3** รองรับลิงก์จาก **TikTok** (ไม่มีลายน้ำ) และ **YouTube**

## การใช้งานในเครื่อง (Local Development)

```bash
npm install
npm run dev
```

เปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

## YouTube Proxy

ตั้งค่า `YOUTUBE_PROXY` เป็น URL ของ proxy ใน environment ของเซิร์ฟเวอร์ (เช่น Vercel Project Settings → Environment Variables) เพื่อส่งทั้งการอ่านข้อมูลและการดาวน์โหลด YouTube ผ่าน proxy:

```env
YOUTUBE_PROXY=http://username:password@proxy-host:port
```

รองรับ HTTP(S) และ SOCKS4/5 proxy URLs. อย่า commit ค่า proxy หรือข้อมูลล็อกอินลง Git. เมื่อกำหนด `YOUTUBE_PROXY` แอปจะใช้ `yt-dlp` ผ่าน proxy และจะไม่ใช้ `youtubei.js` เป็น fallback เพราะไลบรารีนั้นไม่ได้รับค่าพร็อกซีนี้.

## การ Deploy ผ่าน GitHub (แนะนำ: Vercel)

1. Push โค้ดทั้งหมดขึ้น GitHub Repository ของคุณ
2. เข้าเว็บไซต์ [Vercel](https://vercel.com) และเข้าสู่ระบบด้วย GitHub
3. กด **Add New Project** แล้วเลือก Repository นี้
4. กด **Deploy** (Vercel จะตรวจจับ Next.js ให้อัตโนมัติ และทุกครั้งที่ Push ขึ้น GitHub เว็บจะอัปเดตให้อัตโนมัติ)
