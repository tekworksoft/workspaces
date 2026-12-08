/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_API_URL?: string;
  /** Comma-separated OAuth providers enabled in Supabase Auth, e.g. "google,github". */
  readonly VITE_OAUTH_PROVIDERS?: string;
  /** Address shown on the billing page for plan changes. */
  readonly VITE_SALES_EMAIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
