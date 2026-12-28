import type { Metadata } from 'next';
import { Noto_Sans_Thai } from 'next/font/google';
import './globals.css';

const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-thai',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ClipLoad - ดาวน์โหลดคลิปเป็น MP4 หรือ MP3',
  description:
    'วางลิงก์จาก TikTok หรือ YouTube แล้วเลือกรูปแบบไฟล์ MP4 หรือ MP3 ได้ทันที',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={notoSansThai.variable}>
      <body className="font-sans antialiased bg-[#F7F8FC] text-[#111322]">
        {children}
      </body>
    </html>
  );
}
