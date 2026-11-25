-- LandConnect meeting rooms: a group audio/video room attached to one property.
--
-- Who can be in it:
--   * Host  — the property's owner (a seller or broker; only they can list property).
--   * Guests — people the host invites, and ONLY people who already have a conversation
--     with the host about that same property. Nobody can be pulled into a meeting by
--     someone they have never talked to, and no phone numbers are involved.
-- At most one open room per property; inviting more people reuses it.
-- Media runs on LiveKit; the livekit-token edge function checks membership here.

create extension if not exists pgcrypto;

create table public.meeting_rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  room_name text not null unique,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index meeting_rooms_one_open_per_property_idx on public.meeting_rooms(property_id) where status = 'open';
create index meeting_rooms_host_idx on public.meeting_rooms(host_id, created_at desc);

create table public.meeting_room_members (
  meeting_id uuid not null references public.meeting_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_role text not null check (member_role in ('host','guest')),
  added_at timestamptz not null default now(),
  primary key (meeting_id, user_id)
);
create index meeting_room_members_user_idx on public.meeting_room_members(user_id, meeting_id);

create or replace function public.is_meeting_member(target_meeting uuid, target_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from meeting_room_members m where m.meeting_id = target_meeting and m.user_id = target_user); $$;
revoke all on function public.is_meeting_member(uuid, uuid) from public;
grant execute on function public.is_meeting_member(uuid, uuid) to authenticated;

alter table public.meeting_rooms enable row level security;
alter table public.meeting_room_members enable row level security;

-- Read-only for clients; every change goes through the RPCs below.
revoke all on table public.meeting_rooms, public.meeting_room_members from anon, authenticated;
grant select on public.meeting_rooms, public.meeting_room_members to authenticated;

create policy "Members can read their meeting rooms" on public.meeting_rooms for select to authenticated
  using (public.is_meeting_member(id, auth.uid()));
create policy "Members can see who is in their meeting rooms" on public.meeting_room_members for select to authenticated
  using (public.is_meeting_member(meeting_id, auth.uid()));

-- Opens (or reuses) the property's meeting room and invites people.
-- Each newly invited guest also gets a chat message in their conversation with the host.
create or replace function public.open_meeting_room(target_property uuid, invitee_ids uuid[])
returns public.meeting_rooms language plpgsql security definer set search_path = public
as $$
declare
  actor uuid := auth.uid();
  prop public.properties;
  result public.meeting_rooms;
  invitee uuid;
  convo uuid;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  select * into prop from properties where id = target_property;
  if prop.id is null then raise exception 'Property not found'; end if;
  if prop.owner_id <> actor then raise exception 'Only the listing owner can host a meeting room'; end if;
  if prop.status <> 'active' then raise exception 'Meeting rooms are only available for active listings'; end if;
  if invitee_ids is null or coalesce(array_length(invitee_ids, 1), 0) = 0 then raise exception 'Invite at least one person'; end if;
  if array_length(invitee_ids, 1) > 8 then raise exception 'A meeting room can have at most 8 guests per invite'; end if;

  -- Validate every invitee before changing anything.
  foreach invitee in array invitee_ids loop
    if invitee is null or invitee = actor then raise exception 'Invalid invitee'; end if;
    if not exists (
      select 1 from conversations c
      join conversation_participants a on a.conversation_id = c.id and a.user_id = actor
      join conversation_participants b on b.conversation_id = c.id and b.user_id = invitee
      where c.property_id = target_property
    ) then
      raise exception 'You can only invite people who have messaged you about this property';
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('meeting:' || target_property::text, 0));
  select * into result from meeting_rooms where property_id = target_property and status = 'open' for update;
  if result.id is null then
    insert into meeting_rooms(property_id, host_id, title, room_name)
      values (target_property, actor, prop.title, 'lc-meet-' || gen_random_uuid()::text)
      returning * into result;
    insert into meeting_room_members(meeting_id, user_id, member_role) values (result.id, actor, 'host');
  end if;

  foreach invitee in array invitee_ids loop
    insert into meeting_room_members(meeting_id, user_id, member_role)
      values (result.id, invitee, 'guest')
      on conflict (meeting_id, user_id) do nothing;
    if found then
      select c.id into convo from conversations c
        join conversation_participants a on a.conversation_id = c.id and a.user_id = actor
        join conversation_participants b on b.conversation_id = c.id and b.user_id = invitee
        where c.property_id = target_property limit 1;
      insert into messages(conversation_id, sender_id, content)
        values (convo, actor, '📹 I opened a meeting room for "' || prop.title || '". Tap "Join meeting" at the top of this chat to join.');
    end if;
  end loop;
  return result;
end;
$$;
revoke all on function public.open_meeting_room(uuid, uuid[]) from public;
grant execute on function public.open_meeting_room(uuid, uuid[]) to authenticated;

-- Host ends the meeting for everyone; tokens are no longer issued for it.
create or replace function public.close_meeting_room(target_meeting uuid)
returns public.meeting_rooms language plpgsql security definer set search_path = public
as $$
declare
  actor uuid := auth.uid();
  result public.meeting_rooms;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  select * into result from meeting_rooms where id = target_meeting for update;
  if result.id is null then raise exception 'Meeting room not found'; end if;
  if result.host_id <> actor then raise exception 'Only the host can end the meeting'; end if;
  if result.status = 'open' then
    update meeting_rooms set status = 'closed', closed_at = now() where id = target_meeting returning * into result;
  end if;
  return result;
end;
$$;
revoke all on function public.close_meeting_room(uuid) from public;
grant execute on function public.close_meeting_room(uuid) to authenticated;

-- Realtime lets guests in the room see when the host ends it.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='meeting_rooms') then
    alter publication supabase_realtime add table public.meeting_rooms;
  end if;
exception when undefined_object then null; end $$;

-- People in the same meeting room can see each other's display name (nothing else is exposed:
-- profiles hold no phone numbers, and column privileges are unchanged).
create policy "Meeting co-members can view profiles" on public.profiles for select to authenticated
  using (exists (
    select 1 from public.meeting_room_members mine
    join public.meeting_room_members theirs on theirs.meeting_id = mine.meeting_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  ));
