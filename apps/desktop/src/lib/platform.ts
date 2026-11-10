/**
 * Access to the Electron preload bridge, with a browser fallback so the renderer can also run in
 * a plain browser during development (no secure storage there: the session lives in memory only).
 */
export interface S7Bridge {
  secure: { get(key: 'refreshToken' | 'simulatedCards'): Promise<string | null>; set(key: 'refreshToken' | 'simulatedCards', value: string | null): Promise<void> };
  appInfo(): Promise<{ version: string; apiUrl: string; deviceId: string; platform: string; encryption: boolean }>;
  nfc: {
    state(): Promise<{ provider: string; readers: string[]; error?: string }>;
    onCard(cb: (credential: string) => void): () => void;
    onUnreadable(cb: () => void): () => void;
    onState(cb: (s: { provider: string; readers: string[]; error?: string }) => void): () => void;
  };
}

declare global {
  interface Window {
    s7?: S7Bridge;
  }
}

const memory = new Map<string, string | null>();
const browserFallback: S7Bridge = {
  secure: {
    get: async (k) => memory.get(k) ?? null,
    set: async (k, v) => void memory.set(k, v),
  },
  appInfo: async () => ({ version: '0.1.0-web', apiUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:4000', deviceId: browserDeviceId(), platform: 'web', encryption: false }),
  nfc: {
    state: async () => ({ provider: 'none', readers: [], error: 'Browser preview: no NFC hardware access' }),
    onCard: () => () => undefined,
    onUnreadable: () => () => undefined,
    onState: () => () => undefined,
  },
};

function browserDeviceId(): string {
  try {
    let id = sessionStorage.getItem('s7.deviceId');
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem('s7.deviceId', id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

export const bridge: S7Bridge = window.s7 ?? browserFallback;
export const isElectron = !!window.s7;
