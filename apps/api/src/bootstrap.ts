import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { loadConfig } from './config/config';

/** Shared by main.ts and the e2e tests so tests exercise the exact production pipeline. */
export async function createApp(opts: { logger?: boolean } = {}): Promise<INestApplication> {
  const cfg = loadConfig();
  const app = await NestFactory.create(AppModule, { logger: opts.logger === false ? false : ['log', 'warn', 'error'] });
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  app.use(helmet({ contentSecurityPolicy: cfg.isProduction ? undefined : false }));
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.set('trust proxy', 1);
  expressApp.disable('x-powered-by');
  app.enableCors({
    // Desktop (Electron, file:// or app origin) and native mobile send no Origin header; browsers must be allow-listed.
    origin: (origin: string | undefined, cb: (e: Error | null, ok?: boolean) => void) => cb(null, !origin || cfg.corsOrigins.includes(origin)),
    credentials: false,
    exposedHeaders: ['X-Correlation-Id'],
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: false } }));
  app.enableShutdownHooks();

  if (!cfg.isProduction) {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('S7ETNA API')
        .setDescription('S7ETNA — صحتنا. One Identity. One Connected Healthcare Ecosystem. Synthetic data only in non-production environments.')
        .setVersion('0.1.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, doc);
  }
  return app;
}
