# Security model

## Authentication

- Supabase Auth issues sessions (email/password, OAuth, password reset; PKCE flow).
- The API verifies the access token itself (`jose`): issuer
  `${SUPABASE_URL}/auth/v1`, audience `authenticated`, signature by the project
  JWKS or, for legacy projects, the HS256 secret. Every route requires a valid
  token unless marked `@Public()` (health checks only).
- After sign-in, redirects only follow same-origin paths (`safeNext`).

## Authorization

- Deny by default: permissions are explicit strings per role
  (`packages/shared/src/permissions.ts`), stored on `roles.permissions`.
- Checks happen in Postgres (`app.has_permission`, RLS policies, definer
  functions). UI checks are hints only.
- Owners cannot be invited, demoted or removed through the API; roles cannot be
  escalated above the caller's own.
- Guests do not see projects or tasks unless explicitly added.

## Data protection

- Row Level Security on every table; the API runs user queries as
  `authenticated` so RLS applies to it too.
- Composite tenant foreign keys prevent cross-workspace references.
- Updates are restricted by column grants; privileged tables are read-only to users.
- Mass assignment is blocked by strict Zod schemas (`.strict()`).
- Optimistic concurrency (`version`) prevents silent overwrites.

## Content safety

- Rich text is stored as TipTap JSON and sanitized with an allowlist
  (`sanitizeRichText`): unknown nodes, marks and attributes are dropped; URLs
  must be `http(s)`, `mailto`, relative or anchors; colours and sizes are
  pattern-checked; depth, node count and length are capped.
- The client sanitizes again before rendering; React escapes all other text.
- CSV exports neutralize spreadsheet formulas (`=`, `+`, `-`, `@`, tab, CR).
- Email templates escape interpolated values.

## AI

- Keys never reach the browser; they are read from server environment variables.
- Context only includes data the requesting user can read (built under RLS).
- Task content is fenced as untrusted data; the system prompt instructs the
  model to ignore instructions inside it.
- Suggestions are applied only after user confirmation and only if they match
  a suggestion the server stored; changes are logged with source `ai`.
- Quotas are reserved before calling a provider, so concurrent requests cannot
  exceed the plan.

## Payments (planned)

Subscriptions must only be activated from a verified provider webhook or a
manual verification by a platform admin, never from a client-side callback.
Webhooks are de-duplicated by `processed_webhooks`.

## Audit

`security_audit_logs` is append-only and hash-chained;
`app_private.verify_audit_chain()` detects tampering.

## HTTP hardening

Helmet, strict CORS allowlist (https-only in production), 2 MB JSON body limit,
global rate limit (120 requests/min) and a stricter limit on AI streaming
(10/min). The static web server sends `nosniff`, `X-Frame-Options: DENY`, a
strict referrer policy and a restrictive permissions policy.
