import { useEffect, useRef, useState } from 'react';
import { bridge } from './platform';

/**
 * Keyboard-wedge capture: many USB NFC readers (in keyboard-emulation mode) and all common USB
 * QR scanners "type" the payload very fast followed by Enter. We buffer fast keystrokes and emit
 * when an S7ETNA credential is recognised. Human typing (slow) is ignored.
 */
export function useWedgeScanner(onScan: (payload: string) => void, enabled = true) {
  const cb = useRef(onScan);
  cb.current = onScan;
  useEffect(() => {
    if (!enabled) return;
    let buf = '';
    let last = 0;
    const h = (e: KeyboardEvent) => {
      const now = performance.now();
      if (now - last > 60) buf = '';
      last = now;
      if (e.key === 'Enter') {
        const m = /(s7[nq]:1:[A-Za-z0-9_-]{32,128})/.exec(buf);
        if (m) {
          e.preventDefault();
          cb.current(m[1]);
        }
        buf = '';
      } else if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [enabled]);
}

export interface ReaderState { provider: string; readers: string[]; error?: string }

/** PC/SC reader state and card events from the Electron main process. */
export function useNfcReader(onCard: (credential: string) => void, onUnreadable?: () => void) {
  const [state, setState] = useState<ReaderState | null>(null);
  const cb = useRef(onCard);
  cb.current = onCard;
  const ub = useRef(onUnreadable);
  ub.current = onUnreadable;
  useEffect(() => {
    bridge.nfc.state().then(setState).catch(() => setState({ provider: 'none', readers: [] }));
    const offState = bridge.nfc.onState(setState);
    const offCard = bridge.nfc.onCard((c) => cb.current(c));
    const offBad = bridge.nfc.onUnreadable(() => ub.current?.());
    return () => {
      offState();
      offCard();
      offBad();
    };
  }, []);
  return state;
}

/* ---------- NFC simulation wallet (clearly labelled demo mode) ---------- */

export interface SimulatedCard { serial: string; payload: string; label: string; issuedAt: string }

export async function getSimulatedCards(): Promise<SimulatedCard[]> {
  try {
    return JSON.parse((await bridge.secure.get('simulatedCards')) ?? '[]');
  } catch {
    return [];
  }
}

export async function addSimulatedCard(card: SimulatedCard) {
  const cards = (await getSimulatedCards()).filter((c) => c.label !== card.label);
  await bridge.secure.set('simulatedCards', JSON.stringify([card, ...cards].slice(0, 20)));
}
