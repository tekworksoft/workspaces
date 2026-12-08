-- -----------------------------------------------------------------------------
-- Per-project board configuration and sprint lifecycle.
-- -----------------------------------------------------------------------------

-- Board settings (methodology, hidden columns, swimlanes, WIP limits, card fields).
-- The API validates the shape; the database only guarantees it is an object.
alter table public.projects
  add column settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object');
grant update (settings) on public.projects to authenticated;

-- At most one running sprint per project.
create unique index sprints_one_active_per_project on public.sprints (project_id) where status = 'active';
alter table public.sprints
  add constraint sprints_name_length check (char_length(name) between 1 and 120),
  add constraint sprints_dates check (end_date is null or start_date is null or end_date >= start_date);
create index sprints_project_idx on public.sprints (project_id, status);

-- A task can only be planned into a sprint of its own project that is not finished.
create function app_private.check_task_sprint() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
  v_status text;
begin
  if new.sprint_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.sprint_id is not distinct from old.sprint_id
     and new.project_id is not distinct from old.project_id then
    return new;
  end if;
  select project_id, status into v_project, v_status from public.sprints where id = new.sprint_id;
  if v_project is distinct from new.project_id then
    raise exception using errcode = '22023', message = 'SPRINT_PROJECT_MISMATCH';
  end if;
  if v_status = 'completed' then
    raise exception using errcode = '22023', message = 'SPRINT_COMPLETED';
  end if;
  return new;
end;
$$;

create trigger tasks_check_sprint before insert or update of sprint_id, project_id on public.tasks
  for each row execute function app_private.check_task_sprint();

-- Starts a planned sprint. Fails if another sprint of the project is running.
create function app.start_sprint(p_sprint_id uuid, p_start date, p_end date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sprint public.sprints;
begin
  select * into v_sprint from public.sprints where id = p_sprint_id for update;
  if not found or not app.can_read_project(v_sprint.workspace_id, v_sprint.project_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app.require_permission(v_sprint.workspace_id, 'sprints.manage');
  if v_sprint.status <> 'planned' then
    raise exception using errcode = '22023', message = 'SPRINT_NOT_PLANNED';
  end if;
  if exists (select 1 from public.sprints where project_id = v_sprint.project_id and status = 'active') then
    raise exception using errcode = '22023', message = 'SPRINT_ALREADY_ACTIVE';
  end if;
  if p_end is not null and p_end < coalesce(p_start, current_date) then
    raise exception using errcode = '22023', message = 'INVALID_SPRINT_DATES';
  end if;
  update public.sprints
     set status = 'active', start_date = coalesce(p_start, current_date), end_date = coalesce(p_end, end_date)
   where id = p_sprint_id;
end;
$$;

-- Completes the running sprint. Unfinished tasks (not in a done or cancelled
-- category) move to p_move_to (another planned sprint of the project) or back
-- to the backlog. Returns the number of tasks carried over.
create function app.complete_sprint(p_sprint_id uuid, p_move_to uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_sprint public.sprints;
  v_target public.sprints;
  v_moved integer;
begin
  select * into v_sprint from public.sprints where id = p_sprint_id for update;
  if not found or not app.can_read_project(v_sprint.workspace_id, v_sprint.project_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app.require_permission(v_sprint.workspace_id, 'sprints.manage');
  if v_sprint.status <> 'active' then
    raise exception using errcode = '22023', message = 'SPRINT_NOT_ACTIVE';
  end if;
  if p_move_to is not null then
    select * into v_target from public.sprints where id = p_move_to;
    if not found or v_target.project_id <> v_sprint.project_id or v_target.status <> 'planned' then
      raise exception using errcode = '22023', message = 'INVALID_TARGET_SPRINT';
    end if;
  end if;

  perform set_config('app.activity_source', 'system', true);
  update public.tasks t
     set sprint_id = p_move_to
   where t.sprint_id = p_sprint_id and t.deleted_at is null
     and app.status_category(t.workspace_id, t.status_key) not in ('done', 'cancelled');
  get diagnostics v_moved = row_count;

  update public.sprints set status = 'completed', completed_at = now() where id = p_sprint_id;
  return v_moved;
end;
$$;

revoke all on function app.start_sprint(uuid, date, date), app.complete_sprint(uuid, uuid) from public;
grant execute on function app.start_sprint(uuid, date, date), app.complete_sprint(uuid, uuid) to authenticated;
revoke all on function app_private.check_task_sprint() from public;

-- Sprint status changes go through the functions above; direct updates may
-- only rename, re-goal or re-date a sprint.
revoke update on public.sprints from authenticated;
grant update (name, goal, start_date, end_date) on public.sprints to authenticated;
