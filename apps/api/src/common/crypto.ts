import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'crypto';
import { MEDICAL_ID_ALPHABET, MEDICAL_ID_BODY_LENGTH, medicalIdCheckChar } from '@s7etna/validation';

/**
 * Password hashing with scrypt (memory-hard, built into Node — no native addon to ship on
 * Windows). Format: scrypt$N$r$p$salt$hash, so parameters can be raised later without migration.
 */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function scrypt(pw: string, salt: Buffer, keylen: number, opts: { N: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(pw, salt, keylen, { ...opts, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, SCRYPT.keylen, SCRYPT);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), hash.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, N, r, p, saltB64, hashB64] = stored.split('$');
  if (alg !== 'scrypt' || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Used for unknown accounts so their login timing matches a wrong password. */
export const DUMMY_PASSWORD_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

/** 256-bit URL-safe random token. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function sha256(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

/** Keyed hash for identification tokens and identifiers: a database leak alone cannot be brute-forced offline. */
export function hmac(pepper: string, value: string): string {
  return createHmac('sha256', pepper).update(value).digest('hex');
}

export function generateMedicalId(prefix: string, country: string): string {
  let body = '';
  for (let i = 0; i < MEDICAL_ID_BODY_LENGTH; i++) body += MEDICAL_ID_ALPHABET[randomInt(MEDICAL_ID_ALPHABET.length)];
  return `${prefix}-${country}-${body}${medicalIdCheckChar(body)}`;
}

export function generateCardSerial(): string {
  let s = '';
  for (let i = 0; i < 10; i++) s += MEDICAL_ID_ALPHABET[randomInt(MEDICAL_ID_ALPHABET.length)];
  return `NFC-${s.slice(0, 5)}-${s.slice(5)}`;
}
