-- start_conversation's `property_id` parameter has the same name as
-- conversations.property_id, so every listing-linked "Contact owner" failed with
-- 'column reference "property_id" is ambiguous'. The parameter name is part of the
-- RPC API, so resolve the conflict in favour of the variable instead of renaming it.
create or replace function public.start_conversation(other_user_id uuid, property_id uuid default null)
returns uuid language plpgsql security definer set search_path = public
as $$
#variable_conflict use_variable
declare
  current_user_id uuid := auth.uid();
  first_user uuid;
  second_user uuid;
  conversation_uuid uuid;
  lock_key bigint;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if other_user_id is null or other_user_id = current_user_id then raise exception 'Invalid conversation participant'; end if;
  if not exists (select 1 from profiles where id = other_user_id) then raise exception 'Participant not found'; end if;
  if property_id is not null then
    if not exists (select 1 from properties where id = property_id and status = 'active') then raise exception 'Property not found or inactive'; end if;
    if not exists (select 1 from properties where id = property_id and owner_id in (current_user_id, other_user_id)) then raise exception 'Conversation participants must include the property owner'; end if;
  end if;
  first_user := least(current_user_id, other_user_id);
  second_user := greatest(current_user_id, other_user_id);
  lock_key := hashtextextended(first_user::text || second_user::text || coalesce(property_id::text, 'general'), 0);
  perform pg_advisory_xact_lock(lock_key);
  select id into conversation_uuid from conversations c where c.user_low = first_user and c.user_high = second_user and c.property_id is not distinct from property_id limit 1;
  if conversation_uuid is null then
    insert into conversations(property_id, created_by, user_low, user_high)
    values (property_id, current_user_id, first_user, second_user) returning id into conversation_uuid;
    insert into conversation_participants(conversation_id, user_id) values (conversation_uuid, first_user), (conversation_uuid, second_user);
  end if;
  return conversation_uuid;
end;
$$;
revoke all on function public.start_conversation(uuid, uuid) from public;
grant execute on function public.start_conversation(uuid, uuid) to authenticated;
