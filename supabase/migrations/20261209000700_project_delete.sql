-- -----------------------------------------------------------------------------
-- Deleting a project, deliberately: only roles with projects.delete, only an
-- archived project, and only when the caller repeats the project key. Tasks,
-- comments, checklists and activity go with it (foreign keys cascade); the
-- deletion itself is kept in the tamper-evident audit log.
--
-- Uploaded files live in Supabase Storage. The web app removes them first,
-- using the paths from app.project_file_paths, while the tasks still exist and
-- storage policies can still check access.
-- -----------------------------------------------------------------------------

create function app.project_file_paths(p_project_id uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ws uuid;
begin
  select workspace_id into v_ws from public.projects where id = p_project_id;
  if v_ws is null or not app.has_permission(v_ws, 'projects.delete') then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;
  return coalesce((select array_agg(a.storage_path order by a.storage_path)
                     from public.attachments a
                     join public.tasks t on t.id = a.task_id
                    where t.project_id = p_project_id), '{}');
end;
$$;

create function app.delete_project(p_project_id uuid, p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.projects;
  v_tasks bigint;
  v_files bigint;
begin
  select * into v from public.projects where id = p_project_id for update;
  if not found or not app.has_permission(v.workspace_id, 'projects.delete') then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;
  if v.status <> 'archived' then
    raise exception using errcode = '22023', message = 'PROJECT_NOT_ARCHIVED';
  end if;
  if coalesce(p_confirm, '') <> v.key then
    raise exception using errcode = '22023', message = 'CONFIRMATION_MISMATCH';
  end if;
  select count(*) into v_tasks from public.tasks where project_id = p_project_id;
  select count(*) into v_files from public.attachments a
    join public.tasks t on t.id = a.task_id where t.project_id = p_project_id;
  perform app_private.write_audit(v.workspace_id, 'project.deleted', 'project', p_project_id::text,
    jsonb_build_object('name', v.name, 'key', v.key, 'tasks', v_tasks, 'files', v_files));
  delete from public.projects where id = p_project_id;
end;
$$;

revoke all on function app.project_file_paths(uuid) from public;
revoke all on function app.delete_project(uuid, text) from public;
grant execute on function app.project_file_paths(uuid) to authenticated;
grant execute on function app.delete_project(uuid, text) to authenticated;
