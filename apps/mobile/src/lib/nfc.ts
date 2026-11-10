import { findNfcCredential } from '@s7etna/validation';
import { Platform } from 'react-native';

/**
 * Phone NFC reader (patients activating their card, professionals identifying a patient).
 * Requires an installed build that includes the native module — not Expo Go.
 * Android: NDEF text record via foreground reader mode. iOS (iPhone 7+): NDEF read in a
 * system-presented session; background tag reading is not used and cards cannot be written.
 * The module is loaded lazily so the app still runs (QR + Medical ID) where NFC is unavailable.
 * The card carries only an opaque token; every decision is taken by the server.
 */
type NfcModule = typeof import('react-native-nfc-manager');
let mod: NfcModule | null | undefined;
let started = false;

function load(): NfcModule | null {
  if (mod !== undefined) return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('react-native-nfc-manager') as NfcModule;
    // In Expo Go the JS package resolves but the native module is missing.
    if (!mod?.default || typeof mod.default.isSupported !== 'function') mod = null;
  } catch {
    mod = null;
  }
  return mod;
}

/** NOT_IN_BUILD: running in Expo Go or a build without the module. */
export type NfcStatus = 'READY' | 'DISABLED' | 'UNSUPPORTED' | 'NOT_IN_BUILD';

export async function nfcStatus(): Promise<NfcStatus> {
  const m = load();
  if (!m) return 'NOT_IN_BUILD';
  try {
    if (!(await m.default.isSupported())) return 'UNSUPPORTED';
    if (!started) {
      await m.default.start();
      started = true;
    }
    if (Platform.OS === 'android' && !(await m.default.isEnabled())) return 'DISABLED';
    return 'READY';
  } catch {
    return 'NOT_IN_BUILD';
  }
}

/** Opens the Android NFC settings screen (no equivalent on iOS, where NFC is always on). */
export async function openNfcSettings() {
  const m = load();
  if (Platform.OS === 'android') await m?.default.goToNfcSetting().catch(() => undefined);
}

export class NfcReadError extends Error {
  constructor(public readonly reason: 'CANCELLED' | 'NO_CREDENTIAL' | 'FAILED') {
    super(reason);
  }
}

/**
 * Waits for one tag and returns the S7ETNA credential text (s7n:1:…).
 * Throws NfcReadError: CANCELLED (user or OS dismissed), NO_CREDENTIAL (not an S7ETNA card), FAILED.
 */
export async function readCredential(alertMessage: string): Promise<string> {
  const m = load();
  if (!m) throw new NfcReadError('FAILED');
  const { default: NfcManager, NfcTech, Ndef } = m;
  try {
    await NfcManager.requestTechnology(NfcTech.Ndef, { alertMessage });
    const tag = await NfcManager.getTag();
    const texts: string[] = [];
    for (const rec of tag?.ndefMessage ?? []) {
      try {
        texts.push(Ndef.text.decodePayload(new Uint8Array(rec.payload)));
      } catch {
        /* not a text record */
      }
    }
    const credential = findNfcCredential(texts);
    if (!credential) throw new NfcReadError('NO_CREDENTIAL');
    return credential;
  } catch (e) {
    if (e instanceof NfcReadError) throw e;
    const msg = String((e as Error)?.message ?? e).toLowerCase();
    throw new NfcReadError(msg.includes('cancel') || msg.includes('invalidat') ? 'CANCELLED' : 'FAILED');
  } finally {
    NfcManager.cancelTechnologyRequest().catch(() => undefined);
  }
}

export async function cancelNfc() {
  const m = load();
  await m?.default.cancelTechnologyRequest().catch(() => undefined);
}
