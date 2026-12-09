# Deployment

The recommended setup is **Supabase** (database, auth, file storage) plus two
**Vercel** projects from this repository: one for the API (`apps/api`) and one
for the web app (`apps/web`). Docker images are also provided for other hosts.

## Plans and monthly cost

| Service  | Plan            | Why                                                                                 | Cost                   |
| -------- | --------------- | ----------------------------------------------------------------------------------- | ---------------------- |
| Supabase | Pro             | No pausing, daily backups, 8 GB database, 100 GB storage                            | $25/month + usage      |
| Vercel   | Pro             | Hobby forbids commercial use; Pro allows cron every few minutes and 300 s functions | $20/month per member   |
| Paddle   | —               | Card payments, merchant of record (handles tax)                                     | 5% + $0.50 per payment |
| Brevo    | Free or Starter | Transactional email                                                                 | from $0                |

These figures feed the default cost model in **Super Admin → Billing &
pricing**; change them there if your plans differ.

## Step-by-step: Supabase + Vercel

1. **Supabase project.** Create it in the region nearest your users. Follow the
   Supabase section below (migrations, auth URLs, your admin account).
2. **API on Vercel.** New project → import this repository → Root Directory
   `apps/api` (keep "Include files outside the root directory" on). The
   settings in `apps/api/vercel.json` install the workspace, build the shared
   package and the API, send every path to one Node function, and run
   `/v1/cron/maintenance` every five minutes. Set these environment variables:

   | Variable                                                 | Value                                                              |
   | -------------------------------------------------------- | ------------------------------------------------------------------ |
   | `NODE_ENV`                                               | `production`                                                       |
   | `DATABASE_URL`                                           | Supabase **transaction pooler** string (port 6543)                 |
   | `DATABASE_POOL_MAX`                                      | `2` (each function instance keeps its own small pool)              |
   | `SUPABASE_URL`                                           | `https://<project>.supabase.co`                                    |
   | `CORS_ORIGINS`                                           | the web app URL, e.g. `https://app.example.com`                    |
   | `APP_URL`                                                | the same web app URL (used in email links)                         |
   | `TRUST_PROXY`                                            | `true`                                                             |
   | `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME` | your Brevo sender                                                  |
   | `CRON_SECRET`                                            | a random string of 16+ characters; Vercel sends it to the cron job |
   | `ANTHROPIC_API_KEY` (and/or other AI keys)               | provider keys, server only                                         |
   | `PADDLE_*`                                               | optional, see Payments below                                       |

   Leave `EMAIL_WORKER_ENABLED` unset: the cron job sends queued email and
   releases abandoned AI usage reservations instead of a background timer.
   Check `https://<api host>/health/ready` after deploying.

3. **Web on Vercel.** New project → same repository → Root Directory
   `apps/web`. `apps/web/vercel.json` builds the app, serves `index.html` for
   every route, caches hashed assets for a year and sets security headers,
   including a Content Security Policy that allows only https connections and
   Paddle's checkout script and frame. Set `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_URL` (the API URL),
   and optionally `VITE_OAUTH_PROVIDERS`, `VITE_SALES_EMAIL`,
   `VITE_PADDLE_CLIENT_TOKEN`. These are compiled in, so redeploy after
   changing them. Never put service-role or provider keys in `VITE_*`
   variables: they end up in the browser.
4. **Domains.** Add your domains to both projects (for example
   `app.example.com` and `api.example.com`), then update `CORS_ORIGINS`,
   `APP_URL`, `VITE_API_URL` and the Supabase auth URLs to match.
5. **Pricing.** Sign in as the platform admin, open **Super Admin → Billing &
   pricing**, set the markup, rupee rate, tax line and payment instructions,
   and check the cost and margin table.

Notes:

- The transaction pooler suits serverless functions, which open many short
  connections. Every API transaction sets its role and claims with
  transaction-local settings, so it works through the pooler. If your host
  runs the API as one long-lived process instead, the direct connection or the
  session pooler (port 5432) works too.
- AI replies stream over server-sent events; Vercel's Node functions stream
  responses, and `maxDuration` is 300 seconds.
- Uploaded files go straight from the browser to Supabase Storage; they never
  pass through Vercel, so function payload limits do not apply to them.

## Supabase

1. Create a project. Note the project URL, the publishable (anon) key and the
   database connection string.
2. Apply `supabase/migrations/*.sql` in order, then `supabase/seed.sql`.
3. Auth settings: set the Site URL to the web app's URL and add
   `https://<web-host>/auth/callback` and `https://<web-host>/reset-password`
   as redirect URLs. Enable the OAuth providers you want and list them in
   `VITE_OAUTH_PROVIDERS`.
4. Make yourself a platform admin:
   `insert into public.platform_admins (user_id) select id from auth.users where email = 'you@example.com';`
5. Migrations create the private `attachments` and `payment-proofs` storage buckets
   and their policies; nothing needs to be created by hand.

After pulling new code, apply new migrations with
`npx supabase db push --remote` (existing data is kept).

## API

Environment: see `apps/api/.env.example`. In production `BREVO_API_KEY` is
required and every CORS origin must be `https://`.

```bash
docker build -f apps/api/Dockerfile -t taskforge-api .
docker run --env-file apps/api/.env -p 4000:4000 taskforge-api
```

Run one more instance with `EMAIL_WORKER_ENABLED=true` to send queued email
(on Vercel the cron job does this instead).
Health checks: `GET /health/live`, `GET /health/ready` (checks the database).
Set `TRUST_PROXY=true` behind a load balancer so rate limits see client IPs.

## Web

The web app is a static build; its configuration is compiled in.

```bash
docker build -f apps/web/Dockerfile \
  --build-arg VITE_SUPABASE_URL=https://<project>.supabase.co \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key> \
  --build-arg VITE_API_URL=https://api.example.com \
  -t taskforge-web .
```

Any static host works if it falls back to `index.html` for unknown paths and
never caches `index.html` (see `apps/web/nginx.conf`).

## Payments

Manual payments work with no setup: in **Super Admin → Billing & pricing**,
turn on bank transfer, JazzCash and/or Easypaisa, write the account details
customers should pay to, and set the tax line. Approve payments under
**Super Admin → Payments**.

For card payments with Paddle Billing:

1. Create one product in Paddle (for example "TaskForge subscription"); prices
   are created per checkout from the database, so no catalog prices are needed.
2. On the API set `PADDLE_ENVIRONMENT` (`sandbox` or `production`),
   `PADDLE_API_KEY`, `PADDLE_PRODUCT_ID` and `PADDLE_WEBHOOK_SECRET`.
3. Add a notification destination in Paddle pointing to
   `https://<api host>/v1/billing/paddle/webhook` for `transaction.completed`,
   `subscription.updated`, `subscription.canceled` and `subscription.past_due`,
   and copy its secret into `PADDLE_WEBHOOK_SECRET`.
4. Build the web app with `VITE_PADDLE_CLIENT_TOKEN` and add the web domain to
   Paddle's approved checkout domains.
5. Switch on **Card payments** in Billing & pricing.

## AI providers

Rows in `ai_provider_configs` choose providers, models, priority, limits and
costs. `api_key_ref` names the environment variable holding the key (for
example `ANTHROPIC_API_KEY`); set that variable on the API only.

## Environments

Use separate Supabase projects and API deployments for development, UAT and
production (`NODE_ENV` accepts `development`, `test`, `uat`, `production`).
