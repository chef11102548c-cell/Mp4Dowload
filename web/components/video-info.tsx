'use client';

import { useLanguage } from '@/hooks/use-language';

interface VideoInfoData {
  title: string;
  thumbnail: string;
  duration: number;
  channel: string;
  platform: string;
}

interface VideoInfoProps {
  info: VideoInfoData;
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function platformIcon(platform: string): string {
  const p = platform.toLowerCase();
  if (p.includes('youtube')) return '▶️';
  if (p.includes('tiktok')) return '🎵';
  return '🎬';
}

export default function VideoInfo({ info }: VideoInfoProps) {
  const { t } = useLanguage();

  return (
    <div className="card p-4 flex gap-4">
      {/* Thumbnail */}
      <div className="flex-shrink-0">
        {info.thumbnail ? (
          <img
            src={info.thumbnail}
            alt={info.title}
            className="w-32 h-20 sm:w-40 sm:h-24 object-cover rounded-lg bg-gray-200 dark:bg-gray-700"
          />
        ) : (
          <div className="w-32 h-20 sm:w-40 sm:h-24 rounded-lg bg-gray-200 dark:bg-gray-700 flex items-center justify-center text-2xl">
            🎬
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0">
        <h3 className="font-semibold text-sm sm:text-base leading-tight line-clamp-2">
          {info.title}
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
          <span className="flex items-center gap-1">
            {platformIcon(info.platform)}
            {info.channel}
          </span>
          <span className="flex items-center gap-1">
            🕒 {formatDuration(info.duration)}
          </span>
        </div>
      </div>
    </div>
  );
}

export type { VideoInfoData };
