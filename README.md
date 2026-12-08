# TaskForge

A multi-tenant workspace, project and task platform with a permission-aware AI
assistant on every task. Built as a pnpm monorepo:

| Path              | What it is                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `apps/web`        | Workspace app (React 19, Vite, Tailwind 4, TanStack Query, React Router, TipTap, dnd-kit)  |
| `apps/api`        | REST + SSE API (NestJS 12, ESM), AI provider router, email outbox worker                   |
| `packages/shared` | Types, Zod schemas, plans, permissions, rich-text sanitizer, CSV safety — used by both     |
| `supabase`        | Postgres migrations (schema, RLS, triggers, definer functions), seed data, DB test harness |
| `docs`            | Architecture, security model, decisions, deployment and the project status checklist       |

Start with [`docs/STATUS.md`](docs/STATUS.md) to see what is finished, what is
pending and what could not be verified in this environment.

## Requirements

- Node.js 22 and pnpm 10 (`corepack enable`)
- A Supabase project (or the Supabase CLI for local development)
- PostgreSQL server binaries (`initdb`, `pg_ctl`) to run the database test suite

## Getting started

```bash
pnpm install
pnpm --filter @taskforge/shared build
```

1. Apply `supabase/migrations/*.sql` and `supabase/seed.sql` to your Supabase
   project (for example `supabase db push`, or `psql -f` in order).
2. Copy `apps/api/.env.example` to `apps/api/.env` and `apps/web/.env.example`
   to `apps/web/.env`, then fill in the values. Provider API keys only ever go
   in the API's environment.
3. Build and run the API, then the web app:

```bash
pnpm --filter @taskforge/api build && pnpm --filter @taskforge/api dev
pnpm --filter @taskforge/web dev
```

The API serves OpenAPI docs at `http://localhost:4000/docs` outside production.

## Super Admin

The Super Admin area (`/admin`) shows every workspace and user, changes plans,
suspends workspaces, edits plan prices and limits, and configures AI providers.
Grant the first admin once in the Supabase SQL editor, using the email you
signed up with:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where email = 'you@example.com';
```

Sign out and in again; a **Super Admin** button appears on the workspace list
and in your user menu. Further admins can be granted from **Users** in the
admin area.

## AI assistant

Every workspace gets its plan's monthly AI allowance (Free: 25 requests)
automatically once the platform has a provider key. Put the key in
`apps/api/.env` (for example `ANTHROPIC_API_KEY=...` for Claude or
`OPENAI_API_KEY=...` for ChatGPT), restart the API, and check **Super Admin →
AI providers**: the provider should show **Key: Found**. Keys never leave the
server, and provider usage is billed to your provider account.

## Scripts

| Command          | Runs                                                                      |
| ---------------- | ------------------------------------------------------------------------- |
| `pnpm build`     | Builds every package in dependency order                                  |
| `pnpm typecheck` | `tsc` for every package (strict)                                          |
| `pnpm lint`      | ESLint with `strictTypeChecked` rules, zero warnings allowed              |
| `pnpm format`    | Prettier                                                                  |
| `pnpm test`      | Unit tests (shared, API, web)                                             |
| `pnpm test:db`   | Starts a throwaway Postgres, applies migrations, runs DB + HTTP e2e tests |

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Security model](docs/SECURITY.md)
- [Technical decisions](docs/DECISIONS.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Status checklist](docs/STATUS.md)
