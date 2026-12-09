# Deployment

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
5. The attachments migration creates the private `attachments` storage bucket
   and its policies; nothing needs to be created by hand.

After pulling new code, apply new migrations with
`npx supabase db push --remote` (existing data is kept).

## API

Environment: see `apps/api/.env.example`. In production `BREVO_API_KEY` is
required and every CORS origin must be `https://`.

```bash
docker build -f apps/api/Dockerfile -t taskforge-api .
docker run --env-file apps/api/.env -p 4000:4000 taskforge-api
```

Run one more instance with `EMAIL_WORKER_ENABLED=true` to send queued email.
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
