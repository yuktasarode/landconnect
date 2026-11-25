-- Messaging + calling simulation against the real migrations: a buyer and a seller chat
-- about a listing and call each other, while a broker and an outsider try to interfere.
-- Every step runs as the acting user (role authenticated + JWT sub), exactly like the app.
-- Run with: npm run test:db
\o /dev/null

\set buyer    '''c1000000-0000-4000-8000-000000000001'''
\set seller   '''c1000000-0000-4000-8000-000000000002'''
\set broker   '''c1000000-0000-4000-8000-000000000003'''
\set outsider '''c1000000-0000-4000-8000-000000000004'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:buyer,    'sim-buyer@test.dev',    '{"full_name":"Sim Buyer","role":"buyer"}'),
  (:seller,   'sim-seller@test.dev',   '{"full_name":"Sim Seller","role":"seller"}'),
  (:broker,   'sim-broker@test.dev',   '{"full_name":"Sim Broker","role":"broker"}'),
  (:outsider, 'sim-outsider@test.dev', '{"full_name":"Sim Outsider","role":"buyer"}');
insert into public.properties (id, owner_id, title, description, price, area, location, property_type) values
  ('c2000000-0000-4000-8000-000000000001', :seller, 'Plot A', 'd', 100, 1, 'x', 'land'),
  ('c2000000-0000-4000-8000-000000000002', :seller, 'Plot B', 'd', 100, 1, 'x', 'land');

-- Small helpers so each step reads like "as <user>: do X".
create schema sim;
grant usage on schema sim to authenticated;
create table sim.state (key text primary key, value text);
grant select, insert, update on sim.state to authenticated;
create function sim.put(k text, v text) returns void language sql as $$
  insert into sim.state values (k, v) on conflict (key) do update set value = excluded.value $$;
create function sim.get(k text) returns uuid language sql stable as $$ select value::uuid from sim.state where key = k $$;
grant execute on all functions in schema sim to authenticated;
-- Asserts that `stmt` fails with an error containing `expected`.
create function sim.expect_error(stmt text, expected text, label text) returns void language plpgsql as $$
begin
  begin execute stmt;
  exception when others then
    if position(expected in sqlerrm) = 0 then raise exception 'FAIL: % — expected "%", got "%"', label, expected, sqlerrm; end if;
    raise notice 'PASS: %', label; return;
  end;
  raise exception 'FAIL: % — expected an error "%", but it succeeded', label, expected;
end $$;
grant execute on function sim.expect_error(text, text, text) to authenticated;

-- ── Messaging ───────────────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001'; -- buyer
do $$ declare c uuid; again uuid; other uuid; begin
  c     := public.start_conversation('c1000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000001');
  again := public.start_conversation('c1000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000001');
  other := public.start_conversation('c1000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000002');
  assert c = again, 'FAIL: tapping Contact owner twice must reuse the conversation';
  assert c <> other, 'FAIL: a different listing must get its own conversation';
  perform sim.put('chat', c::text);
  insert into public.messages (conversation_id, sender_id, content) values (c, auth.uid(), 'Hi, is Plot A available?');
  raise notice 'PASS: buyer opens one chat per listing (reused on repeat) and sends the first message';
end $$;
select sim.expect_error($$insert into public.messages (conversation_id, sender_id, content) values (sim.get('chat'), auth.uid(), '   ')$$, 'violates', 'blank message is rejected');
select sim.expect_error($$insert into public.messages (conversation_id, sender_id, content) values (sim.get('chat'), auth.uid(), repeat('x', 5001))$$, 'violates', 'message over 5000 characters is rejected');
do $$ begin
  insert into public.messages (conversation_id, sender_id, content) values (sim.get('chat'), auth.uid(), repeat('x', 5000));
  raise notice 'PASS: message of exactly 5000 characters is accepted';
end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000002'; -- seller
do $$ declare n int; begin
  select count(*) into n from public.messages where conversation_id = sim.get('chat');
  assert n = 2, 'FAIL: seller should see the buyer''s 2 messages';
  insert into public.messages (conversation_id, sender_id, content) values (sim.get('chat'), auth.uid(), 'Yes! Want to visit Saturday?');
  raise notice 'PASS: seller sees the buyer''s messages and replies';
end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001'; -- buyer
do $$ declare got text[]; last_at timestamptz; latest timestamptz; begin
  insert into public.messages (conversation_id, sender_id, content) values (sim.get('chat'), auth.uid(), 'Saturday works.');
  select array_agg(left(content, 30) order by created_at, id) into got from public.messages where conversation_id = sim.get('chat');
  assert got[1] = 'Hi, is Plot A available?' and got[3] = 'Yes! Want to visit Saturday?' and got[4] = 'Saturday works.', 'FAIL: history order ' || got::text;
  select last_message_at into last_at from public.conversations where id = sim.get('chat');
  select max(created_at) into latest from public.messages where conversation_id = sim.get('chat');
  assert last_at = latest, 'FAIL: conversation last_message_at must follow the newest message (inbox ordering)';
  raise notice 'PASS: both sides read the same history in order, and the inbox timestamp follows the newest message';
end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000004'; -- outsider
do $$ begin
  assert not exists (select 1 from public.messages where conversation_id = sim.get('chat')), 'FAIL: outsider read the chat';
  raise notice 'PASS: an outsider cannot read the chat';
end $$;
select sim.expect_error($$insert into public.messages (conversation_id, sender_id, content) values (sim.get('chat'), auth.uid(), 'spam')$$, 'row-level security', 'an outsider cannot post into the chat');
reset role;

-- ── Calling ─────────────────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000003'; -- broker opens a chat with the seller
do $$ begin perform sim.put('broker_chat', public.start_conversation('c1000000-0000-4000-8000-000000000002', null)::text); end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001'; -- buyer calls seller
do $$ declare c public.calls; begin
  c := public.start_call(sim.get('chat'), 'c1000000-0000-4000-8000-000000000002', 'audio');
  assert c.status = 'ringing' and c.caller_id = auth.uid() and c.room_name like 'lc-%', 'FAIL: new call should be ringing with a room';
  perform sim.put('call1', c.id::text);
  raise notice 'PASS: buyer starts an audio call; it is ringing with a private room name';
end $$;
select sim.expect_error($$select public.transition_call(sim.get('call1'), 'accept')$$, 'Accept not allowed', 'the caller cannot answer their own call');
select sim.expect_error($$select public.transition_call(sim.get('call1'), 'end')$$, 'only allowed after acceptance', 'a call cannot be ended before it is answered');
select sim.expect_error($$select public.start_call(sim.get('chat'), 'c1000000-0000-4000-8000-000000000002', 'video')$$, 'already has an active call', 'the caller cannot start a second call while ringing');
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000004'; -- outsider
select sim.expect_error($$select public.transition_call('$$ || (select value from sim.state where key = 'call1') || $$', 'accept')$$, 'Not a call participant', 'an outsider cannot answer someone else''s call');
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000002'; -- seller
select sim.expect_error($$select public.transition_call(sim.get('call1'), 'cancel')$$, 'Cancel not allowed', 'the receiver cannot cancel (only decline)');
do $$ declare c public.calls; begin
  assert (select status from public.calls where id = sim.get('call1')) = 'ringing', 'FAIL: seller should see the ringing call';
  c := public.transition_call(sim.get('call1'), 'accept');
  assert c.status = 'accepted' and c.accepted_at is not null, 'FAIL: accept';
  raise notice 'PASS: seller sees the incoming call and answers it';
end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000003'; -- broker
select sim.expect_error($$select public.start_call(sim.get('broker_chat'), 'c1000000-0000-4000-8000-000000000002', 'video')$$, 'already has an active call', 'a third person gets "busy" while the seller is on a call');
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000002'; -- seller hangs up
do $$ declare c public.calls; begin
  c := public.transition_call(sim.get('call1'), 'end');
  assert c.status = 'ended' and c.ended_at >= c.accepted_at, 'FAIL: end';
  raise notice 'PASS: either side can hang up; the call is ended with a duration';
end $$;
select sim.expect_error($$select public.transition_call(sim.get('call1'), 'accept')$$, 'already terminal', 'a finished call cannot be reopened');
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000003'; -- broker, now that the line is free
do $$ declare c public.calls; begin
  c := public.start_call(sim.get('broker_chat'), 'c1000000-0000-4000-8000-000000000002', 'video');
  perform sim.put('call2', c.id::text);
  raise notice 'PASS: once the call ends, the seller can be called again';
end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000002'; -- seller declines
do $$ begin
  assert (public.transition_call(sim.get('call2'), 'reject')).status = 'rejected', 'FAIL: decline';
  raise notice 'PASS: the seller declines the broker''s call';
end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001'; -- buyer calls, then hangs up while ringing
do $$ declare c public.calls; begin
  c := public.start_call(sim.get('chat'), 'c1000000-0000-4000-8000-000000000002', 'video');
  assert (public.transition_call(c.id, 'cancel')).status = 'cancelled', 'FAIL: cancel';
  raise notice 'PASS: the caller can cancel while it is still ringing';
end $$;
reset role;

-- Edge case: the app was killed mid-ring / mid-call, leaving calls "active" forever.
insert into public.calls (id, conversation_id, caller_id, receiver_id, call_type, status, room_name, created_at, accepted_at) values
  ('c3000000-0000-4000-8000-000000000001', (select value::uuid from sim.state where key = 'chat'), :seller, :buyer, 'audio', 'ringing',  'lc-stale-ring', now() - interval '2 minutes', null),
  ('c3000000-0000-4000-8000-000000000002', (select value::uuid from sim.state where key = 'broker_chat'), :broker, :seller, 'audio', 'accepted', 'lc-stale-call', now() - interval '4 hours', now() - interval '4 hours');
set role authenticated; set request.jwt.claim.sub = 'c1000000-0000-4000-8000-000000000001';
do $$ declare c public.calls; begin
  c := public.start_call(sim.get('chat'), 'c1000000-0000-4000-8000-000000000002', 'audio');
  assert c.status = 'ringing', 'FAIL: new call after cleanup';
end $$;
reset role;
-- Checked as admin: the buyer is (correctly) not allowed to see the broker↔seller call.
do $$ begin
  assert (select status from public.calls where id = 'c3000000-0000-4000-8000-000000000001') = 'failed', 'FAIL: stale ringing call should expire';
  assert (select status from public.calls where id = 'c3000000-0000-4000-8000-000000000002') = 'ended', 'FAIL: 4-hour-old call should be closed';
  raise notice 'PASS: calls left "active" by a crashed app are expired, so they never block a new call';
end $$;
