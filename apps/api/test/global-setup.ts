import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import { config } from '../src/config/env';

/**
 * Recreates the throwaway test database, migrates it and loads the synthetic seed.
 * The audit trail is append-only by design, so a fresh database per run is the only way to
 * start from a clean, verifiable chain. Refuses to touch any database not named *_test.
 */
export default async function globalSetup() {
  config();
  const url = new URL(process.env.TEST_DATABASE_URL!);
  const dbName = url.pathname.slice(1);
  if (!/_test$/.test(dbName)) throw new Error(`Refusing to recreate non-test database "${dbName}"`);
  const admin = new URL(url.toString());
  admin.pathname = '/postgres';
  const prisma = new PrismaClient({ datasources: { db: { url: admin.toString() } } });
  await prisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  await prisma.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
  await prisma.$disconnect();
  const env = { ...process.env, DATABASE_URL: url.toString(), NODE_ENV: 'test' };
  execSync('npx prisma migrate deploy', { env, stdio: 'ignore' });
  execSync('npx ts-node --transpile-only prisma/seed.ts', { env, stdio: 'ignore' });
}
