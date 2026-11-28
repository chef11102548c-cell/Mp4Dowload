'use client';

import { useLanguage } from '@/hooks/use-language';

interface ProgressBarProps {
  progress: number; // 0-100
  status: 'queued' | 'processing' | 'done' | 'error';
}

export default function ProgressBar({ progress, status }: ProgressBarProps) {
  const { t } = useLanguage();

  const statusLabel = (): string => {
    if (status === 'queued') return t('progress.queued');
    if (progress < 80) return t('progress.processing');
    if (progress < 95) return t('progress.uploading');
    return t('progress.almost');
  };

  return (
    <div className="card p-5 space-y-3">
      {/* Status text */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-[var(--text-secondary)] flex items-center gap-2">
          <svg className="h-4 w-4 animate-spin text-primary-500" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          {statusLabel()}
        </span>
        <span className="font-mono font-semibold text-primary-600 dark:text-primary-400">
          {Math.round(progress)}%
        </span>
      </div>

      {/* Progress bar */}
      <div className="h-3 w-full rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary-500 to-primary-400 transition-all duration-500 ease-out"
          style={{ width: `${Math.min(progress, 100)}%` }}
        />
      </div>
    </div>
  );
}
