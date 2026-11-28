'use client';

import { useLanguage } from '@/hooks/use-language';

interface FormatSelectorProps {
  format: 'mp4' | 'mp3';
  quality: string;
  onFormatChange: (format: 'mp4' | 'mp3') => void;
  onQualityChange: (quality: string) => void;
}

const MP4_QUALITIES = [
  { value: '360', label: '360p' },
  { value: '720', label: '720p (HD)' },
  { value: '1080', label: '1080p (Full HD)' },
];

const MP3_QUALITIES = [
  { value: '128', label: '128 kbps' },
  { value: '192', label: '192 kbps' },
  { value: '320', label: '320 kbps' },
];

export default function FormatSelector({
  format,
  quality,
  onFormatChange,
  onQualityChange,
}: FormatSelectorProps) {
  const { t } = useLanguage();
  const qualities = format === 'mp4' ? MP4_QUALITIES : MP3_QUALITIES;

  const handleFormatChange = (newFormat: 'mp4' | 'mp3') => {
    onFormatChange(newFormat);
    // Reset quality to default for the new format
    onQualityChange(newFormat === 'mp4' ? '720' : '192');
  };

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-[var(--text-secondary)]">
        {t('format.title')}
      </h4>

      {/* Format toggle */}
      <div className="flex rounded-xl border border-[var(--border-color)] overflow-hidden">
        <button
          type="button"
          onClick={() => handleFormatChange('mp4')}
          className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
            format === 'mp4'
              ? 'bg-primary-600 text-white'
              : 'bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          <span className="mr-1.5">🎬</span>
          {t('format.video')}
        </button>
        <button
          type="button"
          onClick={() => handleFormatChange('mp3')}
          className={`flex-1 py-2.5 text-sm font-medium transition-colors border-l border-[var(--border-color)] ${
            format === 'mp3'
              ? 'bg-primary-600 text-white'
              : 'bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          <span className="mr-1.5">🎵</span>
          {t('format.audio')}
        </button>
      </div>

      {/* Quality selector */}
      <div>
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          {t('format.quality')}
        </label>
        <select
          value={quality}
          onChange={(e) => onQualityChange(e.target.value)}
          className="input-field"
        >
          {qualities.map((q) => (
            <option key={q.value} value={q.value}>
              {q.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
