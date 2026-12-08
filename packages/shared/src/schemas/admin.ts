import { z } from 'zod';
import { isoDateTime } from './common.js';

const reason = z.string().trim().min(3, 'Give a reason (it is kept in the audit log)').max(500);

export const adminListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
});
export type AdminListQuery = z.infer<typeof adminListQuerySchema>;

export const adminSetPlanSchema = z.object({
  planCode: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/),
  periodEnd: isoDateTime.optional(),
  reason,
});

export const adminSetStatusSchema = z.object({ status: z.enum(['active', 'suspended']), reason });

const limitValue = z.union([z.number().int().min(0).max(1_000_000_000_000), z.null()]);

export const adminOverridesSchema = z.object({
  overrides: z.record(
    z.string().regex(/^[a-zA-Z]{2,40}$/),
    z.union([limitValue, z.boolean(), z.string().max(40)]),
  ),
  reason,
});

export const adminUpdatePlanSchema = z.object({
  name: z.string().trim().min(1).max(60),
  monthlyPriceUsdCents: z.number().int().min(0).max(100_000_000).nullable(),
  entitlements: z.record(
    z.string().regex(/^[a-zA-Z]{2,40}$/),
    z.union([limitValue, z.boolean(), z.string().max(40)]),
  ),
  isPublic: z.boolean(),
  isActive: z.boolean(),
});

export const AI_PROVIDERS = [
  'anthropic',
  'openai',
  'gemini',
  'groq',
  'openrouter',
  'ollama',
] as const;

export const adminAiProviderSchema = z.object({
  provider: z.enum(AI_PROVIDERS),
  model: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(120),
  isEnabled: z.boolean().default(true),
  priority: z.number().int().min(0).max(10_000).default(100),
  baseUrl: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullable()
    .optional(),
  /** Name of the server environment variable holding the key, never the key itself. */
  apiKeyRef: z
    .string()
    .regex(
      /^[A-Z][A-Z0-9_]{0,62}_API_KEY$/,
      'Use the name of a server environment variable, e.g. OPENAI_API_KEY',
    )
    .nullable()
    .optional(),
  maxInputTokens: z.number().int().min(1000).max(2_000_000).default(16_000),
  maxOutputTokens: z.number().int().min(100).max(200_000).default(2_000),
  timeoutMs: z.number().int().min(1000).max(300_000).default(60_000),
  inputCostMicrosPerMtok: z.number().int().min(0).max(1_000_000_000).default(0),
  outputCostMicrosPerMtok: z.number().int().min(0).max(1_000_000_000).default(0),
});
export type AdminAiProviderInput = z.infer<typeof adminAiProviderSchema>;
