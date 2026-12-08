-- -----------------------------------------------------------------------------
-- Changing or deleting an AI conversation.
--
-- A soft delete sets deleted_at, which the SELECT policy hides; PostgreSQL
-- checks updated rows against SELECT policies too, so a direct UPDATE by the
-- owner was refused. This function performs the owner check itself.
-- -----------------------------------------------------------------------------
create function app.update_ai_conversation(p_id uuid, p_visibility text, p_delete boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_visibility is not null and p_visibility not in ('private', 'shared') then
    raise exception using errcode = '22023', message = 'INVALID_VISIBILITY';
  end if;
  update public.ai_conversations
     set visibility = coalesce(p_visibility, visibility),
         deleted_at = case when p_delete then now() else deleted_at end,
         updated_at = now()
   where id = p_id and owner_id = auth.uid() and deleted_at is null
     and app.can_read_task(task_id);
  return found;
end;
$$;

revoke all on function app.update_ai_conversation(uuid, text, boolean) from public;
grant execute on function app.update_ai_conversation(uuid, text, boolean) to authenticated;
