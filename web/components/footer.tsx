'use client';

import Link from 'next/link';
import { useLanguage } from '@/hooks/use-language';

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-[var(--border-color)] mt-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-[var(--text-secondary)]">
        <p>© {new Date().getFullYear()} {t('app.brand')}</p>
        <nav className="flex items-center gap-4">
          <Link href="/terms" className="hover:text-primary-500 transition-colors">
            {t('nav.terms')}
          </Link>
          <Link href="/privacy" className="hover:text-primary-500 transition-colors">
            {t('nav.privacy')}
          </Link>
          <Link href="/takedown" className="hover:text-primary-500 transition-colors">
            {t('nav.takedown')}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
