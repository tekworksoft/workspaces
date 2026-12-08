# Status checklist

Last updated: 2026-12-08. Items are marked:

- ✅ **Done**: implemented and covered by automated tests or a browser run
- 🟡 **Partial**: works, with the gaps listed
- ⬜ **Pending**: not started
- 🔒 **Externally blocked**: needs credentials or access this environment does not have
- ❔ **Unverified**: written, but could not be run here

## Verification run in this environment

| Check                                                      | Result                              |
| ---------------------------------------------------------- | ----------------------------------- |
| `pnpm typecheck` (shared, api, web)                        | ✅ passes                           |
| `pnpm exec eslint . --max-warnings=0` (no disabled rules)  | ✅ passes                           |
| `prettier --check .`                                       | ✅ passes                           |
| Shared unit tests                                          | ✅ 36 passed                        |
| API unit tests                                             | ✅ 14 passed                        |
| Web unit tests                                             | ✅ 7 passed                         |
| Database + HTTP end-to-end tests (`pnpm test:db`)          | ✅ 34 passed                        |
| Production web build                                       | ✅ no warnings, all chunks < 300 kB |
| Browser run (Playwright) against the real API and database | ✅ see below                        |

The browser run used a local Postgres with the migrations, the real API, the
Vite app and a local OpenAI-compatible test server standing in for the AI
provider. Supabase Auth was not running, so the session was injected. It
covered: creating a workspace, the seat-limit dialog when inviting 5 people
into 4 free seats, inviting 2, creating a project, quick-adding tasks, board and
list views, dragging a card to another column, description autosave with bold
text, version history, AI streaming, previewing and applying an AI checklist
suggestion, the activity log showing the AI-sourced change, the members page,
the Cmd+K palette, dark mode and a phone-sized viewport.

## Foundation

- ✅ pnpm monorepo, strict TypeScript, ESLint `strictTypeChecked`, Prettier
- ✅ Shared package: plans, permissions, schemas, sanitizer, markdown, CSV safety
- ✅ CI workflow (`.github/workflows/ci.yml`) — ❔ not yet run on GitHub (push access missing, see below)
- ❔ Dockerfiles for API and web, `docker-compose.yml` — no Docker daemon here
- ✅ Docs: architecture, security, decisions, deployment

## Database and API

- ✅ Multi-tenant schema, RLS everywhere, composite tenant foreign keys
- ✅ Workspaces: create (with default statuses, priorities, types, roles), list, settings read
- ✅ Members and invitations: invite (all-or-nothing batch), accept (email must match), revoke, change role, remove
- ✅ Free plan seat limit (5 including pending invites), concurrency-safe
- ✅ Project and active-task limits; lapsed subscriptions fall back to Free
- ✅ Projects: create, list, get, archive, restore
- ✅ Tasks: create, list with filters and full-text search, get, update with optimistic concurrency, soft delete
- ✅ Assignees, checklist, comments with replies
- ✅ Workflow: transitions, done requires `tasks.complete`, resolution ≠ completion, review (no self-review), reopen with reason
- ✅ Activity log written only by triggers; filters by action and person; retention by plan
- ✅ Description version history with coalescing and restore
- ✅ Tamper-evident audit log (hash chain) with verification
- ✅ Usage metering: reserve, settle, release stale
- ✅ Email outbox, Brevo sender, invitation and welcome templates — 🔒 real sending needs a Brevo API key
- ✅ OpenAPI docs at `/docs`
- 🟡 Platform tables exist (payments, invoices, webhooks, notifications, CMS, feature flags, support, admin access grants) without API endpoints yet

## AI assistant

- ✅ Provider router with priority and fallback; Anthropic (official SDK), OpenAI-compatible (OpenAI, Groq, OpenRouter, Ollama), Gemini
- ✅ Permission-aware context, prompt-injection fencing, streaming over SSE, stop button
- ✅ 13 quick actions, private and shared conversations, delete
- ✅ Suggestions with preview and confirmation; server verifies they match; AI-sourced activity
- ✅ Monthly quota (Free: 25) with remaining count shown and upgrade dialog when used up
- 🔒 Real provider calls need API keys (`ANTHROPIC_API_KEY`, etc.) — tested with a local stand-in server
- ⬜ Attachment and document analysis (quick action hidden until attachments exist)
- ⬜ Admin UI for provider configuration (configured in the `ai_provider_configs` table for now)

## Web app

- ✅ Sign in, sign up, password reset, OAuth buttons for configured providers, auth callback
- 🟡 Supabase Auth flows are implemented but were not run against a live Supabase project here
- ✅ Workspace list, two-step create wizard (details, invite team), accept invitation
- ✅ Sidebar shell, workspace switcher, theme (light/dark/system), mobile navigation, skip link
- ✅ Home: my work, overdue, completed this week
- ✅ Projects list with progress, create project dialog
- ✅ Board (drag and drop with mouse, touch and keyboard), windowed list view, search, assignee filter, quick add
- ✅ Task detail: inline title, status, priority, type, assignees, dates, estimate, story points, labels
- ✅ Rich-text editor: headings, marks, links, lists, task lists, quotes, code blocks with highlighting, tables, images by URL, alignment, undo/redo, word count
- ✅ Description autosave with conflict handling and version history with restore
- ✅ Checklist, comments with replies, activity timeline with filters
- ✅ Resolution form (summary, root cause, changes, testing, concerns, links), review, reopen dialog
- ✅ AI side panel
- ✅ Members page with seat meter, invite dialog, role change, removal, pending invitations
- ✅ Plan & usage page with plan comparison read from the database
- ✅ Upgrade dialog for every plan limit, shown in place without redirecting
- ✅ Cmd/Ctrl+K command palette (pages, projects, task search)
- 🟡 Images are inserted by https URL only; uploads wait for attachments
- ⬜ @mentions in the editor (the sanitizer already allows mention nodes)

## Pending

- ⬜ Attachments and storage quota (Supabase Storage, signed URLs, scanning)
- ⬜ Additional views: calendar, timeline/Gantt, table with column customization, workload
- ⬜ Sprints UI and burndown; time tracking UI (tables exist)
- ⬜ Notifications (in-app and email) and realtime updates
- ⬜ Import (CSV/Excel) and export UI — CSV formula protection is in place
- ⬜ Custom roles UI, project-level members UI, workspace settings and workflow editor
- ⬜ Automations, reports and dashboards
- ⬜ Super Admin portal, CMS, support tickets, feature flags UI
- ⬜ Landing site
- 🔒 Payments: Stripe, JazzCash, Easypaisa and others need merchant accounts and keys; manual verification flow is planned. Plan changes currently need a platform admin.
- ⬜ Accessibility audit with assistive technology (keyboard and labels are in place; no screen-reader pass yet)
- ⬜ Load and security testing at scale

## Externally blocked: GitHub push

Commits are made on the local branch `claude/dreamy-keller-ule65a`, but pushing
was refused: Claude does not have GitHub access to `tekworksoft/workspaces`. To
fix it, connect GitHub at <https://claude.ai/connect-github> and install the
Claude GitHub App on the repository (or ask an organization owner to).
