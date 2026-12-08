-- =============================================================================
-- AI conversations, provider configuration and metered usage
-- =============================================================================

create table public.ai_provider_configs (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('openai', 'anthropic', 'gemini', 'groq', 'openrouter', 'ollama')),
  model text not null,
  label text not null,
  is_enabled boolean not null default true,
  priority integer not null default 100,
  base_url text check (base_url is null or base_url ~ '^https?://'),
  -- Name of the environment variable or vault secret holding the key, never the key itself.
  api_key_ref text,
  max_input_tokens integer not null default 16000 check (max_input_tokens > 0),
  max_output_tokens integer not null default 2000 check (max_output_tokens > 0),
  timeout_ms integer not null default 60000 check (timeout_ms between 1000 and 300000),
  input_cost_micros_per_mtok bigint not null default 0,
  output_cost_micros_per_mtok bigint not null default 0,
  supports_vision boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (provider, model)
);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  visibility text not null default 'private' check (visibility in ('private', 'shared')),
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (workspace_id, id),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade
);
create index ai_conversations_task_idx on public.ai_conversations (task_id, owner_id) where deleted_at is null;

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  author_id uuid references auth.users (id) on delete set null,
  content text not null default '',
  quick_action text,
  suggestions jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  status text not null default 'complete' check (status in ('streaming', 'complete', 'failed', 'cancelled')),
  error_code text,
  provider text,
  model text,
  input_tokens integer,
  output_tokens integer,
  cost_micros bigint,
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, conversation_id) references public.ai_conversations (workspace_id, id) on delete cascade
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);

-- Monthly counters per workspace and metric. `used` counts committed units,
-- `reserved` counts in-flight requests so concurrent calls cannot overshoot.
create table public.usage_counters (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  metric text not null,
  period_start date not null,
  used integer not null default 0 check (used >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  primary key (workspace_id, metric, period_start)
);

create table public.usage_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  metric text not null,
  period_start date not null,
  amount integer not null check (amount > 0),
  status text not null default 'reserved' check (status in ('reserved', 'committed', 'released')),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index usage_reservations_open_idx on public.usage_reservations (created_at) where status = 'reserved';

create table public.ai_usage_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  message_id uuid,
  provider text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_micros bigint not null default 0,
  latency_ms integer,
  outcome text not null check (outcome in ('success', 'failed', 'cancelled')),
  created_at timestamptz not null default now()
);
create index ai_usage_events_ws_idx on public.ai_usage_events (workspace_id, created_at desc);

-- Billing period start for a workspace (aligned to the subscription period).
create function app.usage_period_start(p_workspace_id uuid) returns date
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select (current_period_start
             + (floor(extract(epoch from now() - current_period_start) / extract(epoch from interval '1 month'))::int
                * interval '1 month'))::date
       from public.subscriptions where workspace_id = p_workspace_id and now() >= current_period_start),
    date_trunc('month', now())::date)
$$;

create function app.usage_summary(p_workspace_id uuid, p_metric text, p_entitlement text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_period date := app.usage_period_start(p_workspace_id);
  v_used integer;
  v_limit bigint;
begin
  if not app.is_member(p_workspace_id) then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;
  select coalesce(used + reserved, 0) into v_used from public.usage_counters
    where workspace_id = p_workspace_id and metric = p_metric and period_start = v_period;
  v_limit := app.limit_of(p_workspace_id, p_entitlement);
  return jsonb_build_object(
    'used', coalesce(v_used, 0),
    'limit', v_limit,
    'remaining', case when v_limit is null then null else greatest(v_limit - coalesce(v_used, 0), 0) end,
    'resetsAt', (v_period + interval '1 month')::timestamptz
  );
end;
$$;

-- Service role only: reserve before calling the provider, then commit or release.
create function app_private.reserve_usage(p_workspace_id uuid, p_metric text, p_entitlement text, p_amount integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_period date := app.usage_period_start(p_workspace_id);
  v_limit bigint := app.limit_of(p_workspace_id, p_entitlement);
  v_row public.usage_counters;
  v_id uuid;
begin
  if p_amount <= 0 then
    raise exception using errcode = '22023', message = 'INVALID_AMOUNT';
  end if;
  insert into public.usage_counters (workspace_id, metric, period_start)
  values (p_workspace_id, p_metric, v_period) on conflict do nothing;
  select * into v_row from public.usage_counters
    where workspace_id = p_workspace_id and metric = p_metric and period_start = v_period for update;
  if v_limit is not null and v_row.used + v_row.reserved + p_amount > v_limit then
    perform app_private.raise_limit('QUOTA_EXCEEDED:' || p_metric, v_limit, v_row.used + v_row.reserved);
  end if;
  update public.usage_counters set reserved = reserved + p_amount
    where workspace_id = p_workspace_id and metric = p_metric and period_start = v_period;
  insert into public.usage_reservations (workspace_id, metric, period_start, amount)
  values (p_workspace_id, p_metric, v_period, p_amount) returning id into v_id;
  return v_id;
end;
$$;

create function app_private.settle_usage(p_reservation_id uuid, p_commit boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.usage_reservations;
begin
  select * into r from public.usage_reservations where id = p_reservation_id for update;
  if not found or r.status <> 'reserved' then
    return; -- idempotent
  end if;
  update public.usage_counters
     set reserved = greatest(reserved - r.amount, 0),
         used = used + case when p_commit then r.amount else 0 end
   where workspace_id = r.workspace_id and metric = r.metric and period_start = r.period_start;
  update public.usage_reservations
     set status = case when p_commit then 'committed' else 'released' end, settled_at = now()
   where id = r.id;
end;
$$;

-- Releases reservations abandoned by crashed workers.
create function app_private.release_stale_reservations(p_older_than interval default interval '15 minutes')
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id from public.usage_reservations
           where status = 'reserved' and created_at < now() - p_older_than for update skip locked loop
    perform app_private.settle_usage(r.id, false);
    n := n + 1;
  end loop;
  return n;
end;
$$;

grant execute on function app_private.reserve_usage(uuid, text, text, integer) to service_role;
grant execute on function app_private.settle_usage(uuid, boolean) to service_role;
grant execute on function app_private.release_stale_reservations(interval) to service_role;

alter table public.ai_provider_configs enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.usage_counters enable row level security;
alter table public.usage_reservations enable row level security;
alter table public.ai_usage_events enable row level security;

-- Private conversations are visible only to their owner; shared ones to anyone
-- who can read the task.
create policy ai_conversations_read on public.ai_conversations for select to authenticated using (
  deleted_at is null and app.can_read_task(task_id)
  and (owner_id = auth.uid() or visibility = 'shared')
);
create policy ai_conversations_insert on public.ai_conversations for insert to authenticated
  with check (owner_id = auth.uid() and app.can_read_task(task_id) and app.has_permission(workspace_id, 'ai.use'));
create policy ai_conversations_update on public.ai_conversations for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
revoke update on public.ai_conversations from authenticated;
grant update (visibility, title, deleted_at, updated_at) on public.ai_conversations to authenticated;

create policy ai_messages_read on public.ai_messages for select to authenticated using (
  exists (select 1 from public.ai_conversations c
          where c.id = conversation_id and c.deleted_at is null and app.can_read_task(c.task_id)
            and (c.owner_id = auth.uid() or c.visibility = 'shared' or ai_messages.is_shared))
);
revoke insert, update, delete on public.ai_messages from authenticated;

create policy usage_read on public.usage_counters for select to authenticated using (app.is_member(workspace_id));
revoke insert, update, delete on public.usage_counters, public.usage_reservations, public.ai_usage_events,
  public.ai_provider_configs from authenticated, anon;
