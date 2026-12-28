'use client';

import { useRef, useState } from 'react';
import type { FormatMode, VideoInfoResponse } from '@/lib/video-types';

const PREVIEW_OPTIONS = [
  {
    id: 'preview-1080p',
    format: 'mp4' as const,
    label: 'MP4 1080p',
    sublabel: 'ไม่มีลายน้ำ',
    variant: 'primary' as const,
  },
  {
    id: 'preview-720p',
    format: 'mp4' as const,
    label: 'MP4 720p',
    sublabel: 'ขนาดเล็กกว่า',
    variant: 'primary' as const,
  },
  {
    id: 'preview-mp3',
    format: 'mp3' as const,
    label: 'MP3',
    sublabel: 'เฉพาะเสียง',
    variant: 'dark' as const,
  },
];

const GUIDE_STEPS = [
  {
    step: '1',
    title: 'คัดลอกลิงก์',
    description: 'จาก TikTok หรือ YouTube',
  },
  {
    step: '2',
    title: 'วางลิงก์',
    description: 'เลือก MP4 หรือ MP3',
  },
  {
    step: '3',
    title: 'ดาวน์โหลด',
    description: 'เลือกคุณภาพแล้วบันทึกไฟล์',
  },
];

export default function HomePage() {
  const [selectedFormat, setSelectedFormat] = useState<FormatMode>('mp4');
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<VideoInfoResponse | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [placeholder, setPlaceholder] = useState(
    'วางลิงก์ที่นี่ เช่น https://www.tiktok.com/...'
  );

  const inputRef = useRef<HTMLInputElement>(null);

  const focusInputWithPlatform = (platform: 'tiktok' | 'youtube') => {
    setPlaceholder(
      platform === 'tiktok'
        ? 'วางลิงก์ที่นี่ เช่น https://www.tiktok.com/...'
        : 'วางลิงก์ที่นี่ เช่น https://www.youtube.com/watch?v=...'
    );
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setError('กรุณาวางลิงก์จาก TikTok หรือ YouTube ก่อนค้นหา');
      inputRef.current?.focus();
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });

      const data = (await res.json()) as VideoInfoResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'ไม่สามารถค้นหาคลิปได้');
      }

      setVideoInfo(data);
    } catch (err) {
      setVideoInfo(null);
      setError(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการค้นหาคลิป'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = (optionId: string, downloadUrl?: string) => {
    if (!videoInfo || !downloadUrl) {
      setError('กรุณาวางลิงก์และกด "ค้นหาคลิป" ก่อนดาวน์โหลด');
      inputRef.current?.focus();
      return;
    }

    setError(null);
    setDownloadingId(optionId);

    const anchor = document.createElement('a');
    anchor.href = downloadUrl;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    setTimeout(() => {
      setDownloadingId((prev) => (prev === optionId ? null : prev));
    }, 1500);
  };

  const displayedOptions = videoInfo
    ? selectedFormat === 'mp3'
      ? [
          ...videoInfo.options.filter((o) => o.format === 'mp3'),
          ...videoInfo.options.filter((o) => o.format !== 'mp3'),
        ]
      : videoInfo.options
    : PREVIEW_OPTIONS;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FC]">
      {/* Navbar */}
      <header className="w-full bg-white border-b border-[#ECEEF4]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <a
            href="#"
            className="text-xl font-bold text-[#3B38D0] tracking-tight"
          >
            ClipLoad
          </a>
          <nav className="flex items-center gap-6 text-sm font-medium text-[#4F4B7A]">
            <button
              type="button"
              onClick={() => focusInputWithPlatform('tiktok')}
              className="underline underline-offset-4 hover:text-[#3B38D0] transition-colors"
            >
              TikTok
            </button>
            <button
              type="button"
              onClick={() => focusInputWithPlatform('youtube')}
              className="underline underline-offset-4 hover:text-[#3B38D0] transition-colors"
            >
              YouTube
            </button>
            <a
              href="#how-to-use"
              className="underline underline-offset-4 hover:text-[#3B38D0] transition-colors"
            >
              วิธีใช้
            </a>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[740px] mx-auto px-4 pt-12 pb-10 flex flex-col items-center">
        {/* Hero Heading */}
        <h1 className="text-3xl sm:text-[38px] font-bold text-[#111322] text-center leading-tight tracking-tight">
          ดาวน์โหลดคลิปเป็น MP4 หรือ MP3
        </h1>
        <p className="mt-3 text-sm sm:text-[15px] text-[#5E6278] text-center">
          วางลิงก์จาก TikTok หรือ YouTube แล้วเลือกรูปแบบไฟล์
        </p>

        {/* Format Toggle Buttons */}
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedFormat('mp4')}
            className={`px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
              selectedFormat === 'mp4'
                ? 'bg-[#3B38D0] text-white border border-[#3B38D0]'
                : 'bg-white text-[#3B38D0] border border-[#3B38D0]/40 hover:border-[#3B38D0]'
            }`}
          >
            MP4 วิดีโอ
          </button>
          <button
            type="button"
            onClick={() => setSelectedFormat('mp3')}
            className={`px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
              selectedFormat === 'mp3'
                ? 'bg-[#3B38D0] text-white border border-[#3B38D0]'
                : 'bg-white text-[#3B38D0] border border-[#3B38D0]/40 hover:border-[#3B38D0]'
            }`}
          >
            MP3 เสียง
          </button>
        </div>

        {/* Search Card */}
        <form
          onSubmit={handleSearch}
          className="mt-7 w-full bg-white rounded-2xl border border-[#E6E8F0] shadow-[0_2px_10px_rgba(17,19,34,0.03)] p-4 sm:p-5"
        >
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              ref={inputRef}
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={placeholder}
              aria-label="ลิงก์วิดีโอ TikTok หรือ YouTube"
              className="flex-1 rounded-xl border border-[#D8DCE8] bg-white px-4 py-3 text-sm text-[#111322] placeholder:text-[#7D8296] focus:border-[#3B38D0] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-[#111322] px-7 py-3 text-sm font-semibold text-white hover:bg-[#1E2238] disabled:opacity-60 transition-colors shrink-0"
            >
              {loading ? 'กำลังค้นหา...' : 'ค้นหาคลิป'}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2"
            >
              {error}
            </p>
          )}
        </form>

        {/* Result Card */}
        <section
          aria-label="ผลลัพธ์คลิป"
          className="mt-5 w-full bg-white rounded-2xl border border-[#E6E8F0] shadow-[0_2px_10px_rgba(17,19,34,0.03)] p-5 sm:p-6"
        >
          <div className="flex flex-col sm:flex-row gap-5">
            {/* Thumbnail */}
            <div className="w-full sm:w-[136px] h-[196px] rounded-xl bg-[#E4E6EF] overflow-hidden shrink-0 flex items-center justify-center">
              {videoInfo?.thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={videoInfo.thumbnail}
                  alt={videoInfo.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs font-medium text-[#5E6278]">
                  ภาพตัวอย่าง
                </span>
              )}
            </div>

            {/* Metadata + Download Rows */}
            <div className="flex-1 min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#111322] truncate">
                {videoInfo ? videoInfo.title : '[ชื่อคลิป]'}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#5E6278]">
                {videoInfo
                  ? `${videoInfo.author} · ${videoInfo.duration}`
                  : '@[ชื่อผู้สร้าง] · [ความยาว]'}
              </p>

              <div className="mt-4 divide-y divide-[#ECEEF4]">
                {displayedOptions.map((option) => {
                  const isDownloading = downloadingId === option.id;
                  const downloadUrl =
                    'downloadUrl' in option ? option.downloadUrl : undefined;
                  return (
                    <div
                      key={option.id}
                      className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-4"
                    >
                      <div className="text-sm text-[#111322]">
                        <span className="font-bold">{option.label}</span>
                        <span className="text-[#5E6278]">
                          {' '}
                          · {option.sublabel}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDownload(option.id, downloadUrl)}
                        disabled={isDownloading}
                        className={`px-5 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white transition-colors shrink-0 ${
                          option.variant === 'dark'
                            ? 'bg-[#111322] hover:bg-[#1E2238]'
                            : 'bg-[#3B38D0] hover:bg-[#312EB8]'
                        } disabled:opacity-60`}
                      >
                        {isDownloading ? 'กำลังโหลด...' : 'ดาวน์โหลด'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Guide */}
        <section
          id="how-to-use"
          aria-label="วิธีใช้งาน"
          className="mt-6 w-full grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          {GUIDE_STEPS.map((item) => (
            <div
              key={item.step}
              className="bg-white rounded-2xl border border-[#E6E8F0] shadow-[0_2px_10px_rgba(17,19,34,0.03)] p-5"
            >
              <span className="text-sm font-bold text-[#3B38D0]">
                {item.step}
              </span>
              <h3 className="mt-1.5 text-base font-bold text-[#111322]">
                {item.title}
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#5E6278]">
                {item.description}
              </p>
            </div>
          ))}
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full py-6 px-4 text-center">
        <p className="text-xs text-[#6E7387]">
          ดาวน์โหลดเฉพาะคลิปของคุณ หรือคลิปที่ได้รับอนุญาตจากเจ้าของ
        </p>
      </footer>
    </div>
  );
}
