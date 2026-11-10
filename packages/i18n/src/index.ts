import { fr, type Dictionary } from './fr';
import { en } from './en';
import { ar } from './ar';

export type Locale = 'fr' | 'ar' | 'en';
export const LOCALES: { code: Locale; label: string; dir: 'ltr' | 'rtl' }[] = [
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
  { code: 'en', label: 'English', dir: 'ltr' },
];
export const DEFAULT_LOCALE: Locale = 'fr';
export const dictionaries: Record<Locale, Dictionary> = { fr, en, ar };
export type { Dictionary };

type Path<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Path<T[K], `${P}${K}.`>;
}[keyof T & string];
export type TranslationKey = Path<Dictionary>;

function lookup(dict: unknown, key: string): string | undefined {
  let cur: unknown = dict;
  for (const part of key.split('.')) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) cur = (cur as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof cur === 'string' ? cur : undefined;
}

/** Translate with {param} interpolation; falls back to French, then to the key itself. */
export function translate(locale: Locale, key: TranslationKey | string, params?: Record<string, string | number>): string {
  const raw = lookup(dictionaries[locale], key) ?? lookup(dictionaries.fr, key) ?? key;
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, p) => (p in params ? String(params[p]) : `{${p}}`));
}

export function direction(locale: Locale): 'ltr' | 'rtl' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

/** Returns every key missing from a dictionary compared with French (used by tests). */
export function missingKeys(locale: Locale): string[] {
  const out: string[] = [];
  const walk = (ref: Record<string, unknown>, cmp: Record<string, unknown> | undefined, prefix: string) => {
    for (const k of Object.keys(ref)) {
      const v = ref[k];
      const c = cmp?.[k];
      if (typeof v === 'string') {
        if (typeof c !== 'string' || !c.length) out.push(prefix + k);
      } else walk(v as Record<string, unknown>, c as Record<string, unknown> | undefined, `${prefix}${k}.`);
    }
  };
  walk(fr as unknown as Record<string, unknown>, dictionaries[locale] as unknown as Record<string, unknown>, '');
  return out;
}
