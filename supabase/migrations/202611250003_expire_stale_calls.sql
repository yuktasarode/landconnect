-- Expire stale ringing/accepted calls inside start_call so a crashed client cannot
-- permanently block either participant from starting a new call.
create or replace function public.start_call(target_conversation uuid, target_receiver uuid, requested_type text)
returns public.calls language plpgsql security definer set search_path = public
as $$
declare
  actor uuid := auth.uid();
  first_user uuid;
  second_user uuid;
  result public.calls;
  room text;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if requested_type not in ('audio','video') then raise exception 'Invalid call type'; end if;
  if actor = target_receiver then raise exception 'Cannot call yourself'; end if;
  if not public.is_conversation_participant(target_conversation, actor)
    or not public.is_conversation_participant(target_conversation, target_receiver) then
    raise exception 'Both users must be conversation participants';
  end if;

  -- Lock both users in stable order; every call attempt uses the same ordering.
  first_user := least(actor, target_receiver);
  second_user := greatest(actor, target_receiver);
  perform pg_advisory_xact_lock(hashtextextended(first_user::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(second_user::text, 0));

  -- Expire stale calls (app killed while ringing / mid-call) so they cannot block new calls forever.
  update calls c set status = 'failed', ended_at = now()
    where c.status = 'ringing' and c.created_at < now() - interval '45 seconds'
      and (c.caller_id in (actor, target_receiver) or c.receiver_id in (actor, target_receiver));
  update calls c set status = 'ended', ended_at = now()
    where c.status = 'accepted' and c.accepted_at < now() - interval '3 hours'
      and (c.caller_id in (actor, target_receiver) or c.receiver_id in (actor, target_receiver));

  if exists (select 1 from calls c where (c.caller_id = actor or c.receiver_id = actor) and c.status in ('ringing','accepted'))
    or exists (select 1 from calls c where (c.caller_id = target_receiver or c.receiver_id = target_receiver) and c.status in ('ringing','accepted')) then
    raise exception 'A participant already has an active call';
  end if;
  room := 'lc-' || gen_random_uuid()::text;
  insert into calls(conversation_id,caller_id,receiver_id,call_type,room_name)
    values(target_conversation,actor,target_receiver,requested_type,room) returning * into result;
  return result;
end;
$$;
revoke all on function public.start_call(uuid,uuid,text) from public;
grant execute on function public.start_call(uuid,uuid,text) to authenticated;
