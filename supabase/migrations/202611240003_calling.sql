-- LandConnect calling lifecycle and authorization.
create extension if not exists pgcrypto;

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  call_type text not null check (call_type in ('audio','video')),
  status text not null default 'ringing' check (status in ('ringing','accepted','rejected','cancelled','ended','failed')),
  room_name text not null unique,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  ended_at timestamptz,
  constraint calls_distinct_participants check (caller_id <> receiver_id)
);
create index calls_receiver_status_created_idx on public.calls(receiver_id,status,created_at desc);
create index calls_conversation_created_idx on public.calls(conversation_id,created_at desc);
alter table public.calls enable row level security;
grant select on public.calls to authenticated;
create policy "Call participants can read calls" on public.calls for select to authenticated
  using (caller_id = auth.uid() or receiver_id = auth.uid());

-- All lifecycle mutations are performed through SECURITY DEFINER RPCs, which validate
-- the conversation membership and the caller's role in the call.
create or replace function public.start_call(target_conversation uuid, target_receiver uuid, requested_type text)
returns public.calls language plpgsql security definer set search_path = public
as $$
declare
  actor uuid := auth.uid();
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
  if exists (select 1 from calls c where (c.caller_id = actor or c.receiver_id = actor) and c.status in ('ringing','accepted')) then
    raise exception 'You already have an active call';
  end if;
  room := 'lc-' || gen_random_uuid()::text;
  insert into calls(conversation_id,caller_id,receiver_id,call_type,room_name)
    values(target_conversation,actor,target_receiver,requested_type,room) returning * into result;
  return result;
end;
$$;
revoke all on function public.start_call(uuid,uuid,text) from public;
grant execute on function public.start_call(uuid,uuid,text) to authenticated;

create or replace function public.transition_call(target_call uuid, requested_action text)
returns public.calls language plpgsql security definer set search_path = public
as $$
declare
  actor uuid := auth.uid();
  result public.calls;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  select * into result from calls where id = target_call for update;
  if result.id is null then raise exception 'Call not found'; end if;
  if actor not in (result.caller_id,result.receiver_id) then raise exception 'Not a call participant'; end if;
  if result.status not in ('ringing','accepted') then raise exception 'Call is already terminal'; end if;
  if requested_action = 'accept' then
    if actor <> result.receiver_id or result.status <> 'ringing' then raise exception 'Accept not allowed'; end if;
    update calls set status='accepted', accepted_at=now() where id=target_call returning * into result;
  elsif requested_action = 'reject' then
    if actor <> result.receiver_id or result.status <> 'ringing' then raise exception 'Reject not allowed'; end if;
    update calls set status='rejected', ended_at=now() where id=target_call returning * into result;
  elsif requested_action = 'cancel' then
    if actor <> result.caller_id or result.status <> 'ringing' then raise exception 'Cancel not allowed'; end if;
    update calls set status='cancelled', ended_at=now() where id=target_call returning * into result;
  elsif requested_action = 'end' then
    if result.status <> 'accepted' then raise exception 'End only allowed after acceptance'; end if;
    update calls set status='ended', ended_at=now() where id=target_call returning * into result;
  else
    raise exception 'Unknown call action';
  end if;
  return result;
end;
$$;
revoke all on function public.transition_call(uuid,text) from public;
grant execute on function public.transition_call(uuid,text) to authenticated;

-- Realtime is needed for incoming ringing events and lifecycle updates.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='calls') then
    alter publication supabase_realtime add table public.calls;
  end if;
exception when undefined_object then null; end $$;
