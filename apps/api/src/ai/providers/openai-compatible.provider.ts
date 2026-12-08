import { Injectable } from '@nestjs/common';
import { readSse } from './sse.js';
import {
  AiProviderError,
  providerHttpError,
  type AiProviderAdapter,
  type AiProviderName,
  type AiRequest,
  type AiStreamEvent,
  type ProviderConfig,
} from './types.js';

const DEFAULT_BASE_URLS: Partial<Record<AiProviderName, string>> = {
  openai: 'https://api.openai.com/v1',
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  ollama: 'http://localhost:11434/v1',
};

interface ChatChunk {
  model?: string;
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

/** OpenAI, Groq, OpenRouter and Ollama all expose the Chat Completions streaming format. */
@Injectable()
export class OpenAiCompatibleProvider implements AiProviderAdapter {
  supports(provider: AiProviderName): boolean {
    return provider in DEFAULT_BASE_URLS;
  }

  async *stream(config: ProviderConfig, request: AiRequest): AsyncIterable<AiStreamEvent> {
    const baseUrl = (config.baseUrl ?? DEFAULT_BASE_URLS[config.provider] ?? '').replace(/\/$/, '');
    if (!config.apiKey && config.provider !== 'ollama') {
      throw new AiProviderError(`${config.provider} API key is not configured`, false);
    }
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: config.model,
          stream: true,
          stream_options: { include_usage: true },
          // OpenAI's current models only accept max_completion_tokens; compatible
          // servers (Groq, OpenRouter, Ollama) still use max_tokens.
          ...(config.provider === 'openai'
            ? { max_completion_tokens: config.maxOutputTokens }
            : { max_tokens: config.maxOutputTokens }),
          messages: [{ role: 'system', content: request.system }, ...request.messages],
        }),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(config.timeoutMs)]),
      });
    } catch (err) {
      if (request.signal.aborted) throw err;
      throw new AiProviderError(`${config.provider} connection failed`, true);
    }
    if (!res.ok || !res.body) throw await providerHttpError(config.provider, res);

    let usage = { inputTokens: 0, outputTokens: 0 };
    let stopReason: string | null = null;
    let model = config.model;
    for await (const data of readSse(res.body)) {
      if (data === '[DONE]') break;
      let chunk: ChatChunk;
      try {
        chunk = JSON.parse(data) as ChatChunk;
      } catch {
        continue;
      }
      model = chunk.model ?? model;
      const choice = chunk.choices?.[0];
      if (choice?.delta?.content) yield { type: 'text', text: choice.delta.content };
      if (choice?.finish_reason) stopReason = choice.finish_reason;
      if (chunk.usage) {
        usage = {
          inputTokens: chunk.usage.prompt_tokens ?? 0,
          outputTokens: chunk.usage.completion_tokens ?? 0,
        };
      }
    }
    yield { type: 'done', usage, model, stopReason };
  }
}
