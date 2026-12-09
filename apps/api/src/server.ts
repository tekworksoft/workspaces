import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { appOptions } from './app-options.js';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.js';

/**
 * Builds the configured HTTP app without listening, so the same setup serves
 * the long-running server (main.ts) and the Vercel function (vercel.ts).
 */
export async function createApp(env: Env): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(env),
    appOptions({ silent: false }),
  );
  app.useBodyParser('json', { limit: '2mb' });
  if (env.TRUST_PROXY) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['authorization', 'content-type'],
    // Lets the browser read download file names and row counts.
    exposedHeaders: ['content-disposition', 'x-row-count'],
    maxAge: 600,
  });
  app.setGlobalPrefix('v1', { exclude: ['health/live', 'health/ready'] });

  if (env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('TaskForge API')
      .setVersion('1')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));
  }
  return app;
}
