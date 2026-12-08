-- -----------------------------------------------------------------------------
-- Server-side paging, sorting and filtering for the Super Admin tables, plus
-- storage figures per workspace.
--
-- Each function takes one JSON query object. Sort keys are looked up in a fixed
-- allow-list and mapped to a column expression, so no caller-supplied text is
-- ever placed into the SQL; every other value is passed as a bound parameter.
-- -----------------------------------------------------------------------------

-- Storage used by a workspace's live attachments, in bytes.
create function app_private.storage_used(p_workspace_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(a.size_bytes), 0)::bigint
    from public.attachments a
   where a.workspace_id = p_workspace_id and a.deleted_at is null
$$;
revoke all on function app_private.storage_used(uuid) from public;

-- query: { search, plan, status, sort, dir, limit, offset }
-- sort: name | owner | plan | status | members | projects | tasks | ai | storage | created
create function app.admin_workspaces_page(p_query jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := nullif(trim(coalesce(p_query ->> 'search', '')), '');
  v_plan text := nullif(p_query ->> 'plan', '');
  v_status text := nullif(p_query ->> 'status', '');
  v_limit int := least(greatest(coalesce((p_query ->> 'limit')::int, 25), 1), 100);
  v_offset int := greatest(coalesce((p_query ->> 'offset')::int, 0), 0);
  v_dir text := case when lower(coalesce(p_query ->> 'dir', 'desc')) = 'asc' then 'asc' else 'desc' end;
  v_order text := case coalesce(p_query ->> 'sort', 'created')
    when 'name' then 'lower(name)'
    when 'owner' then 'lower(owner_name)'
    when 'plan' then 'plan_rank'
    when 'status' then 'status'
    when 'members' then 'members'
    when 'projects' then 'projects'
    when 'tasks' then 'tasks'
    when 'ai' then 'ai_used'
    when 'storage' then 'storage_bytes'
    else 'created_at' end;
  v jsonb;
begin
  perform app_private.require_platform_admin();
  if v_status is not null and v_status not in ('active', 'suspended') then
    raise exception using errcode = '22023', message = 'INVALID_FILTER';
  end if;
  execute format($q$
    with base as (
      select w.id, w.name, w.slug, w.status, s.plan_code, s.status as subscription_status,
             p.email as owner_email, p.display_name as owner_name,
             coalesce(pl.sort_order, 99) as plan_rank,
             (select count(*) from public.workspace_members m
               where m.workspace_id = w.id and m.status = 'active') as members,
             (select count(*) from public.invitations i
               where i.workspace_id = w.id and i.status = 'pending' and i.expires_at > now()) as pending_invitations,
             (select count(*) from public.projects pr where pr.workspace_id = w.id) as projects,
             (select count(*) from public.tasks t where t.workspace_id = w.id and t.deleted_at is null) as tasks,
             coalesce((select c.used from public.usage_counters c
                        where c.workspace_id = w.id and c.metric = 'ai_request'
                          and c.period_start = app.usage_period_start(w.id)), 0) as ai_used,
             app_private.storage_used(w.id) as storage_bytes,
             (coalesce(pl.entitlements, '{}'::jsonb) || s.entitlement_overrides) -> 'storageBytes' as storage_limit,
             s.entitlement_overrides <> '{}'::jsonb as has_overrides,
             w.created_at
        from public.workspaces w
        join public.subscriptions s on s.workspace_id = w.id
        join public.profiles p on p.id = w.owner_id
        left join public.subscription_plans pl on pl.code = s.plan_code
       where w.status <> 'deleted'
         and ($1::text is null or w.name ilike '%%' || $1 || '%%' or w.slug ilike '%%' || $1 || '%%'
              or p.email ilike '%%' || $1 || '%%' or p.display_name ilike '%%' || $1 || '%%')
         and ($2::text is null or s.plan_code = $2)
         and ($3::text is null or w.status = $3)
    ), page as (
      select base.*, row_number() over (order by %s %s nulls last, id) as rn
        from base order by rn limit $4 offset $5
    )
    select jsonb_build_object(
      'total', (select count(*) from base),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'name', name, 'slug', slug, 'status', status, 'planCode', plan_code,
          'subscriptionStatus', subscription_status, 'ownerEmail', owner_email, 'ownerName', owner_name,
          'members', members, 'pendingInvitations', pending_invitations, 'projects', projects,
          'tasks', tasks, 'aiUsed', ai_used, 'storageBytes', storage_bytes, 'storageLimit', storage_limit,
          'hasOverrides', has_overrides, 'createdAt', created_at) order by rn)
        from page), '[]'::jsonb))
  $q$, v_order, v_dir)
  into v
  using v_search, v_plan, v_status, v_limit, v_offset;
  return v;
end;
$$;

-- query: { search, admin ('admin' | 'regular'), sort, dir, limit, offset }
-- sort: name | email | workspaces | owns | joined | admin
create function app.admin_users_page(p_query jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := nullif(trim(coalesce(p_query ->> 'search', '')), '');
  v_admin text := nullif(p_query ->> 'admin', '');
  v_limit int := least(greatest(coalesce((p_query ->> 'limit')::int, 25), 1), 100);
  v_offset int := greatest(coalesce((p_query ->> 'offset')::int, 0), 0);
  v_dir text := case when lower(coalesce(p_query ->> 'dir', 'desc')) = 'asc' then 'asc' else 'desc' end;
  v_order text := case coalesce(p_query ->> 'sort', 'joined')
    when 'name' then 'lower(display_name)'
    when 'email' then 'lower(email)'
    when 'workspaces' then 'workspaces'
    when 'owns' then 'owned_workspaces'
    when 'admin' then 'is_platform_admin'
    else 'created_at' end;
  v jsonb;
begin
  perform app_private.require_platform_admin();
  if v_admin is not null and v_admin not in ('admin', 'regular') then
    raise exception using errcode = '22023', message = 'INVALID_FILTER';
  end if;
  execute format($q$
    with base as (
      select p.id, p.email, p.display_name, p.created_at,
             (select count(*) from public.workspace_members m
               where m.user_id = p.id and m.status = 'active') as workspaces,
             (select count(*) from public.workspaces w
               where w.owner_id = p.id and w.status <> 'deleted') as owned_workspaces,
             exists (select 1 from public.platform_admins a where a.user_id = p.id) as is_platform_admin
        from public.profiles p
       where ($1::text is null or p.email ilike '%%' || $1 || '%%' or p.display_name ilike '%%' || $1 || '%%')
    ), filtered as (
      select * from base
       where $2::text is null or ($2 = 'admin') = is_platform_admin
    ), page as (
      select filtered.*, row_number() over (order by %s %s nulls last, id) as rn
        from filtered order by rn limit $3 offset $4
    )
    select jsonb_build_object(
      'total', (select count(*) from filtered),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'email', email, 'displayName', display_name, 'createdAt', created_at,
          'workspaces', workspaces, 'ownedWorkspaces', owned_workspaces,
          'isPlatformAdmin', is_platform_admin) order by rn)
        from page), '[]'::jsonb))
  $q$, v_order, v_dir)
  into v
  using v_search, v_admin, v_limit, v_offset;
  return v;
end;
$$;

-- query: { search, category ('workspace' | 'member' | 'admin'), days, sort, dir, limit, offset }
-- sort: when | action | actor | workspace
create function app.admin_audit_page(p_query jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := nullif(trim(coalesce(p_query ->> 'search', '')), '');
  v_category text := nullif(p_query ->> 'category', '');
  v_days int := nullif(p_query ->> 'days', '')::int;
  v_limit int := least(greatest(coalesce((p_query ->> 'limit')::int, 25), 1), 100);
  v_offset int := greatest(coalesce((p_query ->> 'offset')::int, 0), 0);
  v_dir text := case when lower(coalesce(p_query ->> 'dir', 'desc')) = 'asc' then 'asc' else 'desc' end;
  v_order text := case coalesce(p_query ->> 'sort', 'when')
    when 'action' then 'action'
    when 'actor' then 'lower(actor)'
    when 'workspace' then 'lower(workspace)'
    else 'log_id' end;
  v jsonb;
begin
  perform app_private.require_platform_admin();
  if v_category is not null and v_category not in ('workspace', 'member', 'admin') then
    raise exception using errcode = '22023', message = 'INVALID_FILTER';
  end if;
  execute format($q$
    with base as (
      select l.id as log_id, l.action, l.target_type, l.target_id, l.metadata, l.created_at,
             p.email as actor, w.name as workspace
        from public.security_audit_logs l
        left join public.profiles p on p.id = l.actor_id
        left join public.workspaces w on w.id = l.workspace_id
       where ($1::text is null or l.action ilike '%%' || $1 || '%%' or p.email ilike '%%' || $1 || '%%'
              or w.name ilike '%%' || $1 || '%%')
         and ($2::text is null or l.action like $2 || '.%%')
         and ($3::int is null or l.created_at > now() - make_interval(days => $3))
    ), page as (
      select base.*, row_number() over (order by %s %s nulls last, log_id desc) as rn
        from base order by rn limit $4 offset $5
    )
    select jsonb_build_object(
      'total', (select count(*) from base),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'id', log_id, 'action', action, 'targetType', target_type, 'targetId', target_id,
          'metadata', metadata, 'createdAt', created_at, 'actor', actor, 'workspace', workspace) order by rn)
        from page), '[]'::jsonb))
  $q$, v_order, v_dir)
  into v
  using v_search, v_category, v_days, v_limit, v_offset;
  return v;
end;
$$;

-- Platform-wide storage figures for the overview and the storage report.
create function app.admin_storage_summary() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app_private.require_platform_admin();
  return (
    with per as (
      select w.id, w.name, w.slug, s.plan_code,
             app_private.storage_used(w.id) as used,
             (coalesce(pl.entitlements, '{}'::jsonb) || s.entitlement_overrides) -> 'storageBytes' as lim
        from public.workspaces w
        join public.subscriptions s on s.workspace_id = w.id
        left join public.subscription_plans pl on pl.code = s.plan_code
       where w.status <> 'deleted'
    )
    select jsonb_build_object(
      'totalBytes', coalesce(sum(used), 0),
      'files', (select count(*) from public.attachments a where a.deleted_at is null),
      'nearLimit', count(*) filter (where jsonb_typeof(lim) = 'number' and (lim)::bigint > 0
                                     and used >= (lim)::bigint * 0.8),
      'top', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug,
                         'planCode', plan_code, 'usedBytes', used, 'limitBytes', lim) order by used desc)
                         from (select * from per order by used desc limit 5) t), '[]'::jsonb)
    )
    from per
  );
end;
$$;

-- Storage used and allowed for one workspace, for its own members (the Plan &
-- usage page). Counts every live file, including ones in projects the caller
-- cannot open, but reveals only the total.
create function app.storage_usage(p_workspace_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_member(p_workspace_id) then
    raise exception using errcode = '42501', message = 'NOT_A_MEMBER';
  end if;
  return jsonb_build_object('used', app_private.storage_used(p_workspace_id),
                            'limit', app.limit_of(p_workspace_id, 'storageBytes'));
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'app.storage_usage(uuid)', 'app.admin_workspaces_page(jsonb)', 'app.admin_users_page(jsonb)', 'app.admin_audit_page(jsonb)',
    'app.admin_storage_summary()'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
