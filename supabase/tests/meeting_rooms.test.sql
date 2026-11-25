-- Meeting rooms against the real migrations: a seller hosts a property meeting with the buyer
-- and broker who messaged them about it, while an outsider and a stranger try to get in.
-- Run with: npm run test:db
\o /dev/null

\set buyer    '''d1000000-0000-4000-8000-000000000001'''
\set seller   '''d1000000-0000-4000-8000-000000000002'''
\set broker   '''d1000000-0000-4000-8000-000000000003'''
\set outsider '''d1000000-0000-4000-8000-000000000004'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:buyer,    'meet-buyer@test.dev',    '{"full_name":"Meet Buyer","role":"buyer"}'),
  (:seller,   'meet-seller@test.dev',   '{"full_name":"Meet Seller","role":"seller"}'),
  (:broker,   'meet-broker@test.dev',   '{"full_name":"Meet Broker","role":"broker"}'),
  (:outsider, 'meet-outsider@test.dev', '{"full_name":"Meet Outsider","role":"buyer"}');
insert into public.properties (id, owner_id, title, description, price, area, location, property_type) values
  ('d2000000-0000-4000-8000-000000000001', :seller, 'Farm Plot', 'd', 100, 1, 'x', 'land'),
  ('d2000000-0000-4000-8000-000000000002', :seller, 'Other Plot', 'd', 100, 1, 'x', 'land');

create schema sim;
grant usage on schema sim to authenticated;
create table sim.state (key text primary key, value text);
grant select, insert, update on sim.state to authenticated;
create function sim.put(k text, v text) returns void language sql as $$
  insert into sim.state values (k, v) on conflict (key) do update set value = excluded.value $$;
create function sim.get(k text) returns uuid language sql stable as $$ select value::uuid from sim.state where key = k $$;
create function sim.expect_error(stmt text, expected text, label text) returns void language plpgsql as $$
begin
  begin execute stmt;
  exception when others then
    if position(expected in sqlerrm) = 0 then raise exception 'FAIL: % — expected "%", got "%"', label, expected, sqlerrm; end if;
    raise notice 'PASS: %', label; return;
  end;
  raise exception 'FAIL: % — expected an error "%", but it succeeded', label, expected;
end $$;
grant execute on all functions in schema sim to authenticated;

-- Buyer and broker message the seller about Farm Plot; outsider only asks about Other Plot.
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select sim.put('buyer_chat', public.start_conversation('d1000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000001')::text);
reset role;
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000003';
select sim.put('broker_chat', public.start_conversation('d1000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000001')::text);
reset role;
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000004';
select sim.put('outsider_chat', public.start_conversation('d1000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000002')::text);
reset role;

-- ── Who can host / be invited ───────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001'; -- buyer
select sim.expect_error($$select public.open_meeting_room('d2000000-0000-4000-8000-000000000001', array['d1000000-0000-4000-8000-000000000003'::uuid])$$, 'Only the listing owner', 'a buyer cannot host a meeting for someone else''s listing');
reset role;

set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000002'; -- seller
select sim.expect_error($$select public.open_meeting_room('d2000000-0000-4000-8000-000000000001', array[]::uuid[])$$, 'Invite at least one', 'a meeting needs at least one invitee');
select sim.expect_error($$select public.open_meeting_room('d2000000-0000-4000-8000-000000000001', array['d1000000-0000-4000-8000-000000000004'::uuid])$$, 'only invite people who have messaged you about this property', 'cannot invite someone who only chatted about a different listing');
select sim.expect_error($$insert into public.meeting_rooms (property_id, host_id, title, room_name) values ('d2000000-0000-4000-8000-000000000001', auth.uid(), 't', 'r')$$, 'permission denied', 'meeting rooms cannot be written directly, only through the RPC');
do $$ declare m public.meeting_rooms; again public.meeting_rooms; n int; msgs int; begin
  m := public.open_meeting_room('d2000000-0000-4000-8000-000000000001', array['d1000000-0000-4000-8000-000000000001'::uuid]);
  assert m.status = 'open' and m.host_id = auth.uid(), 'FAIL: meeting should be open and hosted by the seller';
  again := public.open_meeting_room('d2000000-0000-4000-8000-000000000001', array['d1000000-0000-4000-8000-000000000001'::uuid, 'd1000000-0000-4000-8000-000000000003'::uuid]);
  assert again.id = m.id, 'FAIL: inviting more people must reuse the open room';
  select count(*) into n from public.meeting_room_members where meeting_id = m.id;
  assert n = 3, 'FAIL: expected host + buyer + broker, got ' || n;
  select count(*) into msgs from public.messages where content like '📹 I opened a meeting room%';
  assert msgs = 2, 'FAIL: each guest should get exactly one invite message, got ' || msgs;
  perform sim.put('meeting', m.id::text);
  raise notice 'PASS: seller opens one room per property, re-inviting reuses it, and each guest gets one chat invite';
end $$;
reset role;

-- ── Visibility ──────────────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001'; -- buyer
do $$ declare n int; names int; begin
  select count(*) into n from public.meeting_rooms where id = sim.get('meeting');
  assert n = 1, 'FAIL: invited buyer must see the meeting';
  select count(*) into names from public.profiles where id = 'd1000000-0000-4000-8000-000000000003';
  assert names = 1, 'FAIL: buyer should see the broker''s name as a co-member';
  raise notice 'PASS: an invited buyer sees the meeting and the other members'' names';
end $$;
select sim.expect_error($$select public.close_meeting_room(sim.get('meeting'))$$, 'Only the host', 'a guest cannot end the meeting for everyone');
reset role;

set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000004'; -- outsider
do $$ declare n int; members int; begin
  select count(*) into n from public.meeting_rooms;
  select count(*) into members from public.meeting_room_members;
  assert n = 0 and members = 0, 'FAIL: an uninvited user must not see any meeting rooms or members';
  raise notice 'PASS: an uninvited user cannot see meeting rooms or who is in them';
end $$;
reset role;

-- ── Ending ──────────────────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000002'; -- seller
do $$ declare m public.meeting_rooms; fresh public.meeting_rooms; begin
  m := public.close_meeting_room(sim.get('meeting'));
  assert m.status = 'closed' and m.closed_at is not null, 'FAIL: host should be able to end the meeting';
  fresh := public.open_meeting_room('d2000000-0000-4000-8000-000000000001', array['d1000000-0000-4000-8000-000000000001'::uuid]);
  assert fresh.id <> m.id and fresh.status = 'open', 'FAIL: after ending, a new meeting should get a new room';
  raise notice 'PASS: the host ends the meeting, and the next meeting gets a fresh room';
end $$;
reset role;

-- ── Ringing ─────────────────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001'; -- buyer (guest)
select sim.expect_error($$select public.ring_meeting((select id from public.meeting_rooms where status = 'open'))$$, 'Only the host', 'a guest cannot ring the other guests');
reset role;
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000002'; -- seller (host)
do $$ declare m uuid; before timestamptz; n int; after timestamptz; begin
  select id into m from public.meeting_rooms where status = 'open';
  select last_rung_at into before from public.meeting_room_members where meeting_id = m and member_role = 'guest';
  assert before is not null, 'FAIL: a new invite should ring immediately (last_rung_at set on insert)';
  perform pg_sleep(0.01);
  n := public.ring_meeting(m);
  select last_rung_at into after from public.meeting_room_members where meeting_id = m and member_role = 'guest';
  assert n = 1 and after > before, 'FAIL: ring_meeting should re-ring the 1 guest';
  raise notice 'PASS: new invitees ring immediately and the host can ring guests again';
end $$;
reset role;

-- ── "Listed by" badge ───────────────────────────────────────────────────────
reset role;
do $$ begin
  assert (select listed_by from public.properties where id = 'd2000000-0000-4000-8000-000000000001') = 'seller', 'FAIL: seller listing should be marked listed_by seller';
  raise notice 'PASS: a seller''s listing is marked "Listed by Owner" automatically';
end $$;
set role authenticated; set request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000003'; -- broker
do $$ declare got text; begin
  insert into public.properties (owner_id, title, description, price, area, location, property_type)
    values (auth.uid(), 'Broker Plot', 'd', 100, 1, 'x', 'land');
  select listed_by into got from public.properties where title = 'Broker Plot';
  assert got = 'broker', 'FAIL: broker listing should be marked listed_by broker, got ' || coalesce(got, 'null');
  raise notice 'PASS: a broker''s new listing is marked "Listed by Broker" automatically';
end $$;
select sim.expect_error($$insert into public.properties (owner_id, title, description, price, area, location, property_type, listed_by) values (auth.uid(), 'Fake', 'd', 1, 1, 'x', 'land', 'seller')$$, 'permission denied', 'the app cannot set or fake the "listed by" badge');
reset role;
