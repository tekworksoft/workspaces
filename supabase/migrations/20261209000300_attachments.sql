-- -----------------------------------------------------------------------------
-- Task attachments stored in Supabase Storage.
--
-- Objects live in the private "attachments" bucket under
--   {workspace_id}/{task_id}/{random}/{file name}
-- The browser uploads with the user's session (storage policies below decide
-- who may), then registers the file through app.register_attachment, which
-- reads the real size from storage, enforces the plan's storage limit and logs
-- activity. Storage parts are skipped where the storage schema does not exist
-- (plain PostgreSQL used by the test suite).
-- -----------------------------------------------------------------------------

alter table public.attachments
  add constraint attachments_mime_length check (char_length(mime_type) between 1 and 255);

create function app_private.attachment_task_from_path(p_path text) returns uuid
language plpgsql immutable set search_path = '' as $$
declare
  parts text[] := string_to_array(p_path, '/');
begin
  if array_length(parts, 1) <> 4 then
    return null;
  end if;
  return parts[2]::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

-- Registers an uploaded object as an attachment of a task.
create function app.register_attachment(
  p_task_id uuid, p_path text, p_file_name text, p_mime_type text, p_size_bytes bigint
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks;
  v_size bigint := p_size_bytes;
  v_limit bigint;
  v_used bigint;
  v_id uuid;
begin
  select * into v_task from public.tasks where id = p_task_id and deleted_at is null;
  if not found or not app.can_read_task(p_task_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  perform app.require_permission(v_task.workspace_id, 'attachments.upload');
  if split_part(p_path, '/', 1) <> v_task.workspace_id::text
     or app_private.attachment_task_from_path(p_path) is distinct from p_task_id then
    raise exception using errcode = '22023', message = 'INVALID_ATTACHMENT_PATH';
  end if;

  -- Trust the size recorded by storage, not the one the browser sent.
  if to_regclass('storage.objects') is not null then
    execute $q$select (metadata ->> 'size')::bigint from storage.objects
                where bucket_id = 'attachments' and name = $1$q$
      into v_size using p_path;
    if v_size is null then
      raise exception using errcode = '22023', message = 'ATTACHMENT_NOT_UPLOADED';
    end if;
  end if;

  -- Serialize per workspace so concurrent uploads cannot overshoot the limit.
  perform pg_advisory_xact_lock(hashtextextended('storage:' || v_task.workspace_id::text, 0));
  v_limit := app.limit_of(v_task.workspace_id, 'storageBytes');
  if v_limit is not null then
    select coalesce(sum(size_bytes), 0) into v_used from public.attachments
     where workspace_id = v_task.workspace_id and deleted_at is null;
    if v_used + v_size > v_limit then
      perform app_private.raise_limit('STORAGE_LIMIT_REACHED', v_limit, v_used);
    end if;
  end if;

  insert into public.attachments (workspace_id, task_id, storage_path, file_name, mime_type, size_bytes, uploaded_by)
  values (v_task.workspace_id, p_task_id, p_path, left(p_file_name, 255), left(p_mime_type, 255), v_size, auth.uid())
  returning id into v_id;
  perform app_private.log_activity(v_task.workspace_id, p_task_id, 'task.attachment_added', 'attachment',
    null, to_jsonb(left(p_file_name, 255)), jsonb_build_object('attachmentId', v_id, 'sizeBytes', v_size));
  return v_id;
end;
$$;

-- Soft-deletes an attachment (the uploader, or anyone who can edit tasks) and
-- returns its storage path so the caller can remove the object.
create function app.remove_attachment(p_attachment_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v public.attachments;
begin
  select * into v from public.attachments where id = p_attachment_id and deleted_at is null;
  if not found or v.task_id is null or not app.can_read_task(v.task_id) then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;
  if v.uploaded_by <> auth.uid() and not app.has_permission(v.workspace_id, 'tasks.update') then
    raise exception using errcode = '42501', message = 'FORBIDDEN';
  end if;
  update public.attachments set deleted_at = now() where id = p_attachment_id;
  perform app_private.log_activity(v.workspace_id, v.task_id, 'task.attachment_removed', 'attachment',
    to_jsonb(v.file_name), null, jsonb_build_object('attachmentId', v.id));
  return v.storage_path;
end;
$$;

revoke all on function app.register_attachment(uuid, text, text, text, bigint), app.remove_attachment(uuid) from public;
grant execute on function app.register_attachment(uuid, text, text, text, bigint), app.remove_attachment(uuid) to authenticated;
revoke all on function app_private.attachment_task_from_path(text) from public;

-- Storage bucket and policies (Supabase only).
do $do$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema not present; skipping attachment bucket setup';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit)
  values ('attachments', 'attachments', false, 26214400)
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

  -- Helper used by the policies: may the current user read this object's task?
  execute $f$
    create function app.can_access_attachment_object(p_name text) returns boolean
    language sql stable security definer set search_path = '' as $b$
      select app_private.attachment_task_from_path(p_name) is not null
         and app.can_read_task(app_private.attachment_task_from_path(p_name))
         and exists (select 1 from public.tasks t
                      where t.id = app_private.attachment_task_from_path(p_name)
                        and t.workspace_id::text = split_part(p_name, '/', 1))
    $b$
  $f$;
  execute 'revoke all on function app.can_access_attachment_object(text) from public';
  execute 'grant execute on function app.can_access_attachment_object(text) to authenticated';

  execute $p$
    create policy attachments_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'attachments'
                  and app.can_access_attachment_object(name)
                  and app.has_permission(split_part(name, '/', 1)::uuid, 'attachments.upload'))
  $p$;
  execute $p$
    create policy attachments_download on storage.objects for select to authenticated
      using (bucket_id = 'attachments' and app.can_access_attachment_object(name))
  $p$;
  execute $p$
    create policy attachments_delete on storage.objects for delete to authenticated
      using (bucket_id = 'attachments' and app.can_access_attachment_object(name)
             and (app.has_permission(split_part(name, '/', 1)::uuid, 'tasks.update')
                  or exists (select 1 from public.attachments a
                              where a.storage_path = name and a.uploaded_by = auth.uid())
                  or not exists (select 1 from public.attachments a
                                  where a.storage_path = name and a.deleted_at is null)))
  $p$;
end;
$do$;
