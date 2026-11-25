-- LandConnect messaging: two-person conversations, optional property context, and RLS.
create extension if not exists pgcrypto;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  user_low uuid not null references public.profiles(id) on delete cascade,
  user_high uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  constraint conversations_distinct_users check (user_low <> user_high)
);
create unique index conversations_identity_idx on public.conversations
  (user_low, user_high, coalesce(property_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index conversations_recent_idx on public.conversations(last_message_at desc nulls last, created_at desc);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_participants_user_idx on public.conversation_participants(user_id, conversation_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (length(trim(content)) > 0 and length(content) <= 5000),
  created_at timestamptz not null default now()
);
create index messages_conversation_created_idx on public.messages(conversation_id, created_at asc, id asc);


create or replace function public.is_conversation_participant(target_conversation uuid, target_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from conversation_participants cp where cp.conversation_id = target_conversation and cp.user_id = target_user); $$;

revoke all on function public.is_conversation_participant(uuid, uuid) from public;
grant execute on function public.is_conversation_participant(uuid, uuid) to authenticated;


alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

-- Grants permit authenticated clients to use the tables; RLS remains the authority.
grant select on public.conversations, public.conversation_participants, public.messages to authenticated;
grant insert on public.messages to authenticated;

create policy "Participants read conversations" on public.conversations for select to authenticated
  using (public.is_conversation_participant(id, auth.uid()));
create policy "Participants read participant rows" on public.conversation_participants for select to authenticated
  using (public.is_conversation_participant(conversation_id, auth.uid()));
create policy "Participants read messages" on public.messages for select to authenticated
  using (public.is_conversation_participant(conversation_id, auth.uid()));
create policy "Participants send as self" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_conversation_participant(conversation_id, auth.uid()) and length(trim(content)) > 0 and length(content) <= 5000);

-- Conversation creation is atomic, pair/property-specific, and only available to authenticated users.
create or replace function public.start_conversation(other_user_id uuid, property_id uuid default null)
returns uuid language plpgsql security definer set search_path = public
as $$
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


create or replace function public.touch_conversation_after_message()
returns trigger language plpgsql security definer set search_path = public
as $$ begin update conversations set last_message_at = new.created_at where id = new.conversation_id; return new; end; $$;
create trigger messages_touch_conversation after insert on public.messages for each row execute function public.touch_conversation_after_message();

-- Participant profile names are visible only to users sharing a conversation.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own or chat participant profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from conversation_participants mine
    join conversation_participants theirs on theirs.conversation_id = mine.conversation_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  ));

-- Enable Postgres Changes for messages if it is not already in the publication.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
exception when undefined_object then null; end $$;
