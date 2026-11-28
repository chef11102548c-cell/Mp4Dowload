'use client';

import { useState, useEffect } from 'react';
import { useLanguage } from '@/hooks/use-language';

interface DownloadButtonProps {
  downloadUrl: string;
  filename: string;
  expiresAt: string;
  onNewConversion: () => void;
}

function useCountdown(expiresAt: string) {
  const [remaining, setRemaining] = useState(() => {
    return Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setRemaining(diff);
      if (diff <= 0) clearInterval(timer);
    }, 1000);

    return () => clearInterval(timer);
  }, [expiresAt]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  return {
    remaining,
    display: `${mins}:${secs.toString().padStart(2, '0')}`,
    expired: remaining <= 0,
  };
}

export default function DownloadButton({
  downloadUrl,
  filename,
  expiresAt,
  onNewConversion,
}: DownloadButtonProps) {
  const { t } = useLanguage();
  const { display, expired } = useCountdown(expiresAt);

  return (
    <div className="card p-5 space-y-4">
      {expired ? (
        <>
          {/* Expired state */}
          <div className="text-center space-y-2">
            <div className="text-3xl">⏰</div>
            <p className="text-sm text-red-500 font-medium">{t('download.expired')}</p>
          </div>
        </>
      ) : (
        <>
          {/* Download available */}
          <div className="text-center space-y-1">
            <div className="text-3xl">✅</div>
          </div>

          <a
            href={downloadUrl}
            download={filename}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary w-full text-base py-3.5 text-center"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {t('download.button')} — {filename}
          </a>

          {/* Expiry countdown */}
          <p className="text-center text-xs text-[var(--text-secondary)]">
            {t('download.expires')}:{' '}
            <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
              {display}
            </span>
          </p>
        </>
      )}

      {/* New conversion button */}
      <button
        type="button"
        onClick={onNewConversion}
        className="btn-secondary w-full"
      >
        {t('download.newConversion')}
      </button>
    </div>
  );
}
