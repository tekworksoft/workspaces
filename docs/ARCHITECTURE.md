# Architecture

## Overview

```
Browser (apps/web) ──Supabase Auth (session, OAuth, password reset)──▶ Supabase Auth
       │
       │  Bearer JWT                    service-side only
       ▼                                ┌───────────────────────────┐
  apps/api (NestJS) ──── pg pool ─────▶ │ Postgres (Supabase)       │
       │   asUser: role authenticated   │  RLS on every table       │
       │   asService: role service_role │  triggers + definer fns   │
       │                                └───────────────────────────┘
       ├──▶ AI providers (Anthropic SDK, OpenAI-compatible, Gemini) with fallback
       └──▶ Brevo (email outbox worker)
```

The browser talks to Supabase only for authentication (and to read the public
plan catalogue). All product data flows through the API.

## Request path and tenancy

Every user request runs in a single transaction that sets
`request.jwt.claims` and `set local role authenticated` (`DatabaseService.asUser`).
Row Level Security therefore applies to the API exactly as it would to a direct
Supabase client, so a bug in a controller cannot leak another tenant's rows.

- **Composite foreign keys** `(workspace_id, id)` make cross-tenant references
  impossible at the schema level (a task cannot point at another workspace's
  project, status, sprint or member).
- **Privileged writes** (usage metering, audit log, outbox, AI message bodies)
  use `asService` (`service_role`) and are never reachable with user input alone.
- **`app` schema**: `SECURITY DEFINER` functions callable by signed-in users
  (`create_workspace`, `invite_member`, `resolve_task`, …). Each performs its
  own permission check.
- **`app_private` schema**: internal helpers for triggers and the service role;
  `usage` is revoked from `public`.

## Business rules enforced in the database

| Rule                                   | Where                                                                |
| -------------------------------------- | -------------------------------------------------------------------- |
| Seat limit (members + pending invites) | `enforce_seat_limit` triggers, serialized by `pg_advisory_xact_lock` |
| Project / active-task limits           | `before_project_insert`, `before_task_insert`/`update` triggers      |
| AI and other monthly quotas            | `reserve_usage` → `settle_usage` (commit or release), idempotent     |
| Status transitions, completion rules   | `before_task_update` (`TFW0x` errors)                                |
| Resolution ≠ completion                | `resolve_task`, `review_resolution` (no self-review), `reopen_task`  |
| Activity history                       | Triggers only; `app.activity_source` records user/ai/import/…        |
| Description versions                   | Trigger; edits by one author within 10 minutes are coalesced         |
| Tamper-evident audit log               | SHA-256 hash chain, append-only trigger, `verify_audit_chain()`      |

Limit errors use SQLSTATE `TFQ01` with a JSON detail (`limit`, `used`); the API
maps them to `403 { error: 'PlanLimit', code, limit, used }`, which the web app
turns into an in-place upgrade dialog. Lapsed subscriptions fall back to Free
entitlements; nothing is deleted on downgrade.

## AI assistant

1. As the user (RLS): load the conversation, check `ai.use`, build task context
   from what the user can see (`context-builder.ts`). Task data is wrapped in
   `<task_data>` and marked untrusted; tag look-alikes are neutralized.
2. As the service: reserve one request from the workspace quota and create the
   user message plus an assistant placeholder.
3. Stream from the highest-priority enabled provider; fall back to the next one
   only if the first produced no output.
4. Settle the reservation (billable only if output was produced), store tokens,
   cost and latency, then send the final event with the updated usage summary.

Structured suggestions (subtasks, checklist, comment, description, priority,
resolution draft) are returned in a fenced JSON block, validated with Zod and
stored on the message. Applying one requires the user's explicit confirmation
in the UI and a deep-equal match with the stored suggestion on the server, and
the resulting activity is recorded with source `ai`. The AI never changes
status, permissions or deletes data, and generated code is never executed.

Provider keys are read from server environment variables named by
`ai_provider_configs.api_key_ref` (`*_API_KEY` pattern only).

## Web app

- Server state: TanStack Query (`lib/query.ts`). A global mutation error handler
  opens the upgrade dialog for plan limits and shows toasts for other errors.
- Routing: React Router data router; heavy pages (board, task detail with the
  editor) are lazy-loaded; vendor code is split into cacheable chunks.
- Rich text: TipTap with a schema that mirrors the server allowlist. Content is
  sanitized on the server before storage and again on the client before render.
- Board: dnd-kit with pointer and keyboard sensors; moves are optimistic and use
  fractional `position` plus the task `version` for conflict detection.
- Description autosave: debounced, version-checked; a conflict offers to load
  the latest text, and every save is restorable from history.

## Email

Emails are written to `email_outbox` in the same transaction as the event that
causes them. A worker (`EMAIL_WORKER_ENABLED=true`) claims batches with
`FOR UPDATE SKIP LOCKED`, sends through Brevo, and retries with backoff.
