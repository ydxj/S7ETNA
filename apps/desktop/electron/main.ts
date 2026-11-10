import { app, BrowserWindow, ipcMain, safeStorage, session, shell } from 'electron';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { PcscProvider } from './nfc';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const API_URL = process.env.S7ETNA_API_URL ?? 'http://localhost:4000';
let win: BrowserWindow | null = null;

/* ---------- Secure local storage (OS-level encryption via DPAPI on Windows) ---------- */

const storeDir = () => {
  const d = join(app.getPath('userData'), 'secure');
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
  return d;
};
const ALLOWED_KEYS = new Set(['refreshToken', 'simulatedCards', 'deviceId']);

function secureGet(key: string): string | null {
  if (!ALLOWED_KEYS.has(key)) return null;
  const f = join(storeDir(), `${key}.bin`);
  if (!existsSync(f)) return null;
  const buf = readFileSync(f);
  if (!buf.length || !safeStorage.isEncryptionAvailable()) return null;
  try {
    return safeStorage.decryptString(buf);
  } catch {
    // Written under another OS user/profile or corrupted: treat as absent (the session simply restarts).
    return null;
  }
}
function secureSet(key: string, value: string | null) {
  if (!ALLOWED_KEYS.has(key)) return;
  const f = join(storeDir(), `${key}.bin`);
  if (value === null) {
    if (existsSync(f)) writeFileSync(f, Buffer.alloc(0));
    return;
  }
  // Refuse to persist secrets in plain text when OS encryption is unavailable.
  if (!safeStorage.isEncryptionAvailable()) return;
  writeFileSync(f, safeStorage.encryptString(value), { mode: 0o600 });
}

function deviceId(): string {
  let id = secureGet('deviceId');
  if (!id) {
    id = randomUUID();
    secureSet('deviceId', id);
  }
  return id;
}

/* ---------- Window ---------- */

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'S7ETNA',
    backgroundColor: '#FAF8F4',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => win?.show());

  // Block in-app navigation and popups; external links open in the OS browser only if https.
  win.webContents.on('will-navigate', (e, url) => {
    if (DEV_URL && url.startsWith(DEV_URL)) return;
    if (!url.startsWith('file://')) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(async () => {
  const apiOrigin = new URL(API_URL).origin;
  const wsOrigin = apiOrigin.replace(/^http/, 'ws');
  session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
    const devExtra = DEV_URL ? ` ${DEV_URL} ws://localhost:5173 'unsafe-eval' 'unsafe-inline'` : '';
    cb({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          `default-src 'self'${devExtra}; script-src 'self'${devExtra}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; font-src 'self' data:; connect-src 'self' ${apiOrigin} ${wsOrigin}${devExtra}; frame-src 'none'; object-src 'none'; base-uri 'none'`,
        ],
      },
    });
  });
  // Camera only (for QR scanning); every other permission is denied.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'media'));

  const nfc = new PcscProvider();
  nfc.on('card', (credential: string) => win?.webContents.send('nfc:card', credential));
  nfc.on('unreadable', () => win?.webContents.send('nfc:unreadable'));
  nfc.on('state', (s) => win?.webContents.send('nfc:state', s));
  await nfc.start();

  ipcMain.handle('secure:get', (_e, key: string) => secureGet(String(key)));
  ipcMain.handle('secure:set', (_e, key: string, value: string | null) => secureSet(String(key), value === null ? null : String(value)));
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), apiUrl: API_URL, deviceId: deviceId(), platform: process.platform, encryption: safeStorage.isEncryptionAvailable() }));
  ipcMain.handle('nfc:state', () => nfc.state());

  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault());
});
