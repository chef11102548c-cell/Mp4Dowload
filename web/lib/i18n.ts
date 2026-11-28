'use client';

import {
  createContext,
  createElement,
  useContext,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from 'react';

import th from '@/dictionaries/th.json';
import en from '@/dictionaries/en.json';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type Locale = 'th' | 'en';

type Dict = typeof th;

// Flatten nested keys: "app.title" | "input.placeholder" | …
type FlatKeys<T, Prefix extends string = ''> = T extends object
  ? {
      [K in keyof T]: K extends string
        ? FlatKeys<T[K], Prefix extends '' ? K : `${Prefix}.${K}`>
        : never;
    }[keyof T]
  : Prefix;

export type TranslationKey = FlatKeys<Dict>;

// ---------------------------------------------------------------------------
// Dictionaries
// ---------------------------------------------------------------------------
const dictionaries: Record<Locale, Dict> = { th, en };

function getNestedValue(obj: unknown, path: string): string {
  const keys = path.split('.');
  let current: unknown = obj;
  for (const key of keys) {
    if (current == null || typeof current !== 'object') return path;
    current = (current as Record<string, unknown>)[key];
  }
  return typeof current === 'string' ? current : path;
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------
interface I18nContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('th');

  // Restore from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('locale') as Locale | null;
    if (stored === 'th' || stored === 'en') setLocaleState(stored);
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    localStorage.setItem('locale', l);
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => getNestedValue(dictionaries[locale], key),
    [locale],
  );

  return createElement(
    I18nContext.Provider,
    { value: { locale, setLocale, t } },
    children,
  );
}

export function useLanguage() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useLanguage must be used within I18nProvider');
  return ctx;
}
