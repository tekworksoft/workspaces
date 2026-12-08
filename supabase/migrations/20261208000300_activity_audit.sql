-- =============================================================================
-- Task activity (append-only, written only by triggers and definer functions)
-- and a hash-chained security audit log.
-- =============================================================================

create table public.task_activities (
  id bigint generated always as identity primary key,
  workspace_id uuid not null,
  task_id uuid not null,
  actor_id uuid references auth.users (id) on delete set null,
  source text not null default 'user' check (source in ('user', 'automation', 'import', 'ai', 'system')),
  action text not null,
  field text,
  old_value jsonb,
  new_value jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, task_id) references public.tasks (workspace_id, id) on delete cascade
);
create index task_activities_task_idx on public.task_activities (task_id, created_at desc);
create index task_activities_workspace_idx on public.task_activities (workspace_id, created_at desc);

create table public.security_audit_logs (
  id bigint generated always as identity primary key,
  workspace_id uuid,
  actor_id uuid,
  action text not null,
  target_type text,
  target_id text,
  ip inet,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  prev_hash text,
  hash text not null
);
create index security_audit_logs_ws_idx on public.security_audit_logs (workspace_id, created_at desc);

create function app_private.log_activity(
  p_workspace_id uuid, p_task_id uuid, p_action text,
  p_field text default null, p_old jsonb default null, p_new jsonb default null,
  p_metadata jsonb default '{}'::jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into public.task_activities (workspace_id, task_id, actor_id, source, action, field, old_value, new_value, metadata)
  values (p_workspace_id, p_task_id, auth.uid(), app.activity_source(), p_action, p_field, p_old, p_new, coalesce(p_metadata, '{}'))
$$;

-- Audit rows are chained: each hash covers the previous hash, so editing or
-- removing a row breaks verification from that point on.
create function app_private.audit_chain() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('security_audit_logs', 0));
  select hash into new.prev_hash from public.security_audit_logs order by id desc limit 1;
  new.created_at := now();
  new.hash := encode(sha256(convert_to(concat_ws('|',
    coalesce(new.prev_hash, ''), coalesce(new.workspace_id::text, ''), coalesce(new.actor_id::text, ''),
    new.action, coalesce(new.target_type, ''), coalesce(new.target_id, ''), new.metadata::text,
    new.created_at::text), 'UTF8')), 'hex');
  return new;
end;
$$;
create trigger audit_chain before insert on public.security_audit_logs
  for each row execute function app_private.audit_chain();

create function app_private.forbid_mutation() returns trigger
language plpgsql as $$
begin
  raise exception using errcode = '42501', message = 'APPEND_ONLY', detail = tg_table_name;
end;
$$;
create trigger audit_append_only before update or delete on public.security_audit_logs
  for each row execute function app_private.forbid_mutation();
create trigger activities_append_only before update on public.task_activities
  for each row execute function app_private.forbid_mutation();

create function app_private.write_audit(
  p_workspace_id uuid, p_action text, p_target_type text, p_target_id text, p_metadata jsonb,
  p_ip inet default null, p_user_agent text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.security_audit_logs (workspace_id, actor_id, action, target_type, target_id, metadata, ip, user_agent)
  values (p_workspace_id, auth.uid(), p_action, p_target_type, p_target_id,
          coalesce(p_metadata, '{}'), p_ip, left(p_user_agent, 500))
$$;
grant execute on function app_private.write_audit(uuid, text, text, text, jsonb, inet, text) to service_role;

create function app_private.verify_audit_chain() returns table (first_broken_id bigint)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_prev text := null;
  v_expected text;
begin
  for r in select * from public.security_audit_logs order by id loop
    v_expected := encode(sha256(convert_to(concat_ws('|',
      coalesce(r.prev_hash, ''), coalesce(r.workspace_id::text, ''), coalesce(r.actor_id::text, ''),
      r.action, coalesce(r.target_type, ''), coalesce(r.target_id, ''), r.metadata::text,
      r.created_at::text), 'UTF8')), 'hex');
    if r.hash <> v_expected or r.prev_hash is distinct from v_prev then
      first_broken_id := r.id;
      return next;
      return;
    end if;
    v_prev := r.hash;
  end loop;
end;
$$;
grant execute on function app_private.verify_audit_chain() to service_role;

-- -----------------------------------------------------------------------------
-- Activity triggers
-- -----------------------------------------------------------------------------
create function app_private.after_task_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.log_activity(new.workspace_id, new.id,
    case when app.activity_source() = 'import' then 'task.imported' else 'task.created' end,
    null, null, jsonb_build_object('title', new.title, 'status', new.status_key));
  if new.parent_task_id is not null then
    perform app_private.log_activity(new.workspace_id, new.parent_task_id, 'task.subtask_created',
      null, null, jsonb_build_object('taskId', new.id, 'title', new.title));
  end if;
  if new.description is not null then
    insert into public.task_description_versions (workspace_id, task_id, content, content_text, author_id)
    values (new.workspace_id, new.id, new.description, new.description_text, auth.uid());
  end if;
  return new;
end;
$$;
create trigger after_task_insert after insert on public.tasks
  for each row execute function app_private.after_task_insert();

create function app_private.after_task_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_last public.task_description_versions;
  v_restored text := nullif(current_setting('app.description_restored_from', true), '');
  v_reason text := nullif(current_setting('app.reopen_reason', true), '');
  v_old_cat text;
  v_new_cat text;
begin
  if new.deleted_at is not null and old.deleted_at is null then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.deleted');
    return new;
  end if;
  if new.title is distinct from old.title then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.title_changed', 'title', to_jsonb(old.title), to_jsonb(new.title));
  end if;
  if new.status_key is distinct from old.status_key then
    v_old_cat := app.status_category(new.workspace_id, old.status_key);
    v_new_cat := app.status_category(new.workspace_id, new.status_key);
    perform app_private.log_activity(new.workspace_id, new.id, 'task.status_changed', 'status',
      to_jsonb(old.status_key), to_jsonb(new.status_key));
    if v_new_cat = 'in_progress' and old.started_at is null then
      perform app_private.log_activity(new.workspace_id, new.id, 'task.work_started');
    end if;
    if v_new_cat = 'done' then
      perform app_private.log_activity(new.workspace_id, new.id, 'task.completed');
    elsif v_old_cat in ('done', 'cancelled') then
      perform app_private.log_activity(new.workspace_id, new.id, 'task.reopened', null, null, null,
        jsonb_build_object('reason', v_reason));
    end if;
  end if;
  if new.priority_key is distinct from old.priority_key then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.priority_changed', 'priority', to_jsonb(old.priority_key), to_jsonb(new.priority_key));
  end if;
  if new.type_key is distinct from old.type_key then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.type_changed', 'type', to_jsonb(old.type_key), to_jsonb(new.type_key));
  end if;
  if new.due_date is distinct from old.due_date then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.due_date_changed', 'dueDate', to_jsonb(old.due_date), to_jsonb(new.due_date));
  end if;
  if new.start_date is distinct from old.start_date then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.start_date_changed', 'startDate', to_jsonb(old.start_date), to_jsonb(new.start_date));
  end if;
  if new.estimate_minutes is distinct from old.estimate_minutes then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.estimate_changed', 'estimateMinutes', to_jsonb(old.estimate_minutes), to_jsonb(new.estimate_minutes));
  end if;
  if new.story_points is distinct from old.story_points then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.story_points_changed', 'storyPoints', to_jsonb(old.story_points), to_jsonb(new.story_points));
  end if;
  if new.sprint_id is distinct from old.sprint_id then
    perform app_private.log_activity(new.workspace_id, new.id, 'task.sprint_changed', 'sprintId', to_jsonb(old.sprint_id), to_jsonb(new.sprint_id));
  end if;

  -- Description history: consecutive edits by the same author within ten minutes
  -- update one version instead of creating a version (and activity) per autosave.
  if new.description is distinct from old.description then
    select * into v_last from public.task_description_versions where task_id = new.id order by created_at desc limit 1;
    if v_restored is null and v_last.id is not null and v_last.author_id = auth.uid()
       and v_last.created_at > now() - interval '10 minutes' then
      update public.task_description_versions
         set content = new.description, content_text = new.description_text, updated_at = now()
       where id = v_last.id;
    else
      insert into public.task_description_versions (workspace_id, task_id, content, content_text, author_id)
      values (new.workspace_id, new.id, new.description, new.description_text, auth.uid());
      perform app_private.log_activity(new.workspace_id, new.id,
        case when v_restored is not null then 'task.description_restored' else 'task.description_changed' end,
        'description', null, null,
        case when v_restored is not null then jsonb_build_object('versionId', v_restored) else '{}'::jsonb end);
    end if;
  end if;
  return new;
end;
$$;
create trigger after_task_update after update on public.tasks
  for each row execute function app_private.after_task_update();

create function app_private.after_assignee_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app_private.log_activity(new.workspace_id, new.task_id, 'task.assignee_added', 'assignee', null, to_jsonb(new.user_id));
    return new;
  end if;
  if exists (select 1 from public.tasks where id = old.task_id) then
    perform app_private.log_activity(old.workspace_id, old.task_id, 'task.assignee_removed', 'assignee', to_jsonb(old.user_id), null);
  end if;
  return old;
end;
$$;
create trigger after_assignee_change after insert or delete on public.task_assignees
  for each row execute function app_private.after_assignee_change();

create function app_private.before_assignee_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.assigned_by := auth.uid();
  new.assigned_at := now();
  return new;
end;
$$;
create trigger before_assignee_insert before insert on public.task_assignees
  for each row execute function app_private.before_assignee_insert();

create function app_private.after_comment_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.log_activity(new.workspace_id, new.task_id, 'task.comment_added', null, null, null,
    jsonb_build_object('commentId', new.id));
  return new;
end;
$$;
create trigger after_comment_insert after insert on public.comments
  for each row execute function app_private.after_comment_insert();

create function app_private.after_checklist_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.checklist_items := coalesce(new, old);
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.tasks where id = old.task_id) then
    return old;
  end if;
  perform app_private.log_activity(r.workspace_id, r.task_id, 'task.checklist_updated', null, null, null,
    jsonb_build_object('op', lower(tg_op), 'item', r.text, 'done', r.is_done));
  return r;
end;
$$;
create trigger after_checklist_change after insert or delete or update of is_done, text on public.checklist_items
  for each row execute function app_private.after_checklist_change();

create function app_private.before_checklist_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  end if;
  if new.is_done and (tg_op = 'INSERT' or not old.is_done) then
    new.done_by := auth.uid();
    new.done_at := now();
  elsif not new.is_done then
    new.done_by := null;
    new.done_at := null;
  end if;
  return new;
end;
$$;
create trigger before_checklist_write before insert or update on public.checklist_items
  for each row execute function app_private.before_checklist_write();

-- -----------------------------------------------------------------------------
-- Resolution workflow
-- -----------------------------------------------------------------------------
create function app.resolve_task(p_task_id uuid, p_payload jsonb, p_has_testing_evidence boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
  v_id uuid;
  v_status text;
begin
  select * into t from public.tasks where id = p_task_id and deleted_at is null for update;
  if not found or not app.can_read_project(t.workspace_id, t.project_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  if not app.has_permission(t.workspace_id, 'tasks.resolve')
     or not (app.is_assignee(t.id) or app.has_permission(t.workspace_id, 'tasks.update')) then
    raise exception using errcode = '42501', message = 'FORBIDDEN', detail = 'tasks.resolve';
  end if;
  if app.status_category(t.workspace_id, t.status_key) in ('done', 'cancelled') then
    raise exception using errcode = 'TFW04', message = 'TASK_CLOSED';
  end if;

  update public.task_resolutions set state = 'superseded'
    where task_id = t.id and state in ('submitted', 'changes_requested', 'approved');
  insert into public.task_resolutions (workspace_id, task_id, submitted_by, summary, root_cause, changes,
                                       testing, remaining_concerns, links, attachment_ids, has_testing_evidence)
  values (t.workspace_id, t.id, auth.uid(), p_payload -> 'summary', p_payload -> 'rootCause', p_payload -> 'changes',
          p_payload -> 'testing', p_payload -> 'remainingConcerns', coalesce(p_payload -> 'links', '[]'),
          coalesce(array(select jsonb_array_elements_text(p_payload -> 'attachmentIds'))::uuid[], '{}'),
          p_has_testing_evidence)
  returning id into v_id;

  perform set_config('app.resolution_change', 'on', true);
  select key into v_status from public.task_statuses where workspace_id = t.workspace_id and key = 'resolved';
  update public.tasks set resolution_state = 'submitted', status_key = coalesce(v_status, status_key) where id = t.id;
  perform set_config('app.resolution_change', '', true);

  perform app_private.log_activity(t.workspace_id, t.id, 'task.resolved', null, null, null,
    jsonb_build_object('resolutionId', v_id, 'hasTestingEvidence', p_has_testing_evidence));
  return v_id;
end;
$$;

create function app.review_resolution(p_task_id uuid, p_decision text, p_comment jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
  r public.task_resolutions;
begin
  select * into t from public.tasks where id = p_task_id and deleted_at is null for update;
  if not found or not app.can_read_project(t.workspace_id, t.project_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app.require_permission(t.workspace_id, 'tasks.approve');
  select * into r from public.task_resolutions where task_id = t.id and state = 'submitted'
    order by created_at desc limit 1 for update;
  if not found then
    raise exception using errcode = 'TFW05', message = 'NO_PENDING_RESOLUTION';
  end if;
  if r.submitted_by = auth.uid() then
    raise exception using errcode = '42501', message = 'SELF_REVIEW_NOT_ALLOWED';
  end if;
  if p_decision not in ('approve', 'request_changes') then
    raise exception using errcode = '22023', message = 'INVALID_DECISION';
  end if;

  update public.task_resolutions
     set state = case when p_decision = 'approve' then 'approved' else 'changes_requested' end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_comment = p_comment
   where id = r.id;
  perform set_config('app.resolution_change', 'on', true);
  update public.tasks
     set resolution_state = case when p_decision = 'approve' then 'approved' else 'changes_requested' end
   where id = t.id;
  perform set_config('app.resolution_change', '', true);
  perform app_private.log_activity(t.workspace_id, t.id,
    case when p_decision = 'approve' then 'task.approved' else 'task.changes_requested' end,
    null, null, null, jsonb_build_object('resolutionId', r.id));
end;
$$;

create function app.reopen_task(p_task_id uuid, p_reason text, p_status_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
  v_target text;
begin
  select * into t from public.tasks where id = p_task_id and deleted_at is null;
  if not found or not app.can_read_project(t.workspace_id, t.project_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  if not (app.has_permission(t.workspace_id, 'tasks.reopen') or app.has_permission(t.workspace_id, 'tasks.complete')) then
    raise exception using errcode = '42501', message = 'FORBIDDEN', detail = 'tasks.reopen';
  end if;
  if app.status_category(t.workspace_id, t.status_key) not in ('done', 'cancelled') then
    raise exception using errcode = 'TFW06', message = 'TASK_NOT_CLOSED';
  end if;
  v_target := coalesce(p_status_key,
    (select key from public.task_statuses where workspace_id = t.workspace_id and key = 'reopened'),
    (select key from public.task_statuses where workspace_id = t.workspace_id and category = 'todo' order by position limit 1));
  if app.status_category(t.workspace_id, v_target) in ('done', 'cancelled') or v_target is null then
    raise exception using errcode = '22023', message = 'INVALID_STATUS';
  end if;
  perform set_config('app.reopen_reason', coalesce(trim(p_reason), ''), true);
  perform set_config('app.resolution_change', 'on', true);
  update public.tasks set status_key = v_target where id = t.id;
  perform set_config('app.resolution_change', '', true);
  perform set_config('app.reopen_reason', '', true);
end;
$$;

-- Soft delete keeps history; the row disappears from every read policy.
create function app.delete_task(p_task_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
begin
  select * into t from public.tasks where id = p_task_id and deleted_at is null;
  if not found or not app.can_read_project(t.workspace_id, t.project_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app.require_permission(t.workspace_id, 'tasks.delete');
  update public.tasks set deleted_at = now() where id = t.id;
end;
$$;

-- Records that a user accepted an AI suggestion. The suggestion's message must be in
-- a conversation on this task that the caller can see.
create function app.record_ai_acceptance(p_task_id uuid, p_message_id uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
begin
  select * into t from public.tasks where id = p_task_id and deleted_at is null;
  if not found or not app.can_edit_task(t.workspace_id, t.id, t.project_id) then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;
  if not exists (
    select 1 from public.ai_messages m join public.ai_conversations c on c.id = m.conversation_id
    where m.id = p_message_id and c.task_id = t.id and c.deleted_at is null
      and (c.owner_id = auth.uid() or c.visibility = 'shared')) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform set_config('app.activity_source', 'ai', true);
  perform app_private.log_activity(t.workspace_id, t.id, 'task.ai_change_accepted', null, null, null,
    jsonb_build_object('kind', p_kind, 'messageId', p_message_id));
  perform set_config('app.activity_source', '', true);
end;
$$;

alter table public.task_activities enable row level security;
alter table public.security_audit_logs enable row level security;

-- Activity respects plan retention (activityRetentionDays; null = unlimited).
create policy activities_read on public.task_activities for select to authenticated using (
  app.can_read_task(task_id)
  and created_at >= now() - make_interval(days => coalesce(app.limit_of(workspace_id, 'activityRetentionDays'), 36500)::int)
);
create policy audit_read on public.security_audit_logs for select to authenticated
  using (workspace_id is not null and app.has_permission(workspace_id, 'audit.read'));

revoke insert, update, delete, truncate on public.task_activities, public.security_audit_logs from authenticated, anon;
