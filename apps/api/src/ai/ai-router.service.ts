import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../db/database.service.js';
import { AnthropicProvider } from './providers/anthropic.provider.js';
import { GeminiProvider } from './providers/gemini.provider.js';
import { OpenAiCompatibleProvider } from './providers/openai-compatible.provider.js';
import {
  AiProviderError,
  type AiProviderAdapter,
  type AiProviderName,
  type AiRequest,
  type AiStreamEvent,
  type ProviderConfig,
} from './providers/types.js';

/** Provider keys may only be read from environment variables named like this. */
const KEY_REF = /^[A-Z][A-Z0-9_]{0,62}_API_KEY$/;

interface ConfigRow {
  id: string;
  provider: AiProviderName;
  model: string;
  base_url: string | null;
  api_key_ref: string | null;
  max_input_tokens: number;
  max_output_tokens: number;
  timeout_ms: number;
  input_cost_micros_per_mtok: string;
  output_cost_micros_per_mtok: string;
}

export interface RoutedEvent {
  event: AiStreamEvent;
  config: ProviderConfig;
}

/**
 * Chooses the enabled provider configurations in priority order (managed by the
 * Super Admin) and falls back to the next one when a provider fails before it
 * has produced any output. A failure mid-stream is surfaced, never silently
 * retried, so users are not billed twice or shown spliced answers.
 */
@Injectable()
export class AiRouterService {
  private readonly log = new Logger(AiRouterService.name);
  private readonly adapters: AiProviderAdapter[];
  private cache: { at: number; configs: ProviderConfig[] } | null = null;

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AnthropicProvider) anthropic: AnthropicProvider,
    @Inject(OpenAiCompatibleProvider) openAi: OpenAiCompatibleProvider,
    @Inject(GeminiProvider) gemini: GeminiProvider,
  ) {
    this.adapters = [anthropic, openAi, gemini];
  }

  async configs(): Promise<ProviderConfig[]> {
    if (this.cache && Date.now() - this.cache.at < 30_000) return this.cache.configs;
    const rows = await this.db.asService(async (db) => {
      const res = await db.query<ConfigRow>(
        `select id, provider, model, base_url, api_key_ref, max_input_tokens, max_output_tokens, timeout_ms,
                input_cost_micros_per_mtok, output_cost_micros_per_mtok
           from public.ai_provider_configs where is_enabled order by priority, provider`,
      );
      return res.rows;
    });
    const configs = rows.map((r): ProviderConfig => ({
      id: r.id,
      provider: r.provider,
      model: r.model,
      baseUrl: r.base_url,
      apiKey:
        r.api_key_ref && KEY_REF.test(r.api_key_ref) ? (process.env[r.api_key_ref] ?? null) : null,
      maxInputTokens: r.max_input_tokens,
      maxOutputTokens: r.max_output_tokens,
      timeoutMs: r.timeout_ms,
      inputCostMicrosPerMtok: Number(r.input_cost_micros_per_mtok),
      outputCostMicrosPerMtok: Number(r.output_cost_micros_per_mtok),
    }));
    this.cache = { at: Date.now(), configs };
    return configs;
  }

  /** Stores the outcome on the provider row so the Super Admin can see why it fails. */
  private async recordHealth(configId: string, error: string | null): Promise<void> {
    try {
      await this.db.asService((db) =>
        error
          ? db.query(
              'update public.ai_provider_configs set last_error = $2, last_error_at = now() where id = $1',
              [configId, error.slice(0, 500)],
            )
          : db.query(
              'update public.ai_provider_configs set last_success_at = now() where id = $1',
              [configId],
            ),
      );
    } catch (err) {
      this.log.warn(`Could not record AI provider health: ${(err as Error).message}`);
    }
  }

  /** Drops cached configuration so admin changes apply immediately. */
  invalidate(): void {
    this.cache = null;
  }

  /** Enabled providers that have what they need to run (a key, or a local Ollama). */
  async usable(): Promise<ProviderConfig[]> {
    return (await this.configs()).filter((c) => c.apiKey || c.provider === 'ollama');
  }

  /** The first usable configuration; its limits size the prompt. */
  async primary(): Promise<ProviderConfig> {
    const usable = (await this.configs()).filter((c) => c.apiKey || c.provider === 'ollama');
    if (!usable[0]) throw new ServiceUnavailableException({ code: 'AI_NOT_CONFIGURED' });
    return usable[0];
  }

  async *stream(request: AiRequest): AsyncGenerator<RoutedEvent> {
    const candidates = (await this.configs()).filter((c) => c.apiKey || c.provider === 'ollama');
    if (candidates.length === 0)
      throw new ServiceUnavailableException({ code: 'AI_NOT_CONFIGURED' });
    let lastError: unknown;
    for (const config of candidates) {
      const adapter = this.adapters.find((a) => a.supports(config.provider));
      if (!adapter) continue;
      let produced = false;
      try {
        for await (const event of adapter.stream(config, request)) {
          produced = true;
          yield { event, config };
        }
        void this.recordHealth(config.id, null);
        return;
      } catch (err) {
        if (request.signal.aborted || produced) throw err;
        if (!(err instanceof AiProviderError)) throw err;
        lastError = err;
        this.log.warn(`AI provider ${config.provider}/${config.model} failed: ${err.message}`);
        void this.recordHealth(config.id, err.message);
      }
    }
    throw lastError instanceof AiProviderError
      ? lastError
      : new AiProviderError('All AI providers failed', true);
  }
}
