import { contextBridge, ipcRenderer } from 'electron';

/**
 * The only surface the renderer can reach. No Node APIs, no generic IPC: each function maps to
 * one whitelisted channel in the main process.
 */
const api = {
  secure: {
    get: (key: 'refreshToken' | 'simulatedCards'): Promise<string | null> => ipcRenderer.invoke('secure:get', key),
    set: (key: 'refreshToken' | 'simulatedCards', value: string | null): Promise<void> => ipcRenderer.invoke('secure:set', key, value),
  },
  appInfo: (): Promise<{ version: string; apiUrl: string; deviceId: string; platform: string; encryption: boolean }> => ipcRenderer.invoke('app:info'),
  nfc: {
    state: (): Promise<{ provider: string; readers: string[]; error?: string }> => ipcRenderer.invoke('nfc:state'),
    onCard: (cb: (credential: string) => void) => {
      const h = (_: unknown, c: string) => cb(c);
      ipcRenderer.on('nfc:card', h);
      return () => ipcRenderer.removeListener('nfc:card', h);
    },
    onUnreadable: (cb: () => void) => {
      const h = () => cb();
      ipcRenderer.on('nfc:unreadable', h);
      return () => ipcRenderer.removeListener('nfc:unreadable', h);
    },
    onState: (cb: (s: { provider: string; readers: string[]; error?: string }) => void) => {
      const h = (_: unknown, s: { provider: string; readers: string[]; error?: string }) => cb(s);
      ipcRenderer.on('nfc:state', h);
      return () => ipcRenderer.removeListener('nfc:state', h);
    },
  },
};

contextBridge.exposeInMainWorld('s7', api);
export type S7Bridge = typeof api;
