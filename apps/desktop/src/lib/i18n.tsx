import { DEFAULT_LOCALE, direction, translate, type Locale, type TranslationKey } from '@s7etna/i18n';
import { formatDate, formatDateTime, formatTime } from '@s7etna/shared-utilities';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

interface I18nValue {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  setLocale(l: Locale): void;
  t(key: TranslationKey, params?: Record<string, string | number>): string;
  d(v: string | Date): string;
  dt(v: string | Date): string;
  tm(v: string | Date): string;
}

const Ctx = createContext<I18nValue | null>(null);

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem('s7.locale');
    if (saved === 'fr' || saved === 'ar' || saved === 'en') return saved;
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_LOCALE;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const dir = direction(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem('s7.locale', l);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      dir,
      setLocale,
      t: (key, params) => translate(locale, key, params),
      d: (v) => formatDate(v, locale),
      dt: (v) => formatDateTime(v, locale),
      tm: (v) => formatTime(v, locale),
    }),
    [locale, dir, setLocale],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside provider');
  return v;
}
