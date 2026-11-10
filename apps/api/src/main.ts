import 'reflect-metadata';
import { config as loadEnv } from './config/env';
loadEnv();
import { Logger } from '@nestjs/common';
import { createApp } from './bootstrap';
import { loadConfig } from './config/config';

async function main() {
  const cfg = loadConfig();
  const app = await createApp();
  await app.listen(cfg.port, '0.0.0.0');
  const log = new Logger('Bootstrap');
  log.log(`S7ETNA API listening on :${cfg.port} (env=${cfg.env}, demo=${cfg.demoMode})`);
  if (!cfg.isProduction) log.log(`OpenAPI docs: http://localhost:${cfg.port}/api/docs`);
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
