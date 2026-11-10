import { EventEmitter } from 'events';

/**
 * NFC hardware abstraction. Patient-identification logic never depends on a specific reader:
 * every provider emits the same `card` event with the raw NDEF text record (s7n:1:<token>).
 *
 * Providers:
 *  - PcscProvider: PC/SC readers (ACS ACR122U / ACR1252U, HID Omnikey 5022/5427, Identiv uTrust)
 *    via the optional native module `nfc-pcsc`. Loaded lazily; if absent, the app keeps working.
 *  - Keyboard-wedge readers and USB QR scanners are handled in the renderer (they type text).
 *  - Simulation mode lives in the renderer and is always clearly labelled.
 */
export type ReaderState = { provider: 'pcsc' | 'none'; readers: string[]; error?: string };

export interface NfcProvider extends EventEmitter {
  start(): Promise<void>;
  state(): ReaderState;
}

const NDEF_TEXT_PREFIX = /s7n:1:[A-Za-z0-9_-]{32,128}/;

/** Extracts the S7ETNA credential from raw NTAG user memory (NDEF TLV) without a full NDEF parser. */
export function extractCredential(data: Buffer): string | null {
  const m = NDEF_TEXT_PREFIX.exec(data.toString('latin1'));
  return m ? m[0] : null;
}

export class PcscProvider extends EventEmitter implements NfcProvider {
  private readers = new Set<string>();
  private error: string | undefined;

  async start() {
    let NFC: new () => EventEmitter;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      NFC = require('nfc-pcsc').NFC;
    } catch {
      this.error = 'PC/SC driver module not installed (see NFC_INTEGRATION.md)';
      return;
    }
    const nfc = new NFC();
    nfc.on('reader', (reader: EventEmitter & { reader: { name: string }; autoProcessing: boolean; read: (block: number, len: number) => Promise<Buffer> }) => {
      this.readers.add(reader.reader.name);
      this.emit('state', this.state());
      reader.autoProcessing = false;
      reader.on('card', async () => {
        try {
          // NTAG213/215/216: user memory starts at page 4; 144 bytes covers an S7ETNA record.
          const data = await reader.read(4, 144);
          const credential = extractCredential(data);
          this.emit(credential ? 'card' : 'unreadable', credential);
        } catch {
          this.emit('unreadable', null);
        }
      });
      reader.on('end', () => {
        this.readers.delete(reader.reader.name);
        this.emit('state', this.state());
      });
      reader.on('error', () => undefined);
    });
    nfc.on('error', (e: Error) => {
      this.error = e.message;
      this.emit('state', this.state());
    });
  }

  state(): ReaderState {
    return { provider: this.readers.size ? 'pcsc' : 'none', readers: [...this.readers], error: this.error };
  }
}
