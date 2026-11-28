'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage } from '@/hooks/use-language';
import UrlInput from '@/components/url-input';
import VideoInfo, { type VideoInfoData } from '@/components/video-info';
import FormatSelector from '@/components/format-selector';
import ConvertButton from '@/components/convert-button';
import ProgressBar from '@/components/progress-bar';
import DownloadButton from '@/components/download-button';
import TurnstileWidget, { type TurnstileRef } from '@/components/turnstile-widget';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type Step = 'idle' | 'checking' | 'ready' | 'converting' | 'processing' | 'done' | 'error';

interface StatusResponse {
  status: 'queued' | 'processing' | 'done' | 'error';
  progress: number;
  downloadUrl?: string;
  filename?: string;
  expiresAt?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------
export default function HomePage() {
  const { t } = useLanguage();

  // State
  const [step, setStep] = useState<Step>('idle');
  const [url, setUrl] = useState('');
  const [videoInfo, setVideoInfo] = useState<VideoInfoData | null>(null);
  const [format, setFormat] = useState<'mp4' | 'mp3'>('mp4');
  const [quality, setQuality] = useState('720');
  const [accepted, setAccepted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [jobStatus, setJobStatus] = useState<'queued' | 'processing' | 'done' | 'error'>('queued');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [filename, setFilename] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [error, setError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');

  const turnstileRef = useRef<TurnstileRef>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const resetTurnstile = useCallback(() => {
    setTurnstileToken('');
    turnstileRef.current?.reset();
  }, []);

  // ── Cleanup polling on unmount ───────────────────────────────────────
  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // ── Reset everything ────────────────────────────────────────────────
  const resetAll = useCallback(() => {
    setStep('idle');
    setUrl('');
    setVideoInfo(null);
    setFormat('mp4');
    setQuality('720');
    setAccepted(false);
    setProgress(0);
    setJobStatus('queued');
    setDownloadUrl('');
    setFilename('');
    setExpiresAt('');
    setError('');
    resetTurnstile();
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [resetTurnstile]);

  // ── Polling ─────────────────────────────────────────────────────────
  const startPolling = useCallback((id: string) => {
    if (pollRef.current) clearInterval(pollRef.current);

    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/status?id=${encodeURIComponent(id)}`);
        const data: StatusResponse = await res.json();

        if (!res.ok) {
          throw new Error(data.error || t('errors.generic'));
        }

        setProgress(data.progress ?? 0);
        setJobStatus(data.status);

        if (data.status === 'done' && data.downloadUrl) {
          setDownloadUrl(data.downloadUrl);
          setFilename(data.filename || 'download');
          setExpiresAt(data.expiresAt || '');
          setStep('done');
          if (pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
          }
        }

        if (data.status === 'error') {
          setError(data.error || t('errors.generic'));
          setStep('error');
          if (pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
          }
        }
      } catch {
        // Silently retry on transient network hiccups
      }
    }, 2000);
  }, [t]);

  // ── Step 1: Check URL ───────────────────────────────────────────────
  const handleCheck = async (inputUrl: string) => {
    if (!turnstileToken) {
      setError(t('errors.turnstile'));
      setStep('error');
      return;
    }

    setStep('checking');
    setError('');
    setUrl(inputUrl);

    try {
      const res = await fetch('/api/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: inputUrl, turnstileToken }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || t('errors.generic'));
      }

      setVideoInfo({
        title: data.title,
        thumbnail: data.thumbnail,
        duration: data.duration,
        channel: data.channel,
        platform: data.platform,
      });
      setStep('ready');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('errors.generic');
      setError(msg);
      setStep('error');
    } finally {
      // Turnstile tokens are single-use — always issue a fresh token after calling /api/info
      resetTurnstile();
    }
  };

  // ── Step 2: Convert ─────────────────────────────────────────────────
  const handleConvert = async () => {
    if (!accepted) {
      setError(t('errors.termsRequired'));
      return;
    }
    if (!turnstileToken) {
      setError(t('errors.turnstile'));
      return;
    }

    setStep('converting');
    setError('');

    try {
      const res = await fetch('/api/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          format,
          quality,
          turnstileToken,
          acceptedTerms: true,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || t('errors.generic'));
      }

      setProgress(0);
      setJobStatus('queued');
      setStep('processing');
      startPolling(data.jobId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('errors.generic');
      setError(msg);
      setStep('error');
      resetTurnstile();
    }
  };

  const showTurnstile =
    step === 'idle' || step === 'checking' || step === 'error' || step === 'ready';

  // ── Render ──────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      {/* Hero */}
      <div className="text-center mb-8">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
          {t('app.title').split('—')[0]}
        </h1>
        <p className="mt-2 text-[var(--text-secondary)]">
          {t('app.subtitle')}
        </p>
      </div>

      <div className="space-y-6">
        {/* URL Input — visible on idle / checking / error */}
        {(step === 'idle' || step === 'checking' || step === 'error') && (
          <UrlInput
            onSubmit={handleCheck}
            loading={step === 'checking'}
            disabled={step === 'checking'}
            submitDisabled={!turnstileToken}
          />
        )}

        {/* Error banner */}
        {step === 'error' && error && (
          <div className="card border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-4 flex items-start gap-3">
            <span className="text-red-500 text-lg flex-shrink-0">⚠️</span>
            <div>
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
              <button
                type="button"
                onClick={resetAll}
                className="mt-2 text-xs text-primary-600 hover:underline"
              >
                {t('download.newConversion')}
              </button>
            </div>
          </div>
        )}

        {/* Video info */}
        {videoInfo && (step === 'ready' || step === 'converting') && (
          <div className="space-y-2">
            <VideoInfo info={videoInfo} />
            {step === 'ready' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={resetAll}
                  className="text-xs text-[var(--text-secondary)] hover:text-primary-500 transition-colors"
                >
                  ← {t('input.changeUrl')}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Format selector */}
        {step === 'ready' && (
          <FormatSelector
            format={format}
            quality={quality}
            onFormatChange={setFormat}
            onQualityChange={setQuality}
          />
        )}

        {/* Single persistent Turnstile widget for info & convert steps */}
        {showTurnstile && (
          <div className="flex justify-center">
            <TurnstileWidget
              ref={turnstileRef}
              onVerify={setTurnstileToken}
              onExpire={() => setTurnstileToken('')}
            />
          </div>
        )}

        {/* Convert button */}
        {step === 'ready' && (
          <ConvertButton
            accepted={accepted}
            onAcceptChange={setAccepted}
            onConvert={handleConvert}
            loading={false}
            disabled={!turnstileToken}
          />
        )}

        {/* Converting state */}
        {step === 'converting' && (
          <div className="card p-5 text-center text-[var(--text-secondary)]">
            <svg className="h-6 w-6 animate-spin mx-auto text-primary-500" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="mt-2 text-sm">{t('convert.converting')}</p>
          </div>
        )}

        {/* Progress bar */}
        {step === 'processing' && (
          <ProgressBar progress={progress} status={jobStatus} />
        )}

        {/* Download */}
        {step === 'done' && downloadUrl && (
          <DownloadButton
            downloadUrl={downloadUrl}
            filename={filename}
            expiresAt={expiresAt}
            onNewConversion={resetAll}
          />
        )}
      </div>
    </div>
  );
}
