'use client';

import { useLanguage } from '@/hooks/use-language';

interface ConvertButtonProps {
  accepted: boolean;
  onAcceptChange: (accepted: boolean) => void;
  onConvert: () => void;
  loading: boolean;
  disabled: boolean;
}

export default function ConvertButton({
  accepted,
  onAcceptChange,
  onConvert,
  loading,
  disabled,
}: ConvertButtonProps) {
  const { t } = useLanguage();

  return (
    <div className="space-y-4">
      {/* Terms checkbox */}
      <label className="flex items-start gap-3 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onAcceptChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary-600
                     focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700"
        />
        <span className="text-sm text-[var(--text-secondary)] leading-tight">
          {t('convert.terms')}
        </span>
      </label>

      {/* Convert button */}
      <button
        type="button"
        onClick={onConvert}
        disabled={!accepted || loading || disabled}
        className="btn-primary w-full text-base py-3.5"
      >
        {loading ? (
          <>
            <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            {t('convert.converting')}
          </>
        ) : (
          <>
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            {t('convert.button')}
          </>
        )}
      </button>
    </div>
  );
}
