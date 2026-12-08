export const AI_PROVIDERS = [
  'openai',
  'anthropic',
  'gemini',
  'groq',
  'openrouter',
  'ollama',
] as const;
export type AiProviderName = (typeof AI_PROVIDERS)[number];

export interface ProviderConfig {
  id: string;
  provider: AiProviderName;
  model: string;
  baseUrl: string | null;
  apiKey: string | null;
  maxInputTokens: number;
  maxOutputTokens: number;
  timeoutMs: number;
  inputCostMicrosPerMtok: number;
  outputCostMicrosPerMtok: number;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiRequest {
  system: string;
  messages: AiChatMessage[];
  signal: AbortSignal;
}

export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
}

export type AiStreamEvent =
  | { type: 'text'; text: string }
  | { type: 'done'; usage: AiUsage; model: string; stopReason: string | null };

export interface AiProviderAdapter {
  supports(provider: AiProviderName): boolean;
  stream(config: ProviderConfig, request: AiRequest): AsyncIterable<AiStreamEvent>;
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

export function costMicros(config: ProviderConfig, usage: AiUsage): number {
  return Math.round(
    (usage.inputTokens * config.inputCostMicrosPerMtok +
      usage.outputTokens * config.outputCostMicrosPerMtok) /
      1_000_000,
  );
}
