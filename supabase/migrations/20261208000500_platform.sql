-- =============================================================================
-- Billing, notifications, email outbox, CMS, support. Platform-level tables are
-- managed only by the backend service role on behalf of verified Super Admins.
-- =============================================================================

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  provider text not null,
  provider_reference text,
  idempotency_key text not null unique,
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null check (currency in ('USD', 'PKR')),
  status text not null default 'pending'
    check (status in ('pending', 'awaiting_verification', 'succeeded', 'failed', 'refunded', 'partially_refunded')),
  plan_code text references public.subscription_plans (code),
  billing_interval text check (billing_interval in ('month', 'year')),
  proof_path text,
  verified_by uuid references auth.users (id),
  verified_at timestamptz,
  raw_event jsonb,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_reference)
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  number text not null unique,
  payment_id uuid references public.payments (id),
  amount_minor bigint not null,
  currency text not null,
  line_items jsonb not null default '[]'::jsonb,
  status text not null default 'open' check (status in ('draft', 'open', 'paid', 'void')),
  issued_at timestamptz not null default now(),
  due_at timestamptz,
  paid_at timestamptz
);

create table public.processed_webhooks (
  provider text not null,
  event_id text not null,
  processed_at timestamptz not null default now(),
  primary key (provider, event_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text check (link is null or link ~ '^/'),
  actor_id uuid references auth.users (id) on delete set null,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create unique index notifications_dedupe_key on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

create table public.email_templates (
  key text primary key,
  subject text not null,
  body jsonb not null,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  template_key text not null,
  to_email text not null,
  params jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  last_error text,
  provider_message_id text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index email_outbox_due_idx on public.email_outbox (next_attempt_at) where status in ('queued', 'failed');

create table public.cms_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('page', 'section', 'blog_post', 'faq', 'legal', 'announcement', 'changelog')),
  slug text not null,
  locale text not null default 'en',
  title text not null,
  draft jsonb not null default '{}'::jsonb,
  published jsonb,
  seo jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now(),
  unique (kind, slug, locale)
);

create table public.cms_entry_versions (
  id bigint generated always as identity primary key,
  entry_id uuid not null references public.cms_entries (id) on delete cascade,
  content jsonb not null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.feature_flags (
  key text primary key,
  description text,
  enabled boolean not null default false,
  rules jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete set null,
  requester_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'question' check (kind in ('question', 'bug', 'feature_request', 'billing', 'feedback')),
  subject text not null check (char_length(subject) between 3 and 200),
  body jsonb not null,
  status text not null default 'open' check (status in ('open', 'pending', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assigned_admin_id uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Time-limited, justified access by platform staff to private workspace content.
create table public.admin_access_grants (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users (id),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  justification text not null check (char_length(justification) >= 20),
  ticket_id uuid references public.support_tickets (id),
  expires_at timestamptz not null check (expires_at <= created_at + interval '24 hours'),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

alter table public.payments enable row level security;
alter table public.invoices enable row level security;
alter table public.processed_webhooks enable row level security;
alter table public.notifications enable row level security;
alter table public.email_templates enable row level security;
alter table public.email_outbox enable row level security;
alter table public.cms_entries enable row level security;
alter table public.cms_entry_versions enable row level security;
alter table public.feature_flags enable row level security;
alter table public.support_tickets enable row level security;
alter table public.admin_access_grants enable row level security;

create policy payments_read on public.payments for select to authenticated
  using (app.has_permission(workspace_id, 'workspace.billing.manage'));
create policy invoices_read on public.invoices for select to authenticated
  using (app.has_permission(workspace_id, 'workspace.billing.manage'));
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy cms_published on public.cms_entries for select to anon, authenticated using (status = 'published');
create policy tickets_own on public.support_tickets for select to authenticated using (requester_id = auth.uid());
create policy tickets_create on public.support_tickets for insert to authenticated
  with check (requester_id = auth.uid() and status = 'open' and assigned_admin_id is null
              and (workspace_id is null or app.is_member(workspace_id)));

revoke insert, update, delete on public.payments, public.invoices, public.processed_webhooks,
  public.email_templates, public.email_outbox, public.cms_entries, public.cms_entry_versions,
  public.feature_flags, public.admin_access_grants from authenticated, anon;
revoke insert, delete on public.notifications from authenticated, anon;
revoke update, delete on public.support_tickets from authenticated, anon;
revoke select on public.cms_entries from anon;
grant select (id, kind, slug, locale, title, published, seo, published_at) on public.cms_entries to anon;

-- Realtime: clients subscribe to these tables; RLS decides who receives what.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tasks, public.comments, public.task_activities,
      public.notifications, public.task_assignees;
  end if;
end;
$$;
