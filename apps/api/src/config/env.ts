import { z } from 'zod';

const bool = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'uat', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url(),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(200).default(10),
    SUPABASE_URL: z.url(),
    /** Legacy HS256 JWT secret. Leave empty to verify with the project's JWKS. */
    SUPABASE_JWT_SECRET: z.string().optional(),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform((v) =>
        v
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    APP_URL: z.url().default('http://localhost:5173'),
    BREVO_API_KEY: z.string().optional(),
    EMAIL_FROM_ADDRESS: z.email().default('no-reply@example.com'),
    EMAIL_FROM_NAME: z.string().default('TaskForge'),
    EMAIL_WORKER_ENABLED: bool,
    ANTHROPIC_API_KEY: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    GROQ_API_KEY: z.string().optional(),
    OPENROUTER_API_KEY: z.string().optional(),
    TRUST_PROXY: bool,
    /** Paddle Billing (card payments). All four are needed to offer card checkout. */
    PADDLE_API_KEY: z.string().optional(),
    PADDLE_WEBHOOK_SECRET: z.string().optional(),
    PADDLE_PRODUCT_ID: z.string().optional(),
    PADDLE_ENVIRONMENT: z.enum(['sandbox', 'production']).default('sandbox'),
    /** Shared secret for scheduled jobs (Vercel Cron sends it as a Bearer token). */
    CRON_SECRET: z.string().min(16).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (!env.BREVO_API_KEY) {
        ctx.addIssue({
          code: 'custom',
          path: ['BREVO_API_KEY'],
          message: 'required in production',
        });
      }
      if (env.CORS_ORIGINS.some((o) => !o.startsWith('https://'))) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGINS'],
          message: 'must be https in production',
        });
      }
    }
  });

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

export const ENV = Symbol('ENV');
