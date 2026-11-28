'use client';

import { useLanguage } from '@/hooks/use-language';
import type { Locale } from '@/hooks/use-language';

export default function LanguageSwitcher() {
  const { locale, setLocale } = useLanguage();

  const toggle = () => {
    setLocale(locale === 'th' ? 'en' : 'th' as Locale);
  };

  return (
    <button
      onClick={toggle}
      className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium
                 bg-[var(--bg-secondary)] border border-[var(--border-color)]
                 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
      aria-label="Switch language"
    >
      <span className="text-base">{locale === 'th' ? '🇹🇭' : '🇬🇧'}</span>
      <span>{locale === 'th' ? 'TH' : 'EN'}</span>
    </button>
  );
}
