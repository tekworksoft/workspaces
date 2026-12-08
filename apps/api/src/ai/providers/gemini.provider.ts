import { Injectable } from '@nestjs/common';
import { readSse } from './sse.js';
import {
  AiProviderError,
  type AiProviderAdapter,
  type AiProviderName,
  type AiRequest,
  type AiStreamEvent,
  type ProviderConfig,
} from './types.js';

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  modelVersion?: string;
}

@Injectable()
export class GeminiProvider implements AiProviderAdapter {
  supports(provider: AiProviderName): boolean {
    return provider === 'gemini';
  }

  async *stream(config: ProviderConfig, request: AiRequest): AsyncIterable<AiStreamEvent> {
    if (!config.apiKey) throw new AiProviderError('Gemini API key is not configured', false);
    const base = (config.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta').replace(
      /\/$/,
      '',
    );
    let res: Response;
    try {
      res = await fetch(
        `${base}/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': config.apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: request.system }] },
            contents: request.messages.map((m) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }],
            })),
            generationConfig: { maxOutputTokens: config.maxOutputTokens },
          }),
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(config.timeoutMs)]),
        },
      );
    } catch (err) {
      if (request.signal.aborted) throw err;
      throw new AiProviderError('Gemini connection failed', true);
    }
    if (!res.ok || !res.body) {
      throw new AiProviderError(
        `Gemini request failed (${res.status})`,
        res.status === 429 || res.status >= 500,
      );
    }
    let usage = { inputTokens: 0, outputTokens: 0 };
    let stopReason: string | null = null;
    let model = config.model;
    for await (const data of readSse(res.body)) {
      let chunk: GeminiChunk;
      try {
        chunk = JSON.parse(data) as GeminiChunk;
      } catch {
        continue;
      }
      model = chunk.modelVersion ?? model;
      const candidate = chunk.candidates?.[0];
      for (const part of candidate?.content?.parts ?? [])
        if (part.text) yield { type: 'text', text: part.text };
      if (candidate?.finishReason) stopReason = candidate.finishReason;
      if (chunk.usageMetadata) {
        usage = {
          inputTokens: chunk.usageMetadata.promptTokenCount ?? 0,
          outputTokens: chunk.usageMetadata.candidatesTokenCount ?? 0,
        };
      }
    }
    yield { type: 'done', usage, model, stopReason };
  }
}
