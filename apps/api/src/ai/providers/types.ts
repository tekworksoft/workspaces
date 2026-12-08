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

/** Anything that looks like a credential is masked before an error is logged or stored. */
export function redactSecrets(text: string): string {
  return text.replace(
    /\b(sk|xkeysib|xsmtpsib|AIza|gsk|sk-ant|sk-or)[-_A-Za-z0-9]{8,}/g,
    '[redacted]',
  );
}

/**
 * Builds a readable error from a provider's HTTP error response, e.g.
 * "openai 401: Incorrect API key provided". Providers put the reason in
 * error.message (OpenAI, Groq, OpenRouter, Gemini) or error (some proxies).
 */
/** The reason a provider gave in its JSON error body, or the raw body text. */
function errorDetail(text: string): string {
  try {
    const body = JSON.parse(text) as { error?: { message?: unknown } | string; message?: unknown };
    const err = body.error;
    if (typeof err === 'string') return err;
    if (typeof err?.message === 'string') return err.message;
    if (typeof body.message === 'string') return body.message;
    return text;
  } catch {
    return text;
  }
}

export async function providerHttpError(provider: string, res: Response): Promise<AiProviderError> {
  const detail = errorDetail(await res.text().catch(() => ''));
  const clean = redactSecrets(detail.replace(/\s+/g, ' ').trim()).slice(0, 300);
  return new AiProviderError(
    `${provider} ${res.status}${clean ? `: ${clean}` : ''}`,
    res.status === 429 || res.status >= 500,
  );
}
