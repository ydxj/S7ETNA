// Development runner: Vite dev server for the renderer + esbuild for main/preload + Electron.
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { createServer } from 'vite';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const server = await createServer({ configFile: 'vite.config.ts' });
await server.listen();
const url = `http://localhost:${server.config.server.port}`;
const common = { bundle: true, platform: 'node', target: 'node20', format: 'cjs', external: ['electron', 'nfc-pcsc'], sourcemap: true };
await build({ ...common, entryPoints: ['electron/main.ts'], outfile: 'dist-electron/main.js' });
await build({ ...common, entryPoints: ['electron/preload.ts'], outfile: 'dist-electron/preload.js' });
const electron = spawn(require('electron'), ['.'], { stdio: 'inherit', env: { ...process.env, VITE_DEV_SERVER_URL: url } });
electron.on('close', () => { server.close(); process.exit(0); });
