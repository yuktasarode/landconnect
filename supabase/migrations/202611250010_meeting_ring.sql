-- Ring invited guests when a meeting starts, like an incoming call.
-- A guest's phone listens (Supabase Realtime) for changes to their own meeting_room_members row;
-- a fresh `last_rung_at` opens the full-screen "Incoming meeting" screen with Join / Decline.
--   * New invitees ring immediately (the column defaults to now() on insert).
--   * The host rings everyone again with ring_meeting() — done automatically when the host joins,
--     and from the "Ring again" button inside the room.

alter table public.meeting_room_members add column if not exists last_rung_at timestamptz default now();

create or replace function public.ring_meeting(target_meeting uuid)
returns integer language plpgsql security definer set search_path = public
as $$
declare
  actor uuid := auth.uid();
  room public.meeting_rooms;
  rung integer;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  select * into room from meeting_rooms where id = target_meeting;
  if room.id is null then raise exception 'Meeting room not found'; end if;
  if room.host_id <> actor then raise exception 'Only the host can ring guests'; end if;
  if room.status <> 'open' then raise exception 'This meeting has ended'; end if;
  update meeting_room_members set last_rung_at = now()
    where meeting_id = target_meeting and member_role = 'guest';
  get diagnostics rung = row_count;
  return rung;
end;
$$;
revoke all on function public.ring_meeting(uuid) from public;
grant execute on function public.ring_meeting(uuid) to authenticated;

-- Realtime delivers member-row changes only to users allowed to read them (RLS).
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='meeting_room_members') then
    alter publication supabase_realtime add table public.meeting_room_members;
  end if;
exception when undefined_object then null; end $$;
