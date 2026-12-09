# Technical decisions

Decisions made where the requirements left room, with the reason for each.

1. **RLS applies to the API too.** The API connects with a privileged pool but
   switches to `role authenticated` with the caller's JWT claims inside each
   transaction. One authorization model, enforced in one place (Postgres).

2. **Limits are enforced in triggers under advisory locks.** Checking limits in
   application code races under concurrency. Tests fire 12 concurrent invites
   at a workspace with 4 free seats and assert exactly 4 succeed.

3. **Quota reservations, not counters.** AI requests reserve quota before the
   provider call and settle afterwards (commit if output was produced, release
   otherwise), so failed calls are not charged and concurrent calls cannot overrun.

4. **Missing entitlement = 0, JSON `null` = unlimited.** A typo in plan
   configuration fails closed.

5. **TypeScript pinned to 6.0.x.** `typescript-eslint` 8.75 supports TypeScript
   below 6.1; using a newer compiler would need an unsupported override.

6. **NestJS 12 is ESM-only**, so the API is ESM with `NodeNext` resolution.

7. **Anthropic via the official SDK; other providers via small fetch adapters.**
   OpenAI, Groq, OpenRouter and Ollama share one OpenAI-compatible adapter;
   Gemini has its own. The router falls back only when a provider produced no
   output, so users never get a half answer stitched from two models. The
   default Claude configuration uses server-side fallback where supported.

8. **Suggestions are data, not actions.** The model returns structured
   suggestions in a fenced JSON block; the server validates and stores them, and
   only applies one after the user confirms and the payload matches exactly.

9. **Rich text stored as JSON, sanitized by allowlist on both sides.** JSON is
   easier to validate than HTML, and one sanitizer in `packages/shared` runs on
   the server before storage and in the browser before rendering.

10. **Tables use TanStack Table 8.x.** The task list view, members, and the
    Super Admin workspaces, users and audit pages share one `DataTable`
    component (`components/data-table.tsx`) with sorting, filtering, column
    visibility and paging. It is pinned to 8.21.3 because 9.x changed the API
    (`useTable` and feature registration) and is still settling. Paging replaces
    the earlier fixed-height windowing hook, which was removed.

11. **One lint rule is off, with the owner's approval.** The React Compiler rule
    `react-hooks/incompatible-library` flags `useReactTable`, because its return
    value cannot be memoized by the compiler. This app does not use the React
    Compiler, so the warning does not apply; the project owner approved turning
    off that single rule so the tables can use TanStack Table. Everywhere else,
    where a rule fired on valid code, the code was restructured instead (for
    example `app-options.ts` for Nest options, and a ref in the editor so effect
    dependencies are complete). No other rule is disabled.

12. **Board ordering uses fractional positions.** Moving a card writes one row
    (`position` halfway between neighbours) and is version-checked.

13. **The upgrade dialog lives at the router root.** Plan limits can be hit
    during onboarding (inviting the team before entering the workspace), so the
    dialog cannot depend on the workspace layout.

14. **The plan catalogue is read from the database** (`subscription_plans`, public
    read policy), so prices and limits stay admin-configurable without a deploy.
    The shared `DEFAULT_PLANS` table is only a seed and an offline fallback.

15. **Email uses a transactional outbox.** An email is queued in the same
    transaction as the event that causes it and sent by a worker with retries,
    so a Brevo outage never loses or duplicates invitations.

16. **Invitation tokens are stored hashed** (SHA-256); the raw token only
    exists in the email link.

17. **Migrations are append-only once deployed.** The first three days of
    migrations were edited in place before anything was deployed; since the
    first real database push, every change is a new file (`20261209…`), so
    `supabase db push` upgrades existing databases without data loss.

18. **AI provider keys stay in server environment variables.** The Super Admin
    screen stores only the variable's name (`*_API_KEY`) and shows whether the
    server has it. Storing keys in the database would put them one SQL injection
    or backup leak away from exposure.

19. **Super Admin actions are database functions.** Each `app.admin_*` function
    checks `is_platform_admin()` itself and writes the audit log with the admin
    as actor, so the API cannot accidentally expose cross-tenant data, and plan
    changes and suspensions always need a reason.

20. **Uploads go straight to Supabase Storage.** The browser uploads under the
    user's session (storage policies decide access); the API then registers the
    file, reading its real size from storage rather than trusting the client, and
    enforces the storage limit under a per-workspace lock. Types that can run
    script (HTML, SVG, JavaScript, executables) are refused, and downloads use
    60-second signed URLs.

21. **Imports are all-or-nothing.** A dry run reports every invalid row; the
    real import creates nothing unless all rows are valid, and plan limits hit
    part-way roll the whole import back. Generic status words from other tools
    ("Done", "In progress") map to the first status of the matching category.

22. **Boards are configured per project, stored as validated JSON.** Settings
    have defaults for every field, so older projects and partial settings keep
    working, and a Scrum board shows only the active sprint.

23. **Admin tables page, sort and filter in the database.** Each Super Admin
    list calls one `app.admin_*_page(query jsonb)` function that returns only the
    requested page and the total. Sort keys come from a fixed list in the shared
    schemas and are mapped to column expressions inside the function, so no
    caller text reaches the SQL. Table state lives in the URL query, so a sorted,
    filtered page can be reloaded or shared. This is server-side data handling;
    the app itself stays a client-rendered single-page app.

24. **shadcn/ui-style components, written in the repository.** Table,
    Pagination, Sidebar and DropdownMenu follow shadcn/ui's parts and `data-slot`
    names on the same Radix, Tailwind and `class-variance-authority` stack. They
    were written here rather than added with the shadcn command-line tool,
    because this build environment cannot reach the shadcn registry. The
    official versions can be swapped in later with `npx shadcn add`.

25. **Menus follow permissions; the database still enforces them.** Members
    keep `members.read` (assignee pickers need it), so the Members page is shown
    only to roles that can invite, remove or change roles, and Plan & usage only
    to owners and admins. Hidden pages are also guarded in the router. These are
    UI hints; the API and row-level security check every action regardless.

26. **Storage limits come from the plan, with per-workspace overrides.** Usage is
    the sum of live attachment sizes. A Super Admin can set a custom storage (and
    seats, projects, tasks, AI) limit for one workspace with a recorded reason.
    Lowering a limit only blocks new uploads; existing files are never deleted.

27. **Prices are base price × markup, computed in the database.** Each plan has
    a base monthly price in USD cents. The Super Admin sets one markup
    percentage for all plans, the rupee rate, how many months a yearly plan
    charges (10 by default, so yearly saves 17%) and a tax line. The formula is
    in `packages/shared/src/pricing.ts` and mirrored in
    `app_private.plan_quote`; a database test checks they agree, and every
    amount actually charged comes from the database. PKR prices round to the
    nearest Rs 10. Tax is added only to manual payments, because Paddle, as
    merchant of record, adds the right tax to card payments itself.

28. **List prices follow hosting and AI cost.** Defaults assume Supabase Pro
    ($25) and Vercel Pro ($20) a month of fixed cost, about $0.04 per AI request
    and $0.06 per document analysis. At full use of its allowance a Starter
    workspace costs about $6.70 against $12, and Professional about $27 against
    $39, so even worst-case use keeps a margin. The Billing & pricing page shows
    this estimate for the current settings and the measured average AI cost, so
    the Super Admin can correct the assumptions.

29. **A subscription starts only on server-side confirmation.** Card payments
    start when Paddle's signed webhook (`Paddle-Signature`, HMAC-SHA256, five
    minutes of tolerance, events de-duplicated) reports the transaction
    completed; the browser's own "checkout completed" event only starts polling.
    Bank transfer, JazzCash and Easypaisa payments are recorded as
    "awaiting verification" with a reference and an optional receipt, and the
    plan starts when a Super Admin approves them. A paid period that ends moves
    the workspace to Free limits after the grace days; plans set by a Super
    Admin never lapse. Nothing is deleted on a downgrade.

30. **Hosting: Supabase plus Vercel, with the API as one function.** The Nest
    app is built once per function instance (`src/vercel.ts`) from the same
    setup as the long-running server (`src/server.ts`), so both behave the
    same. Serverless instances have no background timers, so a cron route
    protected by `CRON_SECRET` sends queued email and releases abandoned usage
    reservations every five minutes. The database is reached through Supabase's
    transaction pooler; the statement timeout is set inside each transaction
    so it does not depend on connection parameters the pooler may not pass on.
