/**
 * Development/demonstration-only reset: drops the public schema, re-applies migrations and
 * reloads the synthetic seed. The audit trail is append-only by design, so a reset recreates
 * the schema instead of deleting rows.
 *
 * Guards — refuses to run unless ALL hold:
 *  - NODE_ENV is not "production" and DEMO_MODE=true
 *  - the database host is local (localhost, 127.0.0.1, ::1 or the compose service "postgres")
 *  - the database name is s7etna, s7etna_demo or ends in _test
 *
 * Usage: pnpm db:reset   (add --yes to skip the interactive confirmation)
 */
import { config as loadEnv } from '../src/config/env';
loadEnv();
import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import { rmSync } from 'fs';
import { resolve } from 'path';
import { createInterface } from 'readline/promises';

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? '');
  const db = url.pathname.slice(1);
  const problems = [
    process.env.NODE_ENV === 'production' && 'NODE_ENV=production',
    process.env.DEMO_MODE !== 'true' && 'DEMO_MODE is not true',
    !['localhost', '127.0.0.1', '[::1]', 'postgres'].includes(url.hostname) && `non-local host ${url.hostname}`,
    !/^(s7etna|s7etna_demo|.+_test)$/.test(db) && `database name "${db}" is not a demo database`,
  ].filter(Boolean);
  if (problems.length) {
    console.error(`Refusing to reset: ${problems.join('; ')}`);
    process.exit(1);
  }
  if (!process.argv.includes('--yes')) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`This permanently erases ALL data in "${db}" on ${url.hostname} and reloads synthetic demo data. Type the database name to confirm: `);
    rl.close();
    if (answer.trim() !== db) {
      console.log('Cancelled.');
      return;
    }
  }
  const prisma = new PrismaClient();
  await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE');
  await prisma.$executeRawUnsafe('CREATE SCHEMA public');
  await prisma.$disconnect();
  rmSync(resolve(process.env.DOCUMENT_STORAGE_DIR ?? './storage/documents'), { recursive: true, force: true });
  execSync('npx prisma migrate deploy', { stdio: 'inherit' });
  execSync('npx ts-node --transpile-only prisma/seed.ts', { stdio: 'inherit' });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
