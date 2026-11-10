/**
 * Captures real screenshots of the running desktop renderer (http://localhost:5173, demo data)
 * into apps/website/public/screens. Requires the API (4000) and renderer (5173) to be running.
 *   pnpm --filter @s7etna/website screenshots
 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.RENDERER_URL || 'http://localhost:5173';
const OUT = path.join(__dirname, '..', 'public', 'screens');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(win, expr, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await win.webContents.executeJavaScript(`!!(${expr})`).catch(() => false)) return;
    await sleep(250);
  }
  throw new Error('timeout waiting for ' + expr);
}

let ACCOUNTS = null;
async function login(win, username) {
  if (!ACCOUNTS) ACCOUNTS = (await (await fetch((process.env.API_URL || 'http://localhost:4000/api/v1') + '/auth/demo-accounts')).json()).accounts;
  const name = ACCOUNTS.find((a) => a.username === username).displayName;
  await win.loadURL(BASE + '/?r=' + Date.now() + '#/');
  await waitFor(win, `[...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(name)}))`);
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(name)})).click()`);
  await waitFor(win, `document.querySelector('nav a')`);
  await sleep(1500);
}

async function shot(win, hash, file, ready) {
  await win.webContents.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`);
  if (ready) await waitFor(win, ready);
  await sleep(2200);
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, file), img.toPNG());
  console.log('saved', file, img.getSize());
}

app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({ width: 1440, height: 900, show: false, webPreferences: { offscreen: false } });
  win.webContents.setZoomFactor(1);
  try {
    await login(win, 'admin');
    await shot(win, '#/', 'dashboard.png', `document.querySelector('svg path')`);

    await login(win, 'doctor');
    await shot(win, '#/', 'doctor.png', `document.querySelector('table, ul li')`);
    const id = await win.webContents.executeJavaScript(`(async () => {
      const a = [...document.querySelectorAll('a[href*="#/patients/"]')].find(x => x.textContent.toUpperCase().includes('AHMED BENJELLOUN'));
      return a ? a.getAttribute('href').split('/patients/')[1].split('?')[0] : null;
    })()`);
    if (id) await shot(win, `#/patients/${id}`, 'patient.png', `document.querySelector('[role=tablist]')`);
    else console.warn('patient link not found on doctor workspace');

    await shot(win, '#/patients', 'patients.png', `document.querySelector('table tbody tr')`);

    await login(win, 'nurse');
    await shot(win, '#/', 'nursing.png', `document.querySelector('table, ul li')`);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  app.quit();
});
