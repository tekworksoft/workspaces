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

10. **Fixed-height windowing instead of TanStack Virtual for the list view.**
    The React Compiler lint rule (`react-hooks/incompatible-library`) flags
    `useVirtualizer` because its return value cannot be memoized safely. Rather
    than suppress the warning, the list uses a small windowing hook
    (`lib/windowing.ts`) — rows have a fixed height, so it is exact.

11. **No lint rule is disabled anywhere.** Where a rule fired on valid code, the
    code was restructured (for example `app-options.ts` for Nest options, and a
    ref in the editor so effect dependencies are complete).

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

17. **Migrations were edited in place during initial development.** None have
    been applied to a shared environment yet. From the first deployment on,
    changes go into new migration files.
