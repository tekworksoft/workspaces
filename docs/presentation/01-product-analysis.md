# Deliverable 1: Product analysis

**Sources reviewed:**

- the source code (`apps/web`, `apps/api`, `packages/shared`, `supabase/migrations`);
- `docs/ARCHITECTURE.md`, `SECURITY.md`, `DECISIONS.md`, `DEPLOYMENT.md` and `STATUS.md`;
- the public landing page copy;
- the plan catalogue;
- browser test runs and screenshots taken against the real API and database.

Every feature listed as **Implemented** below exists in the code and was exercised by
automated tests or a browser run. Nothing in this document comes from what similar products
usually offer.

---

## 1. Product overview

**TaskForge** (by Tekworksoft) is a web-based project and task management platform for teams.
It combines three things:

- **boards and sprints** that each team can shape to its own way of working;
- **a disciplined task lifecycle**: resolve with notes, review, then complete, with full
  history;
- **an AI assistant on every task** that reads the task and its documents, then suggests,
  drafts and proposes changes, which apply only after the user reviews them.

It is sold per **workspace** (one team or company) on monthly plans:

| Plan         | List price per workspace per month |
| ------------ | ---------------------------------- |
| Free         | $0                                 |
| Starter      | $5                                 |
| Professional | $12                                |
| Enterprise   | On request                         |

**Positioning statement:**

> For teams that need to deliver reliably, TaskForge is the workspace where every team plans
> its own way, "done" means done, and AI helps on every task without ever acting on its own.

## 2. Features and modules

### 2.1 Implemented

| Module                     | What the user can do                                                                                                                                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sign-in and onboarding** | Sign up, sign in, reset a password, sign in with configured OAuth providers. A two-step wizard creates a workspace (name, way of working, time zone) and invites the team.                                                                                                                                                         |
| **Workspaces**             | One user can belong to several workspaces and switch between them. Each workspace is fully isolated from the others.                                                                                                                                                                                                               |
| **Members and roles**      | Invite by email, or copy the invitation link (it only works for the invited address). Five roles: Owner, Admin, Project manager, Member, Guest. Change roles, remove people, revoke pending invitations. Menus adapt to the role; hidden pages are also protected.                                                                 |
| **Projects**               | Create from templates (Kanban, Scrum, Bug tracking, Simple) with an icon and colour. Progress per project. Archive, restore, and delete permanently, which needs archiving first and typing the project key.                                                                                                                       |
| **Boards**                 | Drag and drop with mouse, touch or keyboard. Per-project settings: Kanban or Scrum, visible columns, work-in-progress (WIP) limits, swimlanes by assignee, priority or type, the fields shown on cards, compact cards. List view with sorting, filtering and column choice. Quick add, search, and filters by assignee and sprint. |
| **Sprints and backlog**    | Plan sprints with goals and dates, drag work from the backlog, start one active sprint per project, complete it and carry unfinished work over. The sprint board shows the active sprint.                                                                                                                                          |
| **Task detail**            | Inline title, status, priority, type, assignees, start and due dates, estimate, story points and labels. Rich-text description (headings, lists, task lists, tables, code blocks, links, images by URL) with autosave and conflict protection. Checklist, threaded comments, files tab.                                            |
| **History**                | Activity timeline of every change, with who made it, when, and where it came from (person, AI, import). The description has a version history with one-click restore. How long activity is kept depends on the plan.                                                                                                               |
| **Done means done**        | Resolution form (summary, root cause, changes, testing, concerns, links), optional review by someone other than the resolver, reopening with a reason. Completing a task needs the right permission.                                                                                                                               |
| **AI assistant**           | Side panel on every task with 13 quick actions, listed in section 2.2. Free chat with streaming replies and a stop button. Private or shared conversations. See section 2.2 for what it can read and change.                                                                                                                       |
| **Files**                  | Drag-and-drop upload to private storage. Download through short-lived links. Types that can run code are refused. Storage limit per plan.                                                                                                                                                                                          |
| **Dashboard**              | Open, overdue and completed work, workload by person, progress per project, created-vs-completed by week. Charts and table views. Light and dark mode.                                                                                                                                                                             |
| **Import and export**      | **Import** tasks from Excel (.xlsx) or CSV. Columns are matched automatically, every row is checked first, and nothing is created unless the whole file is valid. **Export** a project or workspace to CSV, Excel, PDF, Word or PowerPoint. Both are metered by plan.                                                              |
| **Plans and limits**       | Seats, projects, active tasks, storage, AI requests, AI document analyses, imports, records per import, exports and history retention are enforced per plan. When a limit is reached, an upgrade dialog explains it in place. The Plan & usage page shows usage and storage. Downgrading never deletes data.                       |
| **Productivity**           | Ctrl/Cmd+K command palette (pages, projects, task search). Light, dark and system theme. Works on phone-sized screens. Keyboard navigation and a skip link.                                                                                                                                                                        |
| **Super Admin (operator)** | Tekworksoft's own console: platform overview, every workspace and user with server-side paging, sorting and filtering, storage per workspace, custom limits per workspace with a recorded reason, plan changes and suspensions with a reason, plan prices and limits editor, AI provider configuration, and the audit log.         |
| **Public website**         | Landing page with features, an AI demo, how it works, pricing read live from the database, and FAQ.                                                                                                                                                                                                                                |
| **Email**                  | Invitation and welcome emails, queued safely and retried (needs the Brevo email service key in production).                                                                                                                                                                                                                        |

### 2.2 The AI assistant in detail

This is the strongest differentiator, so be precise.

**What it can see.** Everything the user can see on that task:

- the title, description, status, priority, type, dates, points, estimate and labels;
- assignees, the checklist, subtasks, comments and recent activity;
- the workspace's statuses and members;
- the list of attachments.

With **Read attachments** switched on, it also reads the **text inside** attached Word, PDF,
Excel, PowerPoint, CSV, text, Markdown and JSON files. Each read uses one document analysis
from the plan.

**Quick actions:**

- Explain this task
- How should I complete it?
- Create implementation steps
- Analyze attachments
- Generate subtasks
- Generate a checklist
- Find possible issues
- Suggest a solution
- Generate test cases
- Review my work
- Write resolution notes
- Summarize progress
- What should I do next?

**What it can propose.** Up to three suggestions per reply:

- changes to any task field: title, status, priority, type, start and due dates, story points,
  estimate, labels, assignees;
- a new description;
- subtasks or checklist items;
- ticking checklist items;
- a comment;
- a resolution draft.

**Safety model:**

- Nothing is applied until the user opens a before/after preview and clicks Apply.
- The server applies a suggestion only if it exactly matches what the AI proposed, and only
  with the user's own permissions.
- Every applied change is labelled "AI" in the activity history.
- The AI never deletes anything and never runs generated code.
- Task content is treated as untrusted data, which guards against prompt injection inside
  tasks or documents.

**Providers:**

- Claude (Anthropic);
- OpenAI and OpenAI-compatible services (Groq, OpenRouter, Ollama);
- Google Gemini.

They are tried in priority order, with automatic fallback. Provider keys stay on the server.

**Usage:** a monthly allowance per plan, reserved before each call so it cannot be overrun. A
failed call is not charged.

### 2.3 Partially implemented (works, with limits to disclose if asked)

| Item          | Limitation                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Sign-in flows | Built, but not yet run against the live Supabase sign-in service. Verify on the demo environment.                              |
| File storage  | Built and tested against a stand-in. Verify uploads and downloads, and AI reading of attachments, on the demo environment.     |
| Email         | Built. Sending needs the production email service key.                                                                         |
| PDF export    | Non-Latin characters (Urdu, Arabic, Chinese, Japanese and so on) print as "?". Word, Excel and PowerPoint keep them.           |
| Import        | Excel (.xlsx) and CSV only. Not the old .xls, PDF, Word or PowerPoint.                                                         |
| Editor images | Inserted by web link. Uploaded files live in the Files tab.                                                                    |
| Payments      | No online checkout. A plan is changed by Tekworksoft's admin after payment is confirmed. Database tables exist; screens don't. |
| File scanning | Uploads are marked "pending scan"; no virus scanner is connected yet.                                                          |

### 2.4 Planned, not built (Roadmap slide only)

- Online payments: Stripe, plus local methods such as JazzCash and Easypaisa.
- In-app and email notifications, and live (realtime) updates.
- Calendar, timeline/Gantt and workload views, and a burndown chart.
- Time tracking screens (the database tables exist).
- Automations and saved custom reports.
- A custom roles editor, project-level membership, a workspace settings page and a workflow
  editor.
- @mentions in the editor.
- Single sign-on (SSO) and a public API, both listed in the plan catalogue but not built.
- An accessibility audit with screen readers, and load and security testing at scale.

## 3. Target audience

**Primary buyers:** teams of roughly 5–50 people who deliver work in projects. The Free plan
fits up to 5 people and Professional up to 50; Enterprise has no seat limit.

| Segment                             | Why TaskForge fits                                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Software and product teams          | Scrum sprints, backlog, bug tracking template, resolution notes with root cause and testing, AI test cases                                |
| IT, support and service teams       | Bug-tracking board, review before completion, reopen with a reason, full audit trail                                                      |
| Agencies and consultancies          | Several client projects per workspace, guests who see only what they are added to, exports to Word, PDF and PowerPoint for client reports |
| Operations, marketing and PMO teams | Kanban or simple boards, dashboards, workload by person, Excel import from existing trackers                                              |

**People in the room:**

- **Decision maker:** head of delivery, CTO or operations lead. Cares about visibility, risk,
  cost and security.
- **Champion:** team lead or project manager. Cares about the boards, sprints and less
  chasing.
- **Sceptic:** IT or security. Cares about data isolation, AI safety and where keys and files
  live.

## 4. Business problems and how TaskForge answers them

| Problem the client has                                                        | TaskForge answer                                                                                       |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Teams work differently, so they end up on different tools and lose visibility | One workspace; each project picks Kanban, Scrum, bug tracking or simple, with its own board settings   |
| "Done" means different things; work is reopened and nobody knows why          | Resolve with notes, optional review by someone else, reopen with a recorded reason                     |
| Context lives in people's heads, chats and attachments                        | Description, checklist, comments, files and a complete, restorable history on every task               |
| Managers chase people for status                                              | Dashboard: open, overdue, workload by person, progress per project, weekly trend                       |
| Teams want AI but fear it changing or leaking data                            | AI that sees only what the user can see, proposes changes, and waits for review; every change labelled |
| Moving from spreadsheets or another tool is painful                           | Excel and CSV import with column matching and an all-or-nothing check                                  |
| Stakeholders want reports in their own formats                                | Export to Excel, CSV, PDF, Word and PowerPoint                                                         |
| Per-user pricing grows with every hire                                        | Price per workspace, with seat limits per plan                                                         |

## 5. Differentiators (verified)

1. **AI that proposes and doesn't act on its own.** Before/after review, exact-match check on
   the server, the user's own permissions, and an "AI" label in history. Most assistants in
   task tools either only chat or write directly.
2. **It reads the documents attached to the task**, not just their names: Word, PDF, Excel,
   PowerPoint and text files.
3. **Resolution is not completion.** A structured resolution record, review by another
   person, and reopen with a reason are built into the workflow and enforced by the database.
4. **Every team keeps its own way of working** inside one workspace, with per-project board
   settings.
5. **Security enforced in the database, not only the app.** Workspace isolation and
   permissions apply to every query; plan limits hold even with many simultaneous requests;
   the audit log is tamper-evident.
6. **Your choice of AI provider:** Claude, OpenAI-compatible services or Gemini, with
   automatic fallback.
7. **Flat price per workspace.**

## 6. Verified technical capabilities

Each item is backed by code and tests. Use only these on the trust and architecture slides.

**Data isolation**

- Row-level security on every table, applied to the API as well.
- Workspace-scoped foreign keys make cross-workspace references impossible.

**Authorization**

- Deny by default, with explicit permissions per role, checked in the database.
- The menus are hints only; the server checks every action.

**Integrity and audit**

- Optimistic concurrency, so two people editing the same task can't silently overwrite each
  other.
- Activity is written only by the database.
- The security audit log is hash-chained, so tampering can be detected.

**Plan limits**

- Enforced in the database under locks. Tested by firing 12 simultaneous invitations at a
  workspace with 4 free seats: exactly 4 succeed.
- AI usage is reserved before each call and released if the call fails.

**Content safety**

- Rich text is cleaned against an allowlist on the server and again in the browser.
- CSV and Excel exports neutralise spreadsheet formulas.
- File types that can run code are refused.
- Downloads use 60-second signed links.

**AI**

- Provider keys live only on the server and are never stored in the database.
- The prompt-injection fence marks task content as untrusted.
- Suggestions are validated, and applied only when they exactly match what was proposed.

**Web security**

- Security headers.
- An HTTPS-only CORS allowlist in production.
- Rate limits: 120 requests per minute in general, 10 per minute for AI streaming.
- Redirects after sign-in stay on the same site.

**Reliability**

- Email goes through a transactional outbox with retries.
- Health checks.
- Separate development, UAT and production environments are supported.

**Engineering quality**

- Strict TypeScript, linting with zero warnings, and CI that runs build, typecheck, lint,
  formatting, unit and database tests.

**Technology:**

- React web app;
- NestJS API;
- PostgreSQL on Supabase, with Supabase sign-in and file storage;
- Docker images for the API and web app.

**Do not claim:**

- uptime or SLA figures;
- performance or scale numbers;
- certifications (SOC 2, ISO 27001) or GDPR compliance;
- a data-residency region;
- native mobile apps;
- realtime collaboration;
- SSO;
- a public API;
- automations;
- customer counts or testimonials.

None of these exist or are evidenced.

## 7. Missing information and assumptions

| #   | Gap                                                                    | How the package handles it                                                       | Action for Tekworksoft                                                                              |
| --- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1   | No live environment                                                    | Presented as "ready for a pilot". The call to action is a pilot workspace.       | Deploy a demo or pilot environment with Supabase, email and AI keys, and rehearse on it.            |
| 2   | No customers, testimonials or measured results                         | None used. ROI is a worksheet the client fills in with their own numbers.        | Collect before-and-after measures during the pilot.                                                 |
| 3   | No online checkout                                                     | Pricing slide says plans are activated by the Tekworksoft team.                  | Decide the payment process (invoice or bank transfer) for the first customers.                      |
| 4   | Prices are seeds in the database (Free $0 / Starter $5 / Pro $12)      | Shown as list prices, per workspace per month, in USD.                           | Confirm the prices and currency (USD or PKR) before the meeting.                                    |
| 5   | Landing page lists "Custom roles" on paid plans, but there's no editor | Excluded from every asset.                                                       | Remove it from the plan cards, or build the editor.                                                 |
| 6   | Landing page FAQ and features say "Export any project to CSV"          | Assets say five formats.                                                         | Update the landing copy.                                                                            |
| 7   | "Priority support" on paid plans is a service promise                  | Not mentioned.                                                                   | Confirm you can honour it, or remove it.                                                            |
| 8   | Hosting region, backups, retention policy, data processing terms       | Not mentioned.                                                                   | Prepare answers for the security Q&A. Supabase region and backups depend on the project you create. |
| 9   | Logo, contact details, website                                         | Placeholders: `[Tekworksoft logo]`, `[contact name, email, phone]`, `[website]`. | Supply them.                                                                                        |
| 10  | `docs/STATUS.md` still lists AI document analysis as pending           | It is built and tested; the package treats it as implemented.                    | Update STATUS.md.                                                                                   |
