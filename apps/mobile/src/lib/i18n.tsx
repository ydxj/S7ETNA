import { DEFAULT_LOCALE, direction, translate, type Locale, type TranslationKey } from '@s7etna/i18n';
import { formatDate, formatDateTime, formatTime } from '@s7etna/shared-utilities';
import { getLocales } from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

interface I18n {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  rtl: boolean;
  setLocale(l: Locale): void;
  t(k: TranslationKey, p?: Record<string, string | number>): string;
  d(v: string | Date): string;
  dt(v: string | Date): string;
  tm(v: string | Date): string;
}
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const device = getLocales()[0]?.languageCode;
  const [locale, setLocaleState] = useState<Locale>(device === 'ar' || device === 'en' ? device : DEFAULT_LOCALE);
  useEffect(() => {
    SecureStore.getItemAsync('s7.locale').then((v) => (v === 'fr' || v === 'ar' || v === 'en') && setLocaleState(v)).catch(() => undefined);
  }, []);
  const value = useMemo<I18n>(() => {
    const dir = direction(locale);
    return {
      locale,
      dir,
      rtl: dir === 'rtl',
      setLocale: (l) => {
        setLocaleState(l);
        SecureStore.setItemAsync('s7.locale', l).catch(() => undefined);
      },
      t: (k, p) => translate(locale, k, p),
      d: (v) => formatDate(v, locale),
      dt: (v) => formatDateTime(v, locale),
      tm: (v) => formatTime(v, locale),
    };
  }, [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside provider');
  return v;
}
