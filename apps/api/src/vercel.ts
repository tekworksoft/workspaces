import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv } from './config/env.js';
import { createApp } from './server.js';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let handler: Promise<Handler> | undefined;

/**
 * Vercel function entry. The Nest app is built once per function instance and
 * reused across requests; background timers are not used here (the email
 * outbox is drained by the cron endpoint instead).
 */
async function getHandler(): Promise<Handler> {
  const env = loadEnv({ ...process.env, EMAIL_WORKER_ENABLED: 'false' });
  const app = await createApp(env);
  await app.init();
  return app.getHttpAdapter().getInstance() as Handler;
}

export default async function vercelHandler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  handler ??= getHandler().catch((err: unknown) => {
    handler = undefined;
    throw err;
  });
  (await handler)(req, res);
}
