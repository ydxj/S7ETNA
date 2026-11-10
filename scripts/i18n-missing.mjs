// Lists translation keys referenced in the apps (t('…') / `prefix.${x}` literals excluded) that
// are missing from the canonical French dictionary. Usage: node scripts/i18n-missing.mjs apps/desktop/src apps/mobile
import { readdirSync, readFileSync, statSync } from 'fs';
import { createRequire } from 'module';
import { join } from 'path';

const require = createRequire(import.meta.url);
const { dictionaries } = require('../packages/i18n/dist/index.js');
const fr = dictionaries.fr;
const has = (key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), fr) !== undefined;

const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (f === 'node_modules' || f === 'dist' || f.startsWith('.')) continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|jsx?)$/.test(f)) files.push(p);
  }
};
for (const dir of process.argv.slice(2)) walk(dir);

const missing = new Map();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z][\w]*(?:\.[\w]+)+)'/g)) {
    if (!has(m[1])) missing.set(m[1], [...(missing.get(m[1]) ?? []), f.replace(/\\/g, '/').split('/src/').pop()]);
  }
}
for (const [k, where] of [...missing.entries()].sort()) console.log(`${k}\t${[...new Set(where)].join(', ')}`);
console.error(`${missing.size} missing key(s)`);
