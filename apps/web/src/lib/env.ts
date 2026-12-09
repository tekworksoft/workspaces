import { z } from 'zod';

const schema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
  VITE_API_URL: z.url(),
  /** Paddle client-side token (safe to publish); card checkout is off without it. */
  VITE_PADDLE_CLIENT_TOKEN: z.string().min(10).optional(),
});

const parsed = schema.safeParse(import.meta.env);

/** Missing configuration is shown as a setup screen instead of a blank page. */
export const envError = parsed.success
  ? null
  : parsed.error.issues.map((i) => i.path.join('.')).join(', ');

export const env = parsed.success
  ? parsed.data
  : {
      VITE_SUPABASE_URL: 'http://invalid.local',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'invalid-key',
      VITE_API_URL: 'http://invalid.local',
      VITE_PADDLE_CLIENT_TOKEN: undefined,
    };
