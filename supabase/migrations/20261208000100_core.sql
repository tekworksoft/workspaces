-- =============================================================================
-- Core: platform, plans, workspaces, roles, members, invitations
-- Conventions
--   * Every tenant-owned table carries workspace_id and RLS is enabled on all tables.
--   * Child tables reference parents through (workspace_id, id) composite keys so a
--     row can never point at a parent in another workspace.
--   * Schema `app` holds SECURITY DEFINER functions callable by signed-in users;
--     each one performs its own authorization. Schema `app_private` is for the
--     backend service role only.
--   * Limit errors use SQLSTATE TFQ01 with a JSON detail; permission errors 42501.
-- =============================================================================

create schema if not exists app;
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app to authenticated, service_role;
grant usage on schema app_private to service_role;

-- -----------------------------------------------------------------------------
-- Profiles (one per auth user)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null check (char_length(display_name) between 1 and 120),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  timezone text not null default 'UTC',
  locale text not null default 'en',
  notification_preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));

create function app_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
             nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, 'user'), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Platform administration (never derived from workspace roles)
-- -----------------------------------------------------------------------------
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  privileges text[] not null default '{}',
  mfa_required boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create table public.subscription_plans (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null,
  monthly_price_usd_cents integer check (monthly_price_usd_cents >= 0),
  annual_price_usd_cents integer check (annual_price_usd_cents >= 0),
  monthly_price_pkr integer check (monthly_price_pkr >= 0),
  annual_price_pkr integer check (annual_price_pkr >= 0),
  entitlements jsonb not null,
  is_public boolean not null default true,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Workspaces
-- -----------------------------------------------------------------------------
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  name text not null check (char_length(name) between 2 and 80),
  logo_path text,
  organization_type text not null,
  team_size text not null,
  timezone text not null default 'UTC',
  language text not null default 'en',
  methodology text not null default 'kanban',
  owner_id uuid not null references auth.users (id),
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  settings jsonb not null default '{}'::jsonb,
  branding jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index workspaces_slug_key on public.workspaces (slug);

create table public.subscriptions (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  plan_code text not null references public.subscription_plans (code),
  status text not null default 'active'
    check (status in ('trialing', 'active', 'past_due', 'grace', 'canceled', 'expired')),
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  currency text not null default 'USD' check (currency in ('USD', 'PKR')),
  current_period_start timestamptz not null default date_trunc('month', now()),
  current_period_end timestamptz not null default date_trunc('month', now()) + interval '1 month',
  grace_until timestamptz,
  cancel_at_period_end boolean not null default false,
  entitlement_overrides jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  name text not null,
  description text,
  is_system boolean not null default false,
  permissions text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (workspace_id, key),
  unique (workspace_id, id)
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role_id uuid not null,
  status text not null default 'active' check (status in ('active', 'suspended')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id),
  foreign key (workspace_id, role_id) references public.roles (workspace_id, id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254),
  role_id uuid not null,
  token_hash text not null unique,
  invited_by uuid not null references auth.users (id),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references auth.users (id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, role_id) references public.roles (workspace_id, id)
);
create unique index invitations_pending_email_key on public.invitations (workspace_id, email)
  where status = 'pending';

-- -----------------------------------------------------------------------------
-- Authorization helpers
-- -----------------------------------------------------------------------------
create function app.current_user_id() returns uuid
language sql stable set search_path = '' as $$ select auth.uid() $$;

create function app.member_permissions(p_workspace_id uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(r.permissions, '{}')
  from public.workspace_members m
  join public.roles r on r.id = m.role_id
  join public.workspaces w on w.id = m.workspace_id
  where m.workspace_id = p_workspace_id
    and m.user_id = auth.uid()
    and m.status = 'active'
    and w.status = 'active'
$$;

create function app.is_member(p_workspace_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    join public.workspaces w on w.id = m.workspace_id
    where m.workspace_id = p_workspace_id and m.user_id = auth.uid()
      and m.status = 'active' and w.status = 'active'
  )
$$;

create function app.has_permission(p_workspace_id uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_permission = any (app.member_permissions(p_workspace_id)), false)
$$;

create function app.require_permission(p_workspace_id uuid, p_permission text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app.has_permission(p_workspace_id, p_permission) then
    raise exception using errcode = '42501', message = 'FORBIDDEN', detail = p_permission;
  end if;
end;
$$;

create function app.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

-- Effective entitlements: plan defaults overlaid with per-workspace overrides.
-- Lapsed subscriptions fall back to the free plan. Data is never deleted on downgrade.
create function app.entitlements(p_workspace_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(p.entitlements, '{}'::jsonb) || coalesce(s.entitlement_overrides, '{}'::jsonb)
  from public.subscriptions s
  join public.subscription_plans p on p.code = case
      when s.status in ('trialing', 'active', 'past_due')
        or (s.status = 'grace' and s.grace_until > now()) then s.plan_code
      else 'free' end
  where s.workspace_id = p_workspace_id
$$;

-- Returns the numeric limit, NULL for unlimited, and 0 (deny) when the key is missing.
create function app.limit_of(p_workspace_id uuid, p_key text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ent jsonb := app.entitlements(p_workspace_id);
begin
  if v_ent is null or not (v_ent ? p_key) then
    return 0;
  end if;
  if jsonb_typeof(v_ent -> p_key) = 'null' then
    return null;
  end if;
  return (v_ent ->> p_key)::bigint;
end;
$$;

create function app_private.raise_limit(p_code text, p_limit bigint, p_used bigint) returns void
language plpgsql as $$
begin
  raise exception using
    errcode = 'TFQ01',
    message = p_code,
    detail = json_build_object('limit', p_limit, 'used', p_used)::text;
end;
$$;

-- -----------------------------------------------------------------------------
-- Seat limit: active members + pending, unexpired invitations. Serialized per
-- workspace with a transaction-level advisory lock so concurrent invitations
-- cannot overshoot the plan.
-- -----------------------------------------------------------------------------
create function app_private.seats_used(p_workspace_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.workspace_members
            where workspace_id = p_workspace_id and status = 'active')
       + (select count(*) from public.invitations
            where workspace_id = p_workspace_id and status = 'pending' and expires_at > now())
$$;

create function app_private.enforce_seat_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_limit bigint;
  v_used bigint;
begin
  if tg_table_name = 'workspace_members' and new.status <> 'active' then
    return new;
  end if;
  if tg_table_name = 'workspace_members' and tg_op = 'UPDATE' and old.status = 'active' then
    return new;
  end if;
  if tg_table_name = 'invitations' and (new.status <> 'pending'
      or (tg_op = 'UPDATE' and old.status = 'pending')) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('seats:' || new.workspace_id::text, 0));
  v_limit := app.limit_of(new.workspace_id, 'maxMembers');
  if v_limit is null then
    return new;
  end if;
  v_used := app_private.seats_used(new.workspace_id);
  if v_used + 1 > v_limit then
    perform app_private.raise_limit('SEAT_LIMIT_REACHED', v_limit, v_used);
  end if;
  return new;
end;
$$;

create trigger enforce_seat_limit before insert or update of status on public.workspace_members
  for each row execute function app_private.enforce_seat_limit();
create trigger enforce_seat_limit before insert or update of status on public.invitations
  for each row execute function app_private.enforce_seat_limit();

-- Seat usage visible to members with members.read (for the upgrade dialog).
create function app.seat_usage(p_workspace_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_permission(p_workspace_id, 'members.read');
  return jsonb_build_object(
    'used', app_private.seats_used(p_workspace_id),
    'limit', app.limit_of(p_workspace_id, 'maxMembers'),
    'activeMembers', (select count(*) from public.workspace_members
                        where workspace_id = p_workspace_id and status = 'active'),
    'pendingInvitations', (select count(*) from public.invitations
                        where workspace_id = p_workspace_id and status = 'pending' and expires_at > now())
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Workspace creation: workspace, free subscription, roles, defaults and owner
-- membership in one transaction. Defaults are passed in by the API from the
-- shared TypeScript package so there is a single source of truth.
-- -----------------------------------------------------------------------------
create function app.create_workspace(p_input jsonb, p_defaults jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_ws uuid;
  v_owner_role uuid;
  v_role jsonb;
  v_item jsonb;
  v_pos integer := 0;
begin
  if v_user is null then
    raise exception using errcode = '42501', message = 'UNAUTHENTICATED';
  end if;
  if exists (select 1 from public.workspaces where slug = p_input ->> 'slug') then
    raise exception using errcode = '23505', message = 'SLUG_TAKEN';
  end if;

  insert into public.workspaces (slug, name, organization_type, team_size, timezone, language, methodology, owner_id, settings)
  values (
    p_input ->> 'slug', p_input ->> 'name', p_input ->> 'organizationType', p_input ->> 'teamSize',
    p_input ->> 'timezone', p_input ->> 'language', p_input ->> 'methodology', v_user,
    jsonb_build_object('workflow', p_defaults -> 'workflow')
  )
  returning id into v_ws;

  insert into public.subscriptions (workspace_id, plan_code) values (v_ws, 'free');

  for v_role in select * from jsonb_array_elements(p_defaults -> 'roles') loop
    insert into public.roles (workspace_id, key, name, is_system, permissions)
    values (v_ws, v_role ->> 'key', v_role ->> 'name', true,
            array(select jsonb_array_elements_text(v_role -> 'permissions')));
  end loop;
  select id into strict v_owner_role from public.roles where workspace_id = v_ws and key = 'owner';

  for v_item in select * from jsonb_array_elements(p_defaults -> 'statuses') loop
    insert into public.task_statuses (workspace_id, key, name, category, color, position)
    values (v_ws, v_item ->> 'key', v_item ->> 'name', v_item ->> 'category', v_item ->> 'color', v_pos);
    v_pos := v_pos + 1;
  end loop;
  for v_item in select * from jsonb_array_elements(p_defaults -> 'priorities') loop
    insert into public.task_priorities (workspace_id, key, name, rank, color)
    values (v_ws, v_item ->> 'key', v_item ->> 'name', (v_item ->> 'rank')::int, v_item ->> 'color');
  end loop;
  for v_item in select * from jsonb_array_elements(p_defaults -> 'types') loop
    insert into public.task_types (workspace_id, key, name, icon, color)
    values (v_ws, v_item ->> 'key', v_item ->> 'name', v_item ->> 'icon', v_item ->> 'color');
  end loop;

  insert into public.workspace_members (workspace_id, user_id, role_id) values (v_ws, v_user, v_owner_role);

  perform app_private.write_audit(v_ws, 'workspace.created', 'workspace', v_ws::text,
                                  jsonb_build_object('slug', p_input ->> 'slug'));
  return v_ws;
end;
$$;

-- -----------------------------------------------------------------------------
-- Invitations. The API generates the random token, emails it and stores only
-- its SHA-256 hash.
-- -----------------------------------------------------------------------------
create function app.invite_member(
  p_workspace_id uuid, p_email text, p_role_key text, p_token_hash text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_role public.roles;
  v_id uuid;
begin
  perform app.require_permission(p_workspace_id, 'members.invite');
  select * into v_role from public.roles where workspace_id = p_workspace_id and key = p_role_key;
  if not found or v_role.key = 'owner' then
    raise exception using errcode = '22023', message = 'INVALID_ROLE';
  end if;
  -- Nobody may hand out permissions they do not hold themselves.
  if not (v_role.permissions <@ app.member_permissions(p_workspace_id)) then
    raise exception using errcode = '42501', message = 'FORBIDDEN', detail = 'role escalation';
  end if;
  if exists (select 1 from public.workspace_members m join public.profiles p on p.id = m.user_id
             where m.workspace_id = p_workspace_id and lower(p.email) = lower(p_email)) then
    raise exception using errcode = '23505', message = 'ALREADY_MEMBER';
  end if;
  -- Expired pending invitations no longer hold a seat; retire them first.
  update public.invitations set status = 'revoked'
    where workspace_id = p_workspace_id and email = lower(p_email) and status = 'pending' and expires_at <= now();
  if exists (select 1 from public.invitations
             where workspace_id = p_workspace_id and email = lower(p_email) and status = 'pending') then
    raise exception using errcode = '23505', message = 'ALREADY_INVITED';
  end if;

  insert into public.invitations (workspace_id, email, role_id, token_hash, invited_by)
  values (p_workspace_id, lower(p_email), v_role.id, p_token_hash, auth.uid())
  returning id into v_id;

  perform app_private.write_audit(p_workspace_id, 'member.invited', 'invitation', v_id::text,
                                  jsonb_build_object('email', lower(p_email), 'role', p_role_key));
  return v_id;
end;
$$;

create function app.revoke_invitation(p_invitation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
begin
  select workspace_id into v_ws from public.invitations where id = p_invitation_id and status = 'pending';
  if v_ws is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app.require_permission(v_ws, 'members.invite');
  update public.invitations set status = 'revoked' where id = p_invitation_id;
  perform app_private.write_audit(v_ws, 'member.invitation_revoked', 'invitation', p_invitation_id::text, '{}');
end;
$$;

create function app.accept_invitation(p_token_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_email text;
  v_limit bigint;
  v_active bigint;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'UNAUTHENTICATED';
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  select * into v_inv from public.invitations where token_hash = p_token_hash for update;
  if not found or v_inv.status <> 'pending' or v_inv.expires_at <= now() then
    raise exception using errcode = 'P0002', message = 'INVITATION_INVALID';
  end if;
  if v_inv.email <> v_email then
    raise exception using errcode = '42501', message = 'INVITATION_EMAIL_MISMATCH';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('seats:' || v_inv.workspace_id::text, 0));
  -- The pending invitation already held a seat. If the plan shrank since, block.
  v_limit := app.limit_of(v_inv.workspace_id, 'maxMembers');
  select count(*) into v_active from public.workspace_members
    where workspace_id = v_inv.workspace_id and status = 'active';
  if v_limit is not null and v_active + 1 > v_limit then
    perform app_private.raise_limit('SEAT_LIMIT_REACHED', v_limit, v_active);
  end if;

  update public.invitations
     set status = 'accepted', accepted_by = auth.uid(), accepted_at = now()
   where id = v_inv.id;
  insert into public.workspace_members (workspace_id, user_id, role_id)
  values (v_inv.workspace_id, auth.uid(), v_inv.role_id)
  on conflict (workspace_id, user_id) do nothing;

  perform app_private.write_audit(v_inv.workspace_id, 'member.joined', 'user', auth.uid()::text,
                                  jsonb_build_object('invitation_id', v_inv.id));
  return v_inv.workspace_id;
end;
$$;

create function app.change_member_role(p_workspace_id uuid, p_user_id uuid, p_role_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_role public.roles;
  v_current text;
begin
  perform app.require_permission(p_workspace_id, 'members.role.assign');
  select * into v_role from public.roles where workspace_id = p_workspace_id and key = p_role_key;
  if not found or v_role.key = 'owner' then
    raise exception using errcode = '22023', message = 'INVALID_ROLE';
  end if;
  if not (v_role.permissions <@ app.member_permissions(p_workspace_id)) then
    raise exception using errcode = '42501', message = 'FORBIDDEN', detail = 'role escalation';
  end if;
  select r.key into v_current from public.workspace_members m join public.roles r on r.id = m.role_id
    where m.workspace_id = p_workspace_id and m.user_id = p_user_id;
  if v_current is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  if v_current = 'owner' then
    raise exception using errcode = '42501', message = 'OWNER_ROLE_LOCKED';
  end if;
  update public.workspace_members set role_id = v_role.id
    where workspace_id = p_workspace_id and user_id = p_user_id;
  perform app_private.write_audit(p_workspace_id, 'member.role_changed', 'user', p_user_id::text,
                                  jsonb_build_object('from', v_current, 'to', p_role_key));
end;
$$;

create function app.remove_member(p_workspace_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user_id <> auth.uid() then
    perform app.require_permission(p_workspace_id, 'members.remove');
  end if;
  if exists (select 1 from public.workspaces where id = p_workspace_id and owner_id = p_user_id) then
    raise exception using errcode = '42501', message = 'OWNER_CANNOT_BE_REMOVED';
  end if;
  delete from public.workspace_members where workspace_id = p_workspace_id and user_id = p_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app_private.write_audit(p_workspace_id, 'member.removed', 'user', p_user_id::text, '{}');
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.workspaces enable row level security;
alter table public.subscriptions enable row level security;
alter table public.roles enable row level security;
alter table public.workspace_members enable row level security;
alter table public.invitations enable row level security;

create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_coworkers on public.profiles for select to authenticated using (
  exists (select 1 from public.workspace_members theirs
          where theirs.user_id = profiles.id and app.is_member(theirs.workspace_id))
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy plans_public on public.subscription_plans for select to anon, authenticated
  using (is_public and is_active);

create policy workspaces_members on public.workspaces for select to authenticated using (app.is_member(id));
create policy workspaces_update on public.workspaces for update to authenticated
  using (app.has_permission(id, 'workspace.update'))
  with check (app.has_permission(id, 'workspace.update'));

create policy subscriptions_read on public.subscriptions for select to authenticated using (app.is_member(workspace_id));
create policy roles_read on public.roles for select to authenticated using (app.is_member(workspace_id));
create policy members_read on public.workspace_members for select to authenticated
  using (app.has_permission(workspace_id, 'members.read') or user_id = auth.uid());
create policy invitations_read on public.invitations for select to authenticated
  using (app.has_permission(workspace_id, 'members.invite'));

-- Owner-editable fields only; everything else changes through functions above.
revoke update on public.workspaces from authenticated;
grant update (name, logo_path, timezone, language, methodology, branding, settings, updated_at)
  on public.workspaces to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, avatar_url, timezone, locale, notification_preferences, updated_at)
  on public.profiles to authenticated;
revoke insert, update, delete on public.subscriptions, public.roles, public.workspace_members,
  public.invitations, public.subscription_plans, public.platform_admins from authenticated, anon;
