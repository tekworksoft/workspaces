-- -----------------------------------------------------------------------------
-- Super Admin (platform administration).
--
-- Every function checks app.is_platform_admin() itself, runs as definer so it
-- can see across tenants, and records changes in the tamper-evident audit log
-- with the admin as actor. Nothing here is reachable by ordinary members.
-- -----------------------------------------------------------------------------

create function app_private.require_platform_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_platform_admin() then
    raise exception using errcode = '42501', message = 'PLATFORM_ADMIN_REQUIRED';
  end if;
end;
$$;

-- Lets the web app decide whether to show the admin area (the API re-checks).
create function app.my_platform_role() returns text
language sql stable security definer set search_path = '' as $$
  select case when app.is_platform_admin() then 'admin' else null end
$$;

create function app.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return jsonb_build_object(
    'workspaces', (select count(*) from public.workspaces where status <> 'deleted'),
    'activeWorkspaces', (select count(*) from public.workspaces where status = 'active'),
    'suspendedWorkspaces', (select count(*) from public.workspaces where status = 'suspended'),
    'users', (select count(*) from public.profiles),
    'newUsers30d', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'newWorkspaces30d', (select count(*) from public.workspaces where created_at > now() - interval '30 days'),
    'projects', (select count(*) from public.projects),
    'tasks', (select count(*) from public.tasks where deleted_at is null),
    'aiRequests30d', (select count(*) from public.ai_usage_events where created_at > now() - interval '30 days'),
    'aiCostMicros30d', (select coalesce(sum(cost_micros), 0) from public.ai_usage_events
                         where created_at > now() - interval '30 days'),
    'plans', (select coalesce(jsonb_object_agg(plan_code, n), '{}'::jsonb)
                from (select s.plan_code, count(*) as n from public.subscriptions s
                        join public.workspaces w on w.id = s.workspace_id and w.status <> 'deleted'
                       group by s.plan_code) p),
    'signupsByDay', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'users', u, 'workspaces', w)
                                               order by d), '[]'::jsonb)
                       from (select d,
                                    (select count(*) from public.profiles where created_at::date = d::date) as u,
                                    (select count(*) from public.workspaces where created_at::date = d::date) as w
                               from generate_series(current_date - 29, current_date, interval '1 day') d) x)
  );
end;
$$;

create function app.admin_workspaces(p_search text, p_limit integer, p_offset integer)
returns table (
  id uuid, name text, slug text, status text, plan_code text, subscription_status text,
  owner_email text, owner_name text, members bigint, pending_invitations bigint, projects bigint,
  tasks bigint, ai_used integer, created_at timestamptz, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return query
  select w.id, w.name, w.slug, w.status, s.plan_code, s.status, p.email, p.display_name,
         (select count(*) from public.workspace_members m where m.workspace_id = w.id and m.status = 'active'),
         (select count(*) from public.invitations i
           where i.workspace_id = w.id and i.status = 'pending' and i.expires_at > now()),
         (select count(*) from public.projects pr where pr.workspace_id = w.id),
         (select count(*) from public.tasks t where t.workspace_id = w.id and t.deleted_at is null),
         coalesce((select c.used from public.usage_counters c
                    where c.workspace_id = w.id and c.metric = 'ai_request'
                      and c.period_start = app.usage_period_start(w.id)), 0),
         w.created_at,
         count(*) over ()
    from public.workspaces w
    join public.subscriptions s on s.workspace_id = w.id
    join public.profiles p on p.id = w.owner_id
   where w.status <> 'deleted'
     and (p_search is null or p_search = ''
          or w.name ilike '%' || p_search || '%' or w.slug ilike '%' || p_search || '%'
          or p.email ilike '%' || p_search || '%')
   order by w.created_at desc
   limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end;
$$;

create function app.admin_workspace(p_workspace_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform app_private.require_platform_admin();
  select jsonb_build_object(
    'id', w.id, 'name', w.name, 'slug', w.slug, 'status', w.status, 'createdAt', w.created_at,
    'organizationType', w.organization_type, 'teamSize', w.team_size, 'methodology', w.methodology,
    'owner', jsonb_build_object('id', p.id, 'email', p.email, 'name', p.display_name),
    'subscription', jsonb_build_object(
      'planCode', s.plan_code, 'status', s.status, 'billingInterval', s.billing_interval,
      'currentPeriodStart', s.current_period_start, 'currentPeriodEnd', s.current_period_end,
      'overrides', s.entitlement_overrides),
    'entitlements', (select coalesce(pl.entitlements, '{}'::jsonb) || s.entitlement_overrides
                       from public.subscription_plans pl where pl.code = s.plan_code),
    'seats', app_private.seats_used(w.id),
    'usage', jsonb_build_object(
      'aiRequests', coalesce((select c.used from public.usage_counters c where c.workspace_id = w.id
                                and c.metric = 'ai_request' and c.period_start = app.usage_period_start(w.id)), 0),
      'projects', (select count(*) from public.projects pr where pr.workspace_id = w.id),
      'tasks', (select count(*) from public.tasks t where t.workspace_id = w.id and t.deleted_at is null),
      'attachmentsBytes', (select coalesce(sum(a.size_bytes), 0) from public.attachments a
                             where a.workspace_id = w.id and a.deleted_at is null)),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
                   'userId', m.user_id, 'email', pp.email, 'name', pp.display_name, 'role', r.key,
                   'status', m.status, 'joinedAt', m.joined_at) order by m.joined_at), '[]'::jsonb)
                  from public.workspace_members m
                  join public.profiles pp on pp.id = m.user_id
                  join public.roles r on r.id = m.role_id
                 where m.workspace_id = w.id),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'name', pr.name, 'key', pr.key,
                   'status', pr.status, 'tasks', (select count(*) from public.tasks t
                                                   where t.project_id = pr.id and t.deleted_at is null))
                   order by pr.created_at), '[]'::jsonb)
                   from public.projects pr where pr.workspace_id = w.id),
    'audit', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
                select l.action, l.created_at, l.metadata, ap.email as actor
                  from public.security_audit_logs l left join public.profiles ap on ap.id = l.actor_id
                 where l.workspace_id = w.id order by l.id desc limit 20) x)
  ) into v
  from public.workspaces w
  join public.subscriptions s on s.workspace_id = w.id
  join public.profiles p on p.id = w.owner_id
  where w.id = p_workspace_id;
  if v is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  return v;
end;
$$;

-- Manual plan change, e.g. after verifying a bank transfer. Never deletes data:
-- a lower plan only blocks new items above its limits.
create function app.admin_set_plan(
  p_workspace_id uuid, p_plan_code text, p_period_end timestamptz, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  perform app_private.require_platform_admin();
  if coalesce(trim(p_reason), '') = '' then
    raise exception using errcode = '22023', message = 'REASON_REQUIRED';
  end if;
  if not exists (select 1 from public.subscription_plans where code = p_plan_code and is_active) then
    raise exception using errcode = '22023', message = 'UNKNOWN_PLAN';
  end if;
  select plan_code into v_old from public.subscriptions where workspace_id = p_workspace_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  update public.subscriptions
     set plan_code = p_plan_code, status = 'active', grace_until = null,
         current_period_start = now(),
         current_period_end = coalesce(p_period_end, now() + interval '1 month'),
         updated_at = now()
   where workspace_id = p_workspace_id;
  perform app_private.write_audit(p_workspace_id, 'admin.plan_changed', 'workspace', p_workspace_id::text,
    jsonb_build_object('from', v_old, 'to', p_plan_code, 'periodEnd', p_period_end, 'reason', trim(p_reason)));
end;
$$;

-- Per-workspace limit overrides (JSON null = unlimited); an empty object clears them.
create function app.admin_set_overrides(p_workspace_id uuid, p_overrides jsonb, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  if jsonb_typeof(p_overrides) <> 'object' then
    raise exception using errcode = '22023', message = 'INVALID_OVERRIDES';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception using errcode = '22023', message = 'REASON_REQUIRED';
  end if;
  update public.subscriptions set entitlement_overrides = p_overrides, updated_at = now()
   where workspace_id = p_workspace_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app_private.write_audit(p_workspace_id, 'admin.overrides_changed', 'workspace', p_workspace_id::text,
    jsonb_build_object('overrides', p_overrides, 'reason', trim(p_reason)));
end;
$$;

-- Suspending blocks every member (app.is_member requires an active workspace)
-- without deleting anything; reactivating restores access.
create function app.admin_set_workspace_status(p_workspace_id uuid, p_status text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  perform app_private.require_platform_admin();
  if p_status not in ('active', 'suspended') then
    raise exception using errcode = '22023', message = 'INVALID_STATUS';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception using errcode = '22023', message = 'REASON_REQUIRED';
  end if;
  select status into v_old from public.workspaces where id = p_workspace_id and status <> 'deleted' for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  update public.workspaces set status = p_status, updated_at = now() where id = p_workspace_id;
  perform app_private.write_audit(p_workspace_id, 'admin.workspace_' || p_status, 'workspace',
    p_workspace_id::text, jsonb_build_object('from', v_old, 'reason', trim(p_reason)));
end;
$$;

create function app.admin_users(p_search text, p_limit integer, p_offset integer)
returns table (
  id uuid, email text, display_name text, created_at timestamptz, workspaces bigint,
  owned_workspaces bigint, is_platform_admin boolean, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return query
  select p.id, p.email, p.display_name, p.created_at,
         (select count(*) from public.workspace_members m where m.user_id = p.id and m.status = 'active'),
         (select count(*) from public.workspaces w where w.owner_id = p.id and w.status <> 'deleted'),
         exists (select 1 from public.platform_admins a where a.user_id = p.id),
         count(*) over ()
    from public.profiles p
   where p_search is null or p_search = '' or p.email ilike '%' || p_search || '%'
      or p.display_name ilike '%' || p_search || '%'
   order by p.created_at desc
   limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end;
$$;

create function app.admin_set_platform_admin(p_user_id uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  if p_user_id = auth.uid() and not p_admin then
    raise exception using errcode = '22023', message = 'CANNOT_REMOVE_SELF';
  end if;
  if p_admin then
    insert into public.platform_admins (user_id) values (p_user_id) on conflict do nothing;
  else
    delete from public.platform_admins where user_id = p_user_id;
  end if;
  perform app_private.write_audit(null, case when p_admin then 'admin.granted' else 'admin.revoked' end,
    'user', p_user_id::text, '{}'::jsonb);
end;
$$;

-- Plan catalogue (prices and limits). Codes are fixed; plans can be hidden or retired.
create function app.admin_update_plan(
  p_code text, p_name text, p_monthly_price_usd_cents integer, p_entitlements jsonb,
  p_is_public boolean, p_is_active boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
begin
  perform app_private.require_platform_admin();
  if jsonb_typeof(p_entitlements) <> 'object' then
    raise exception using errcode = '22023', message = 'INVALID_ENTITLEMENTS';
  end if;
  select to_jsonb(p) into v_old from public.subscription_plans p where code = p_code for update;
  if v_old is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  if p_code = 'free' and not p_is_active then
    raise exception using errcode = '22023', message = 'FREE_PLAN_REQUIRED';
  end if;
  update public.subscription_plans
     set name = p_name, monthly_price_usd_cents = p_monthly_price_usd_cents, entitlements = p_entitlements,
         is_public = p_is_public, is_active = p_is_active, updated_at = now()
   where code = p_code;
  perform app_private.write_audit(null, 'admin.plan_updated', 'plan', p_code,
    jsonb_build_object('before', v_old - 'updated_at', 'entitlements', p_entitlements,
                       'monthlyPriceUsdCents', p_monthly_price_usd_cents));
end;
$$;

create function app.admin_plans() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'code', code, 'name', name, 'monthlyPriceUsdCents', monthly_price_usd_cents,
            'entitlements', entitlements, 'isPublic', is_public, 'isActive', is_active,
            'workspaces', (select count(*) from public.subscriptions s where s.plan_code = p.code))
            order by sort_order), '[]'::jsonb)
            from public.subscription_plans p);
end;
$$;

-- AI provider configuration. Keys are never stored here: api_key_ref names a
-- server environment variable (validated by the API before use).
create function app.admin_ai_providers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', id, 'provider', provider, 'model', model, 'label', label, 'isEnabled', is_enabled,
            'priority', priority, 'baseUrl', base_url, 'apiKeyRef', api_key_ref,
            'maxInputTokens', max_input_tokens, 'maxOutputTokens', max_output_tokens, 'timeoutMs', timeout_ms,
            'inputCostMicrosPerMtok', input_cost_micros_per_mtok,
            'outputCostMicrosPerMtok', output_cost_micros_per_mtok,
            'requests30d', (select count(*) from public.ai_usage_events e
                             where e.provider = c.provider and e.model = c.model
                               and e.created_at > now() - interval '30 days'),
            'failures30d', (select count(*) from public.ai_usage_events e
                             where e.provider = c.provider and e.model = c.model and e.outcome = 'failed'
                               and e.created_at > now() - interval '30 days'))
            order by priority, provider), '[]'::jsonb)
            from public.ai_provider_configs c);
end;
$$;

create function app.admin_save_ai_provider(p_id uuid, p_config jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform app_private.require_platform_admin();
  if coalesce(p_config ->> 'apiKeyRef', '') <> '' and (p_config ->> 'apiKeyRef') !~ '^[A-Z][A-Z0-9_]{0,62}_API_KEY$' then
    raise exception using errcode = '22023', message = 'INVALID_KEY_REFERENCE';
  end if;
  if p_id is null then
    insert into public.ai_provider_configs (provider, model, label, is_enabled, priority, base_url, api_key_ref,
                                            max_input_tokens, max_output_tokens, timeout_ms,
                                            input_cost_micros_per_mtok, output_cost_micros_per_mtok)
    values (p_config ->> 'provider', p_config ->> 'model', p_config ->> 'label',
            coalesce((p_config ->> 'isEnabled')::boolean, true), coalesce((p_config ->> 'priority')::int, 100),
            nullif(p_config ->> 'baseUrl', ''), nullif(p_config ->> 'apiKeyRef', ''),
            coalesce((p_config ->> 'maxInputTokens')::int, 16000), coalesce((p_config ->> 'maxOutputTokens')::int, 2000),
            coalesce((p_config ->> 'timeoutMs')::int, 60000),
            coalesce((p_config ->> 'inputCostMicrosPerMtok')::bigint, 0),
            coalesce((p_config ->> 'outputCostMicrosPerMtok')::bigint, 0))
    returning id into v_id;
  else
    update public.ai_provider_configs
       set provider = p_config ->> 'provider', model = p_config ->> 'model', label = p_config ->> 'label',
           is_enabled = coalesce((p_config ->> 'isEnabled')::boolean, is_enabled),
           priority = coalesce((p_config ->> 'priority')::int, priority),
           base_url = nullif(p_config ->> 'baseUrl', ''), api_key_ref = nullif(p_config ->> 'apiKeyRef', ''),
           max_input_tokens = coalesce((p_config ->> 'maxInputTokens')::int, max_input_tokens),
           max_output_tokens = coalesce((p_config ->> 'maxOutputTokens')::int, max_output_tokens),
           timeout_ms = coalesce((p_config ->> 'timeoutMs')::int, timeout_ms),
           input_cost_micros_per_mtok = coalesce((p_config ->> 'inputCostMicrosPerMtok')::bigint, input_cost_micros_per_mtok),
           output_cost_micros_per_mtok = coalesce((p_config ->> 'outputCostMicrosPerMtok')::bigint, output_cost_micros_per_mtok),
           updated_at = now()
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception using errcode = 'P0002', message = 'NOT_FOUND';
    end if;
  end if;
  perform app_private.write_audit(null, 'admin.ai_provider_saved', 'ai_provider', v_id::text, p_config);
  return v_id;
end;
$$;

create function app.admin_delete_ai_provider(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  delete from public.ai_provider_configs where id = p_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app_private.write_audit(null, 'admin.ai_provider_deleted', 'ai_provider', p_id::text, '{}'::jsonb);
end;
$$;

create function app.admin_audit_log(p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return (select coalesce(jsonb_agg(x order by x.id desc), '[]'::jsonb) from (
            select l.id, l.action, l.target_type as "targetType", l.target_id as "targetId", l.metadata,
                   l.created_at as "createdAt", p.email as actor, w.name as workspace
              from public.security_audit_logs l
              left join public.profiles p on p.id = l.actor_id
              left join public.workspaces w on w.id = l.workspace_id
             order by l.id desc limit least(greatest(p_limit, 1), 500)) x);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'app.my_platform_role()', 'app.admin_overview()', 'app.admin_workspaces(text, integer, integer)',
    'app.admin_workspace(uuid)', 'app.admin_set_plan(uuid, text, timestamptz, text)',
    'app.admin_set_overrides(uuid, jsonb, text)', 'app.admin_set_workspace_status(uuid, text, text)',
    'app.admin_users(text, integer, integer)', 'app.admin_set_platform_admin(uuid, boolean)',
    'app.admin_update_plan(text, text, integer, jsonb, boolean, boolean)', 'app.admin_plans()',
    'app.admin_ai_providers()', 'app.admin_save_ai_provider(uuid, jsonb)', 'app.admin_delete_ai_provider(uuid)',
    'app.admin_audit_log(integer)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
revoke all on function app_private.require_platform_admin() from public;
