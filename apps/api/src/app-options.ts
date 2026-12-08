import type { NestApplicationOptions } from '@nestjs/common';
import { NestApplicationContextOptions } from '@nestjs/common/interfaces/nest-application-context-options.interface.js';

/**
 * Nest options for the HTTP app. The JSON body parser is registered separately in
 * main.ts with an explicit size limit, so Nest's default parser is turned off.
 */
export function appOptions(settings: { silent: boolean }): NestApplicationOptions {
  const options: NestApplicationOptions = new NestApplicationContextOptions();
  options.bodyParser = false;
  options.bufferLogs = !settings.silent;
  if (settings.silent) options.logger = false;
  return options;
}
