import { loadEnv } from './config/env.js';
import { createApp } from './server.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await createApp(env);
  app.enableShutdownHooks();
  await app.listen(env.PORT);
}

void bootstrap();
