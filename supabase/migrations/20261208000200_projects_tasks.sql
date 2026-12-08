-- =============================================================================
-- Workflow configuration, projects, sprints, tasks and their child records
-- =============================================================================

create table public.task_statuses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null,
  category text not null check (category in ('backlog', 'todo', 'in_progress', 'review', 'done', 'cancelled')),
  color text not null default '#64748b',
  position integer not null default 0,
  unique (workspace_id, key)
);

create table public.task_priorities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null,
  rank integer not null,
  color text not null default '#64748b',
  unique (workspace_id, key)
);

create table public.task_types (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null,
  icon text not null default 'square-check',
  color text not null default '#64748b',
  unique (workspace_id, key)
);

create table public.workflow_transitions (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  from_key text not null,
  to_key text not null,
  primary key (workspace_id, from_key, to_key),
  foreign key (workspace_id, from_key) references public.task_statuses (workspace_id, key) on delete cascade,
  foreign key (workspace_id, to_key) references public.task_statuses (workspace_id, key) on delete cascade
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null check (key ~ '^[A-Z][A-Z0-9]{1,9}$'),
  name text not null check (char_length(name) between 1 and 120),
  description jsonb,
  color text not null default '#6366f1',
  icon text not null default 'folder',
  is_private boolean not null default false,
  status text not null default 'active' check (status in ('active', 'archived')),
  start_date date,
  end_date date check (end_date is null or start_date is null or end_date >= start_date),
  task_seq integer not null default 0,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (workspace_id, key),
  unique (workspace_id, id)
);

create table public.project_members (
  workspace_id uuid not null,
  project_id uuid not null,
  user_id uuid not null,
  role text not null default 'member' check (role in ('manager', 'member', 'viewer')),
  added_at timestamptz not null default now(),
  primary key (project_id, user_id),
  foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade,
  foreign key (workspace_id, user_id) references public.workspace_members (workspace_id, user_id) on delete cascade
);

create table public.sprints (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  project_id uuid not null,
  name text not null,
  goal jsonb,
  status text not null default 'planned' check (status in ('planned', 'active', 'completed')),
  start_date date,
  end_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  project_id uuid not null,
  parent_task_id uuid,
  number integer not null default 0,
  title text not null check (char_length(title) between 1 and 500),
  description jsonb,
  description_text text not null default '',
  type_key text not null default 'task',
  status_key text not null,
  priority_key text not null default 'none',
  reporter_id uuid references auth.users (id),
  created_by uuid not null references auth.users (id),
  start_date date,
  due_date date,
  estimate_minutes integer check (estimate_minutes >= 0),
  story_points numeric(6, 1) check (story_points >= 0),
  sprint_id uuid,
  labels text[] not null default '{}',
  resolution_state text not null default 'none'
    check (resolution_state in ('none', 'submitted', 'approved', 'changes_requested')),
  position double precision not null default 0,
  version integer not null default 1,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A')
    || setweight(to_tsvector('simple', left(coalesce(description_text, ''), 100000)), 'B')
  ) stored,
  unique (workspace_id, id),
  unique (project_id, number),
  foreign key (workspace_id, project_id) references public.projects (workspace_id, id) on delete cascade,
  foreign key (workspace_id, parent_task_id) references public.tasks (workspace_id, id) on delete cascade,
  foreign key (workspace_id, status_key) references public.task_statuses (workspace_id, key) on update cascade,
  foreign key (workspace_id, priority_key) references public.task_priorities (workspace_id, key) on update cascade,
  foreign key (workspace_id, type_key) references public.task_types (workspace_id, key) on update cascade,
  foreign key (workspace_id, sprint_id) references public.sprints (workspace_id, id) on delete set null (sprint_id)
);
create index tasks_project_idx on public.tasks (project_id, status_key) where deleted_at is null;
create index tasks_workspace_active_idx on public.tasks (workspace_id) where deleted_at is null and completed_at is null;
create index tasks_parent_idx on public.tasks (parent_task_id) where parent_task_id is not null;
create index tasks_sprint_idx on public.tasks (sprint_id) where sprint_id is not null;
create index tasks_due_idx on public.tasks (workspace_id, due_date) where deleted_at is null;
create index tasks_search_idx on public.tasks using gin (search);

create table public.task_assignees (
  workspace_id uuid not null,
  task_id uuid not null,
  user_id uuid not null,
  assigned_by uuid references auth.users (id),
  assigned_at timestamptz not null default now(),
  primary key (task_id, user_id),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade,
  foreign key (workspace_id, user_id) references public.workspace_members (workspace_id, user_id) on delete cascade
);
create index task_assignees_user_idx on public.task_assignees (user_id, workspace_id);

create table public.task_watchers (
  workspace_id uuid not null,
  task_id uuid not null,
  user_id uuid not null,
  primary key (task_id, user_id),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade,
  foreign key (workspace_id, user_id) references public.workspace_members (workspace_id, user_id) on delete cascade
);

create table public.task_dependencies (
  workspace_id uuid not null,
  task_id uuid not null,
  depends_on_task_id uuid not null,
  kind text not null default 'blocked_by' check (kind in ('blocked_by', 'relates_to', 'duplicates')),
  created_at timestamptz not null default now(),
  primary key (task_id, depends_on_task_id),
  check (task_id <> depends_on_task_id),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade,
  foreign key (workspace_id, depends_on_task_id) references public.tasks (workspace_id, id) on delete cascade
);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  text text not null check (char_length(text) between 1 and 500),
  is_done boolean not null default false,
  position double precision not null default 0,
  done_by uuid references auth.users (id),
  done_at timestamptz,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade
);
create index checklist_items_task_idx on public.checklist_items (task_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  parent_comment_id uuid references public.comments (id) on delete cascade,
  author_id uuid not null references auth.users (id),
  body jsonb not null,
  body_text text not null default '',
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade
);
create index comments_task_idx on public.comments (task_id, created_at);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  task_id uuid,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  scan_status text not null default 'pending' check (scan_status in ('pending', 'clean', 'rejected')),
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade
);
create index attachments_task_idx on public.attachments (task_id) where deleted_at is null;

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  user_id uuid not null references auth.users (id),
  started_at timestamptz not null,
  ended_at timestamptz,
  minutes integer check (minutes >= 0),
  billable boolean not null default false,
  note text check (char_length(note) <= 2000),
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade
);
create index time_entries_task_idx on public.time_entries (task_id);
create index time_entries_user_idx on public.time_entries (user_id, started_at);

create table public.task_description_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  content jsonb,
  content_text text not null default '',
  author_id uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade
);
create index task_description_versions_task_idx on public.task_description_versions (task_id, created_at desc);

create table public.task_resolutions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  task_id uuid not null,
  submitted_by uuid not null references auth.users (id),
  summary jsonb not null,
  root_cause jsonb,
  changes jsonb,
  testing jsonb,
  remaining_concerns jsonb,
  links jsonb not null default '[]'::jsonb,
  attachment_ids uuid[] not null default '{}',
  has_testing_evidence boolean not null default false,
  state text not null default 'submitted'
    check (state in ('submitted', 'approved', 'changes_requested', 'superseded')),
  reviewed_by uuid references auth.users (id),
  review_comment jsonb,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade
);
create index task_resolutions_task_idx on public.task_resolutions (task_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Access helpers
-- -----------------------------------------------------------------------------
-- A project is visible to: its explicit members; any member holding projects.read
-- when the project is not private; and workspace administrators. Guests have no
-- projects.read, so they only see projects explicitly shared with them.
create function app.can_read_project(p_workspace_id uuid, p_project_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_member(p_workspace_id) and exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.workspace_id = p_workspace_id and (
      p.created_by = auth.uid()
      or exists (select 1 from public.project_members pm where pm.project_id = p.id and pm.user_id = auth.uid())
      or (not p.is_private and app.has_permission(p_workspace_id, 'projects.read'))
      or app.has_permission(p_workspace_id, 'workspace.settings.manage')
    )
  )
$$;

create function app.can_read_task(p_task_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task_id and t.deleted_at is null and app.can_read_project(t.workspace_id, t.project_id)
  )
$$;

create function app.is_assignee(p_task_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.task_assignees where task_id = p_task_id and user_id = auth.uid())
$$;

create function app.can_edit_task(p_workspace_id uuid, p_task_id uuid, p_project_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.can_read_project(p_workspace_id, p_project_id) and (
    app.has_permission(p_workspace_id, 'tasks.update')
    or (app.has_permission(p_workspace_id, 'tasks.update.assigned') and (
          app.is_assignee(p_task_id)
          or exists (select 1 from public.tasks where id = p_task_id and created_by = auth.uid())))
  )
$$;

create function app.status_category(p_workspace_id uuid, p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select category from public.task_statuses where workspace_id = p_workspace_id and key = p_key
$$;

create function app.activity_source() returns text
language sql stable set search_path = '' as $$
  select case coalesce(nullif(current_setting('app.activity_source', true), ''), 'user')
           when 'automation' then 'automation' when 'import' then 'import'
           when 'ai' then 'ai' when 'system' then 'system' else 'user' end
$$;

-- -----------------------------------------------------------------------------
-- Project limit
-- -----------------------------------------------------------------------------
create function app_private.before_project_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_limit bigint;
  v_used bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('projects:' || new.workspace_id::text, 0));
  v_limit := app.limit_of(new.workspace_id, 'maxProjects');
  if v_limit is not null then
    select count(*) into v_used from public.projects where workspace_id = new.workspace_id and status = 'active';
    if v_used + 1 > v_limit then
      perform app_private.raise_limit('PROJECT_LIMIT_REACHED', v_limit, v_used);
    end if;
  end if;
  new.task_seq := 0;
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end;
$$;
create trigger before_project_insert before insert on public.projects
  for each row execute function app_private.before_project_insert();

create function app_private.after_project_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.project_members (workspace_id, project_id, user_id, role)
  values (new.workspace_id, new.id, new.created_by, 'manager')
  on conflict do nothing;
  return new;
end;
$$;
create trigger after_project_insert after insert on public.projects
  for each row execute function app_private.after_project_insert();

-- -----------------------------------------------------------------------------
-- Task numbering, active-task limit and workflow enforcement
-- -----------------------------------------------------------------------------
create function app_private.before_task_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_limit bigint;
  v_used bigint;
  v_category text;
begin
  v_category := app.status_category(new.workspace_id, new.status_key);
  if v_category not in ('done', 'cancelled') then
    perform pg_advisory_xact_lock(hashtextextended('tasks:' || new.workspace_id::text, 0));
    v_limit := app.limit_of(new.workspace_id, 'maxActiveTasks');
    if v_limit is not null then
      select count(*) into v_used from public.tasks
        where workspace_id = new.workspace_id and deleted_at is null and completed_at is null;
      if v_used + 1 > v_limit then
        perform app_private.raise_limit('ACTIVE_TASK_LIMIT_REACHED', v_limit, v_used);
      end if;
    end if;
  else
    new.completed_at := now();
  end if;
  update public.projects set task_seq = task_seq + 1 where id = new.project_id
    returning task_seq into new.number;
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.version := 1;
  new.resolution_state := 'none';
  new.deleted_at := null;
  if v_category = 'in_progress' then
    new.started_at := now();
  end if;
  return new;
end;
$$;
create trigger before_task_insert before insert on public.tasks
  for each row execute function app_private.before_task_insert();

create function app_private.before_task_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old_cat text;
  v_new_cat text;
  v_wf jsonb;
  v_res public.task_resolutions;
  v_blockers text[] := '{}';
begin
  if new.workspace_id <> old.workspace_id or new.project_id <> old.project_id
     or new.number <> old.number or new.created_by <> old.created_by
     or new.created_at <> old.created_at then
    raise exception using errcode = '42501', message = 'IMMUTABLE_FIELD';
  end if;
  -- resolution_state only changes through the resolution functions.
  if new.resolution_state <> old.resolution_state
     and coalesce(current_setting('app.resolution_change', true), '') <> 'on' then
    raise exception using errcode = '42501', message = 'IMMUTABLE_FIELD', detail = 'resolution_state';
  end if;

  if new.status_key <> old.status_key then
    v_old_cat := app.status_category(old.workspace_id, old.status_key);
    v_new_cat := app.status_category(new.workspace_id, new.status_key);
    v_wf := coalesce((select settings -> 'workflow' from public.workspaces where id = new.workspace_id), '{}');

    if exists (select 1 from public.workflow_transitions where workspace_id = new.workspace_id)
       and not exists (select 1 from public.workflow_transitions
                       where workspace_id = new.workspace_id and from_key = old.status_key and to_key = new.status_key) then
      raise exception using errcode = 'TFW01', message = 'TRANSITION_NOT_ALLOWED',
        detail = json_build_object('from', old.status_key, 'to', new.status_key)::text;
    end if;

    if v_new_cat = 'done' then
      if auth.uid() is not null and not app.has_permission(new.workspace_id, 'tasks.complete') then
        raise exception using errcode = '42501', message = 'FORBIDDEN', detail = 'tasks.complete';
      end if;
      select * into v_res from public.task_resolutions
        where task_id = new.id and state <> 'superseded' order by created_at desc limit 1;
      if coalesce((v_wf ->> 'requireResolutionNotes')::boolean, false) and v_res.id is null then
        v_blockers := array_append(v_blockers, 'resolution_notes_required');
      end if;
      if coalesce((v_wf ->> 'requireTestingEvidence')::boolean, false)
         and not coalesce(v_res.has_testing_evidence, false) then
        v_blockers := array_append(v_blockers, 'testing_evidence_required');
      end if;
      if coalesce((v_wf ->> 'requireReviewerApproval')::boolean, false)
         and coalesce(v_res.state, '') <> 'approved' then
        v_blockers := array_append(v_blockers, 'reviewer_approval_required');
      end if;
      if cardinality(v_blockers) > 0 then
        raise exception using errcode = 'TFW02', message = 'COMPLETION_BLOCKED',
          detail = to_json(v_blockers)::text;
      end if;
      new.completed_at := now();
    elsif v_new_cat = 'cancelled' then
      new.completed_at := now();
    else
      if v_old_cat in ('done', 'cancelled') then
        if coalesce((v_wf ->> 'requireReopenReason')::boolean, false)
           and coalesce(current_setting('app.reopen_reason', true), '') = '' then
          raise exception using errcode = 'TFW03', message = 'REOPEN_REASON_REQUIRED';
        end if;
        if auth.uid() is not null and not (app.has_permission(new.workspace_id, 'tasks.reopen')
                                           or app.has_permission(new.workspace_id, 'tasks.complete')) then
          raise exception using errcode = '42501', message = 'FORBIDDEN', detail = 'tasks.reopen';
        end if;
        perform pg_advisory_xact_lock(hashtextextended('tasks:' || new.workspace_id::text, 0));
        if app.limit_of(new.workspace_id, 'maxActiveTasks') is not null
           and (select count(*) from public.tasks where workspace_id = new.workspace_id
                  and deleted_at is null and completed_at is null)
               + 1 > app.limit_of(new.workspace_id, 'maxActiveTasks') then
          perform app_private.raise_limit('ACTIVE_TASK_LIMIT_REACHED',
            app.limit_of(new.workspace_id, 'maxActiveTasks'), null);
        end if;
        new.completed_at := null;
        new.resolution_state := 'none';
        update public.task_resolutions set state = 'superseded'
          where task_id = new.id and state in ('submitted', 'approved', 'changes_requested');
      end if;
      if v_new_cat = 'in_progress' and new.started_at is null then
        new.started_at := now();
      end if;
    end if;
  end if;

  if new.description is distinct from old.description then
    new.description_text := left(coalesce(new.description_text, ''), 200000);
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;
create trigger before_task_update before update on public.tasks
  for each row execute function app_private.before_task_update();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.task_statuses enable row level security;
alter table public.task_priorities enable row level security;
alter table public.task_types enable row level security;
alter table public.workflow_transitions enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.sprints enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_watchers enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.checklist_items enable row level security;
alter table public.comments enable row level security;
alter table public.attachments enable row level security;
alter table public.time_entries enable row level security;
alter table public.task_description_versions enable row level security;
alter table public.task_resolutions enable row level security;

-- Workflow configuration: readable by members, managed by settings administrators.
create policy statuses_read on public.task_statuses for select to authenticated using (app.is_member(workspace_id));
create policy statuses_write on public.task_statuses for all to authenticated
  using (app.has_permission(workspace_id, 'workspace.settings.manage'))
  with check (app.has_permission(workspace_id, 'workspace.settings.manage'));
create policy priorities_read on public.task_priorities for select to authenticated using (app.is_member(workspace_id));
create policy priorities_write on public.task_priorities for all to authenticated
  using (app.has_permission(workspace_id, 'workspace.settings.manage'))
  with check (app.has_permission(workspace_id, 'workspace.settings.manage'));
create policy types_read on public.task_types for select to authenticated using (app.is_member(workspace_id));
create policy types_write on public.task_types for all to authenticated
  using (app.has_permission(workspace_id, 'workspace.settings.manage'))
  with check (app.has_permission(workspace_id, 'workspace.settings.manage'));
create policy transitions_read on public.workflow_transitions for select to authenticated using (app.is_member(workspace_id));
create policy transitions_write on public.workflow_transitions for all to authenticated
  using (app.has_permission(workspace_id, 'workspace.settings.manage'))
  with check (app.has_permission(workspace_id, 'workspace.settings.manage'));

-- Evaluated on the row itself (not via can_read_project) so INSERT ... RETURNING
-- works: the statement cannot see its own new row through a separate lookup.
create policy projects_read on public.projects for select to authenticated using (
  app.is_member(workspace_id) and (
    created_by = auth.uid()
    or exists (select 1 from public.project_members pm where pm.project_id = projects.id and pm.user_id = auth.uid())
    or (not is_private and app.has_permission(workspace_id, 'projects.read'))
    or app.has_permission(workspace_id, 'workspace.settings.manage')
  )
);
create policy projects_insert on public.projects for insert to authenticated
  with check (app.has_permission(workspace_id, 'projects.create') and created_by = auth.uid());
create policy projects_update on public.projects for update to authenticated
  using (app.can_read_project(workspace_id, id) and app.has_permission(workspace_id, 'projects.update'))
  with check (app.has_permission(workspace_id, 'projects.update'));
revoke update on public.projects from authenticated;
grant update (name, description, color, icon, is_private, status, start_date, end_date, updated_at, archived_at)
  on public.projects to authenticated;

create policy project_members_read on public.project_members for select to authenticated
  using (app.can_read_project(workspace_id, project_id));
create policy project_members_write on public.project_members for all to authenticated
  using (app.has_permission(workspace_id, 'projects.members.manage') and app.can_read_project(workspace_id, project_id))
  with check (app.has_permission(workspace_id, 'projects.members.manage') and app.can_read_project(workspace_id, project_id));

create policy sprints_read on public.sprints for select to authenticated
  using (app.can_read_project(workspace_id, project_id));
create policy sprints_write on public.sprints for all to authenticated
  using (app.has_permission(workspace_id, 'sprints.manage') and app.can_read_project(workspace_id, project_id))
  with check (app.has_permission(workspace_id, 'sprints.manage') and app.can_read_project(workspace_id, project_id));

create policy tasks_read on public.tasks for select to authenticated
  using (deleted_at is null and app.can_read_project(workspace_id, project_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (app.has_permission(workspace_id, 'tasks.create') and app.can_read_project(workspace_id, project_id));
create policy tasks_update on public.tasks for update to authenticated
  using (deleted_at is null and app.can_edit_task(workspace_id, id, project_id))
  with check (app.can_edit_task(workspace_id, id, project_id));
revoke update on public.tasks from authenticated;
grant update (title, description, description_text, type_key, status_key, priority_key, start_date, due_date,
              estimate_minutes, story_points, sprint_id, labels, position, parent_task_id, reporter_id)
  on public.tasks to authenticated;
revoke delete on public.tasks from authenticated;

create policy assignees_read on public.task_assignees for select to authenticated using (app.can_read_task(task_id));
create policy assignees_write on public.task_assignees for all to authenticated
  using (app.can_read_task(task_id) and (app.has_permission(workspace_id, 'tasks.assign')
         or (user_id = auth.uid() and app.has_permission(workspace_id, 'tasks.update.assigned'))))
  with check (app.can_read_task(task_id) and (app.has_permission(workspace_id, 'tasks.assign')
         or (user_id = auth.uid() and app.has_permission(workspace_id, 'tasks.update.assigned'))));

create policy watchers_read on public.task_watchers for select to authenticated using (app.can_read_task(task_id));
create policy watchers_self on public.task_watchers for all to authenticated
  using (user_id = auth.uid() and app.can_read_task(task_id))
  with check (user_id = auth.uid() and app.can_read_task(task_id));

create policy dependencies_read on public.task_dependencies for select to authenticated using (app.can_read_task(task_id));
create policy dependencies_write on public.task_dependencies for all to authenticated
  using (app.can_read_task(task_id) and app.can_read_task(depends_on_task_id) and app.has_permission(workspace_id, 'tasks.update'))
  with check (app.can_read_task(task_id) and app.can_read_task(depends_on_task_id) and app.has_permission(workspace_id, 'tasks.update'));

create policy checklist_read on public.checklist_items for select to authenticated using (app.can_read_task(task_id));
create policy checklist_write on public.checklist_items for all to authenticated
  using (app.can_edit_task(workspace_id, task_id, (select project_id from public.tasks where id = task_id)))
  with check (app.can_edit_task(workspace_id, task_id, (select project_id from public.tasks where id = task_id)));

create policy comments_read on public.comments for select to authenticated
  using (deleted_at is null and app.can_read_task(task_id));
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid() and app.can_read_task(task_id) and app.has_permission(workspace_id, 'comments.create'));
create policy comments_update on public.comments for update to authenticated
  using (app.can_read_task(task_id) and (author_id = auth.uid() or app.has_permission(workspace_id, 'comments.moderate')))
  with check (app.can_read_task(task_id));
revoke update on public.comments from authenticated;
grant update (body, body_text, edited_at, deleted_at) on public.comments to authenticated;
revoke delete on public.comments from authenticated;

create policy attachments_read on public.attachments for select to authenticated
  using (deleted_at is null and scan_status <> 'rejected'
         and (task_id is null and app.is_member(workspace_id) or app.can_read_task(task_id)));
revoke insert, update, delete on public.attachments from authenticated;

create policy time_read on public.time_entries for select to authenticated
  using (app.can_read_task(task_id) and (user_id = auth.uid() or app.has_permission(workspace_id, 'time.approve')));
create policy time_write_own on public.time_entries for all to authenticated
  using (user_id = auth.uid() and approved_at is null and app.has_permission(workspace_id, 'time.track'))
  with check (user_id = auth.uid() and approved_at is null and app.can_read_task(task_id)
              and app.has_permission(workspace_id, 'time.track'));

create policy versions_read on public.task_description_versions for select to authenticated using (app.can_read_task(task_id));
revoke insert, update, delete on public.task_description_versions from authenticated;
create policy resolutions_read on public.task_resolutions for select to authenticated using (app.can_read_task(task_id));
revoke insert, update, delete on public.task_resolutions from authenticated;
