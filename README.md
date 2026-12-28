# ClipLoad

เว็บแอปพลิเคชันสำหรับดาวน์โหลดคลิปวิดีโอเป็นไฟล์ **MP4** หรือ **MP3** รองรับลิงก์จาก **TikTok** (ไม่มีลายน้ำ) และ **YouTube**

## การใช้งานในเครื่อง (Local Development)

```bash
npm install
npm run dev
```

เปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

## การ Deploy ผ่าน GitHub (แนะนำ: Vercel)

1. Push โค้ดทั้งหมดขึ้น GitHub Repository ของคุณ
2. เข้าเว็บไซต์ [Vercel](https://vercel.com) และเข้าสู่ระบบด้วย GitHub
3. กด **Add New Project** แล้วเลือก Repository นี้
4. กด **Deploy** (Vercel จะตรวจจับ Next.js ให้อัตโนมัติ และทุกครั้งที่ Push ขึ้น GitHub เว็บจะอัปเดตให้อัตโนมัติ)
