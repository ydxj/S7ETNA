/**
 * Validation rules shared by the API (class-validator DTOs reference these constants)
 * and by the desktop/mobile forms. Business validation is enforced server-side; these
 * helpers give users immediate, consistent feedback.
 */
import { CREDENTIAL_PREFIX } from '@s7etna/shared-types';

/** Crockford-style alphabet without I, L, O, U to avoid transcription errors. */
export const MEDICAL_ID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const MEDICAL_ID_BODY_LENGTH = 7; // + 1 check character = 8

export function medicalIdCheckChar(body: string): string {
  // Weighted mod-31 checksum: catches nearly all single-character substitutions and adjacent transpositions.
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const v = MEDICAL_ID_ALPHABET.indexOf(body[i]);
    if (v < 0) throw new Error('Invalid character in Medical ID body');
    sum += v * (i + 1) * (i % 2 === 0 ? 3 : 1);
  }
  return MEDICAL_ID_ALPHABET[sum % 31];
}

export function medicalIdPattern(prefix = 'S7', country = 'MA'): RegExp {
  return new RegExp(`^${prefix}-${country}-[${MEDICAL_ID_ALPHABET}]{8}$`);
}

export function normalizeMedicalId(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

export function isValidMedicalId(id: string, prefix = 'S7', country = 'MA'): boolean {
  const normalized = normalizeMedicalId(id);
  if (!medicalIdPattern(prefix, country).test(normalized)) return false;
  const code = normalized.split('-')[2];
  return medicalIdCheckChar(code.slice(0, MEDICAL_ID_BODY_LENGTH)) === code[MEDICAL_ID_BODY_LENGTH];
}

export type CredentialKind = 'NFC' | 'QR';
/**
 * Finds an S7ETNA NFC credential inside the text records read from a tag (NDEF records may carry
 * a language prefix, whitespace or other records). Returns the credential string or null.
 * Only the NFC prefix is accepted: a QR token written onto a tag is not a card.
 */
export function findNfcCredential(records: readonly string[]): string | null {
  const prefix = CREDENTIAL_PREFIX.NFC;
  for (const text of records) {
    const at = text.indexOf(prefix);
    if (at < 0) continue;
    const token = /^[A-Za-z0-9_-]+/.exec(text.slice(at + prefix.length))?.[0] ?? '';
    const candidate = prefix + token;
    if (parseCredential(candidate)?.kind === 'NFC') return candidate;
  }
  return null;
}

export function parseCredential(raw: string): { kind: CredentialKind; token: string } | null {
  const value = raw.trim();
  for (const kind of ['NFC', 'QR'] as const) {
    const prefix = CREDENTIAL_PREFIX[kind];
    if (value.startsWith(prefix)) {
      const token = value.slice(prefix.length);
      if (/^[A-Za-z0-9_-]{32,128}$/.test(token)) return { kind, token };
      return null;
    }
  }
  return null;
}

export const PASSWORD_POLICY = {
  minLength: 10,
  pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,128}$/,
  description: 'At least 10 characters with upper-case, lower-case and a digit.',
};

export function isStrongPassword(pw: string): boolean {
  return PASSWORD_POLICY.pattern.test(pw);
}

/** Moroccan phone numbers: +2125/6/7XXXXXXXX or 05/06/07XXXXXXXX. */
export const MOROCCAN_PHONE = /^(?:\+212|0)[5-7]\d{8}$/;
export function normalizePhone(p: string): string {
  const digits = p.replace(/[\s.-]/g, '');
  return digits.startsWith('0') ? '+212' + digits.slice(1) : digits;
}

/** CIN (Carte d'Identité Nationale) — 1–2 letters followed by digits. */
export const CIN_PATTERN = /^[A-Z]{1,2}\d{3,7}$/;

/**
 * Plausibility ranges for vital signs. Values outside are rejected as data-entry errors;
 * values outside the "normal" band are flagged for attention (never interpreted clinically).
 */
export const VITAL_SIGNS = {
  HEART_RATE: { unit: 'bpm', min: 20, max: 250, normal: [60, 100] as [number, number] },
  SYSTOLIC_BP: { unit: 'mmHg', min: 50, max: 260, normal: [90, 140] as [number, number] },
  DIASTOLIC_BP: { unit: 'mmHg', min: 30, max: 160, normal: [60, 90] as [number, number] },
  TEMPERATURE: { unit: '°C', min: 30, max: 44, normal: [36.1, 37.8] as [number, number] },
  RESPIRATORY_RATE: { unit: '/min', min: 4, max: 70, normal: [12, 20] as [number, number] },
  SPO2: { unit: '%', min: 50, max: 100, normal: [95, 100] as [number, number] },
  GLUCOSE: { unit: 'g/L', min: 0.2, max: 6, normal: [0.7, 1.1] as [number, number] },
  WEIGHT: { unit: 'kg', min: 0.3, max: 400, normal: [0.3, 400] as [number, number] },
  PAIN_SCORE: { unit: '/10', min: 0, max: 10, normal: [0, 3] as [number, number] },
} as const;
export type VitalSignCode = keyof typeof VITAL_SIGNS;

export function checkVital(code: VitalSignCode, value: number): 'INVALID' | 'NORMAL' | 'ABNORMAL' {
  const r = VITAL_SIGNS[code];
  if (!Number.isFinite(value) || value < r.min || value > r.max) return 'INVALID';
  return value < r.normal[0] || value > r.normal[1] ? 'ABNORMAL' : 'NORMAL';
}

export const EMERGENCY_REASONS = [
  'UNCONSCIOUS_PATIENT',
  'LIFE_THREATENING_CONDITION',
  'PATIENT_UNABLE_TO_CONSENT',
  'MASS_CASUALTY_EVENT',
  'OTHER',
] as const;
export type EmergencyReason = (typeof EMERGENCY_REASONS)[number];

/** Lightweight similarity used for duplicate-identity candidates (never for auto-merge). */
export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z؀-ۿ]/g, '');
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export function nameSimilarity(a: string, b: string): number {
  const x = normalizeName(a);
  const y = normalizeName(b);
  if (!x.length && !y.length) return 1;
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}
