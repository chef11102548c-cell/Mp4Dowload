'use client';

import { useState } from 'react';
import { useLanguage } from '@/hooks/use-language';

interface UrlInputProps {
  onSubmit: (url: string) => void;
  loading: boolean;
  disabled: boolean;
  submitDisabled?: boolean;
}

export default function UrlInput({
  onSubmit,
  loading,
  disabled,
  submitDisabled = false,
}: UrlInputProps) {
  const { t } = useLanguage();
  const [url, setUrl] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (trimmed) onSubmit(trimmed);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={t('input.placeholder')}
          className="input-field flex-1"
          disabled={disabled}
          required
          autoFocus
        />
        <button
          type="submit"
          disabled={loading || disabled || submitDisabled || !url.trim()}
          className="btn-primary whitespace-nowrap"
        >
          {loading ? (
            <>
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              {t('input.checking')}
            </>
          ) : (
            <>
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              {t('input.check')}
            </>
          )}
        </button>
      </div>

      {/* Legal disclaimer */}
      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
        ⚠️ {t('input.disclaimer')}
      </p>
    </form>
  );
}
