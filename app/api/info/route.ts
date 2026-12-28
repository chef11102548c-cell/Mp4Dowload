import { NextRequest, NextResponse } from 'next/server';
import {
  detectPlatform,
  fetchTikTokInfo,
  fetchYouTubeInfo,
} from '@/lib/video-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { url?: unknown };
    const url = typeof body?.url === 'string' ? body.url.trim() : '';

    if (!url) {
      return NextResponse.json(
        { error: 'กรุณาวางลิงก์วิดีโอก่อนค้นหา' },
        { status: 400 }
      );
    }

    const platform = detectPlatform(url);
    if (!platform) {
      return NextResponse.json(
        { error: 'รองรับเฉพาะลิงก์จาก TikTok หรือ YouTube เท่านั้น' },
        { status: 400 }
      );
    }

    const info =
      platform === 'tiktok'
        ? await fetchTikTokInfo(url)
        : await fetchYouTubeInfo(url);

    return NextResponse.json(info, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'เกิดข้อผิดพลาดในการดึงข้อมูลคลิป';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
