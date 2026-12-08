import Anthropic from '@anthropic-ai/sdk';
import { Injectable } from '@nestjs/common';
import {
  AiProviderError,
  redactSecrets,
  type AiProviderAdapter,
  type AiProviderName,
  type AiRequest,
  type AiStreamEvent,
  type ProviderConfig,
} from './types.js';

/** Models that accept the server-side refusal fallback parameter. */
const SUPPORTS_SERVER_FALLBACK = /^claude-(opus-5|opus-5-5|fable-5-[12]|sonnet-5-5)$/;

@Injectable()
export class AnthropicProvider implements AiProviderAdapter {
  supports(provider: AiProviderName): boolean {
    return provider === 'anthropic';
  }

  async *stream(config: ProviderConfig, request: AiRequest): AsyncIterable<AiStreamEvent> {
    if (!config.apiKey) throw new AiProviderError('Anthropic API key is not configured', false);
    const client = new Anthropic({
      apiKey: config.apiKey,
      ...(config.baseUrl ? { baseURL: config.baseUrl } : {}),
      timeout: config.timeoutMs,
      maxRetries: 1,
    });
    const fallback = SUPPORTS_SERVER_FALLBACK.test(config.model);
    try {
      const stream = client.beta.messages.stream(
        {
          model: config.model,
          max_tokens: config.maxOutputTokens,
          system: [{ type: 'text', text: request.system, cache_control: { type: 'ephemeral' } }],
          messages: request.messages,
          ...(fallback
            ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
            : {}),
        },
        { signal: request.signal },
      );
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield { type: 'text', text: event.delta.text };
        }
      }
      const final = await stream.finalMessage();
      if (final.stop_reason === 'refusal') {
        yield { type: 'text', text: '\n\nI can’t help with that request.' };
      }
      yield {
        type: 'done',
        model: final.model,
        stopReason: final.stop_reason,
        usage: {
          inputTokens:
            final.usage.input_tokens +
            (final.usage.cache_read_input_tokens ?? 0) +
            (final.usage.cache_creation_input_tokens ?? 0),
          outputTokens: final.usage.output_tokens,
        },
      };
    } catch (err) {
      if (err instanceof Anthropic.APIUserAbortError) throw err;
      if (err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError) {
        throw new AiProviderError(
          `anthropic ${err.status}: ${redactSecrets(err.message).slice(0, 300)}`,
          true,
        );
      }
      if (err instanceof Anthropic.APIConnectionError) {
        throw new AiProviderError('Anthropic connection failed', true);
      }
      if (err instanceof Anthropic.APIError) {
        throw new AiProviderError(
          `anthropic ${err.status}: ${redactSecrets(err.message).slice(0, 300)}`,
          false,
        );
      }
      throw err;
    }
  }
}
