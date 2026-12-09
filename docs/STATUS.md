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
| Shared unit tests                                          | ✅ 38 passed                        |
| API unit tests                                             | ✅ 14 passed                        |
| Web unit tests                                             | ✅ 8 passed                         |
| Database + HTTP end-to-end tests (`pnpm test:db`)          | ✅ 49 passed                        |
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

Later browser runs covered: Scrum and bug-tracking projects from templates,
creating, planning, starting and completing sprints, the sprint board, board
settings (swimlanes, hidden columns, WIP limits), the Super Admin area (overview,
workspace detail, manual plan change with audit entry, AI providers, plans,
audit log), the AI panel explaining why AI is off, file uploads (with the
storage service stubbed), blocked file types, CSV import with error reporting,
CSV export download, and the dashboard in light and dark mode.

## Foundation

- ✅ pnpm monorepo, strict TypeScript, ESLint `strictTypeChecked`, Prettier
- ✅ Shared package: plans, permissions, schemas, sanitizer, markdown, CSV safety
- ✅ CI workflow (`.github/workflows/ci.yml`) — passes on GitHub Actions (build, typecheck, lint, format, unit and database tests)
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
- ✅ Vercel deployment: API as one Node function with a cron route (email outbox, stale usage reservations), web app with SPA routing, caching and a Content Security Policy — 🔒 not yet deployed to a real Vercel or Supabase project from here
- ✅ Sprints: create, edit, start (one active per project), complete with carry-over, delete planned
- ✅ Per-project board settings (methodology, columns, WIP limits, swimlanes, card fields)
- ✅ Attachments: private storage bucket with policies, real-size check, storage limit, audit of uploads/removals
- ✅ CSV export (formula-safe) and import (validated, all-or-nothing), both metered by plan
- ✅ Dashboard statistics (RLS-scoped)
- ✅ Super Admin API: overview, workspaces, plan changes, suspension, limit overrides, users, plans, AI providers, audit log — every action checked in the database and audited
- ✅ Billing: prices from base price × markup, USD and PKR, yearly discount, tax line on manual payments, all computed in the database
- ✅ Manual payments (bank transfer, JazzCash, Easypaisa) with reference and receipt upload, approved or rejected by a Super Admin, with emails to the owner
- ✅ Paddle card checkout (server-created transaction) and signed, de-duplicated webhooks for payments and renewals — 🔒 live payments need a Paddle account and keys
- ✅ Numbered invoices with PDF download; paid periods lapse to Free limits after the grace days without deleting data
- 🟡 Platform tables exist for notifications, CMS, feature flags and support, without API endpoints yet

## AI assistant

- ✅ Provider router with priority and fallback; Anthropic (official SDK), OpenAI-compatible (OpenAI, Groq, OpenRouter, Ollama), Gemini
- ✅ Permission-aware context, prompt-injection fencing, streaming over SSE, stop button
- ✅ 13 quick actions, private and shared conversations, delete
- ✅ Suggestions with preview and confirmation; server verifies they match; AI-sourced activity
- ✅ Monthly quota (Free: 15) with remaining count shown and upgrade dialog when used up
- 🔒 Real provider calls need API keys (`ANTHROPIC_API_KEY`, etc.) — tested with a local stand-in server
- ✅ AI status: the panel explains why AI is unavailable (no permission, no provider key on the server, plan without AI, monthly allowance used up)
- ✅ Super Admin screen to add, order, enable and disable providers; shows whether each key is present on the server (keys never leave the server)
- ⬜ AI analysis of attached documents (quick action stays hidden until it works)

## Web app

- ✅ Sign in, sign up, password reset, OAuth buttons for configured providers, auth callback
- 🟡 Supabase Auth flows are implemented but were not run against a live Supabase project here
- ✅ Workspace list, two-step create wizard (details, invite team), accept invitation
- ✅ Sidebar shell, workspace switcher, theme (light/dark/system), mobile navigation, skip link
- ✅ Home: greeting, project tiles, my work, overdue, completed this week
- ✅ Projects list with progress; create dialog with templates (Kanban, Scrum, Bug tracking, Simple), icon and colour
- ✅ Board (drag and drop with mouse, touch and keyboard), list view, search, assignee filter, quick add
- ✅ Tables (task list, members, Super Admin workspaces/users/audit) on TanStack Table: sorting, filtering, column visibility, paging
- ✅ Each project's board is configurable: Kanban or Scrum, visible columns, WIP limits, swimlanes by assignee/priority/type, card fields, compact cards
- ✅ Scrum: backlog & sprints view, sprint picker on the board, sprint field on tasks, sprint progress and goals
- ✅ Files tab on tasks: drag-and-drop upload, download, remove
- ✅ Dashboard with charts and table views; CSV import dialog and export buttons
- ✅ Super Admin area (`/admin`): collapsible sidebar, overview charts, workspaces, users, storage, plans & limits, AI providers, audit log
- ✅ Super Admin tables page, sort and filter on the server, with the table state in the URL
- ✅ Storage management: usage and limit per workspace, largest workspaces, custom per-workspace limits with an audited reason, storage meter on Plan & usage
- ✅ Menus by role: Members, Plan & usage, Import and Board settings appear only for roles that can use them; hidden pages are guarded
- ✅ Task detail: inline title, status, priority, type, assignees, dates, estimate, story points, labels
- ✅ Rich-text editor: headings, marks, links, lists, task lists, quotes, code blocks with highlighting, tables, images by URL, alignment, undo/redo, word count
- ✅ Description autosave with conflict handling and version history with restore
- ✅ Checklist, comments with replies, activity timeline with filters
- ✅ Resolution form (summary, root cause, changes, testing, concerns, links), review, reopen dialog
- ✅ AI side panel: quick actions, chat with typing indicator, usage meter, shared or private conversations
- ✅ Public landing page at `/` for signed-out visitors: idea, features, AI demo, how it works, pricing from the database, FAQ
- ✅ Shared design system: date picker, select, tooltip, skeletons, animated cards; light and dark themes
- ✅ Redesigned workspace list, create-workspace flow with live preview, projects list, board cards and columns, sidebar, dashboard
- ✅ Members page with seat meter, invite dialog, role change, removal, pending invitations
- ✅ Plan & usage page: current plan, usage, monthly/yearly and USD/PKR prices, checkout by card or manual payment, payment history, invoices
- ✅ Public `/pricing` page and landing pricing with live prices
- ✅ Super Admin Payments (review queue with receipts) and Billing & pricing (markup, tax, rupee rate, methods, price preview, cost and margin)
- ✅ Upgrade dialog for every plan limit, shown in place without redirecting
- ✅ Cmd/Ctrl+K command palette (pages, projects, task search)
- 🟡 Editor images are inserted by https URL; uploaded files live in the Files tab
- ⬜ @mentions in the editor (the sanitizer already allows mention nodes)

## Pending

- ⬜ Virus scanning of uploaded files (they are stored with scan status `pending`; no scanner is connected)
- ❔ Storage bucket and policies were tested against a stand-in schema; run against real Supabase Storage after `db push`
- ⬜ Additional views: calendar, timeline/Gantt, workload
- ⬜ Burndown chart; time tracking UI (tables exist)
- ⬜ Notifications (in-app and email) and realtime updates
- ⬜ Custom roles UI, project-level members UI, workspace settings and workflow editor
- ⬜ Automations; saved custom reports
- ⬜ CMS, support tickets and feature-flag screens in the Super Admin area
- 🔒 Card payments need a Paddle account (product id, API key, webhook secret, client token). JazzCash and Easypaisa are accepted as manual transfers verified by a Super Admin; their merchant APIs are not connected.
- ⬜ Accessibility audit with assistive technology (keyboard and labels are in place; no screen-reader pass yet)
- ⬜ Load and security testing at scale
