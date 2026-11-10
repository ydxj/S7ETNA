import type { Locale } from '@s7etna/shared-types';

export const MOROCCO_TIMEZONE = 'Africa/Casablanca';

const LOCALE_TAGS: Record<Locale, string> = { fr: 'fr-MA', ar: 'ar-MA', en: 'en-GB' };

export function localeTag(locale: Locale): string {
  return LOCALE_TAGS[locale] ?? 'fr-MA';
}

export function isRtl(locale: Locale): boolean {
  return locale === 'ar';
}

function fmt(date: string | Date, locale: Locale, opts: Intl.DateTimeFormatOptions): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';
  // Latin digits keep medical values unambiguous across all three interface languages.
  return new Intl.DateTimeFormat(localeTag(locale) + '-u-nu-latn', { timeZone: MOROCCO_TIMEZONE, ...opts }).format(d);
}

export const formatDate = (d: string | Date, l: Locale = 'fr') =>
  fmt(d, l, { day: '2-digit', month: 'short', year: 'numeric' });
export const formatTime = (d: string | Date, l: Locale = 'fr') =>
  fmt(d, l, { hour: '2-digit', minute: '2-digit', hour12: false });
export const formatDateTime = (d: string | Date, l: Locale = 'fr') =>
  fmt(d, l, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

export function ageFrom(dateOfBirth: string | Date, now = new Date()): number {
  const dob = typeof dateOfBirth === 'string' ? new Date(dateOfBirth) : dateOfBirth;
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age;
}

export function initials(first: string, last: string): string {
  return `${first?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase();
}

/** Visually groups a Medical ID for reading aloud: S7-MA-ABCD EFGH. */
export function displayMedicalId(id: string): string {
  const parts = id.split('-');
  if (parts.length !== 3) return id;
  return `${parts[0]}-${parts[1]}-${parts[2].slice(0, 4)} ${parts[2].slice(4)}`;
}

/** Midnight-to-midnight bounds of "today" in Morocco, as UTC instants. */
export function moroccoDayBounds(ref = new Date()): { start: Date; end: Date } {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: MOROCCO_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ref);
  const probe = new Date(`${ymd}T00:00:00Z`);
  const offsetMin = tzOffsetMinutes(probe);
  const start = new Date(probe.getTime() - offsetMin * 60000);
  return { start, end: new Date(start.getTime() + 86400000) };
}

function tzOffsetMinutes(d: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: MOROCCO_TIMEZONE, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'));
  return Math.round((asUtc - d.getTime()) / 60000);
}

/** Converts a Morocco wall-clock date + "HH:mm" into a UTC instant (handles the Ramadan offset change). */
export function moroccoLocalToUtc(ymd: string, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const naive = new Date(`${ymd}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
  const offset = tzOffsetMinutes(naive);
  return new Date(naive.getTime() - offset * 60000);
}

/** YYYY-MM-DD of an instant in Morocco. */
export function moroccoYmd(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: MOROCCO_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function relativeDue(scheduledAt: string | Date, now = new Date()): 'OVERDUE' | 'DUE' | 'UPCOMING' {
  const t = (typeof scheduledAt === 'string' ? new Date(scheduledAt) : scheduledAt).getTime();
  const diff = t - now.getTime();
  if (diff < -60 * 60000) return 'OVERDUE';
  if (diff <= 60 * 60000) return 'DUE';
  return 'UPCOMING';
}
