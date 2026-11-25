-- Role × table × operation access matrix, run against the real migrations.
-- Every row says what each actor is expected to be able to do; Y = allowed, N = denied.
--
-- Actors:  anon      = not logged in
--          buyer     = buyer who has a chat + call with the seller about listing L1
--          seller    = owns L1 (active, photo I1) and L2 (paused, photo I2)
--          broker    = owns L3 (active)
--          outsider  = another buyer with no chats; has a favourite on L1
-- "Allowed" means: a read returns the row, a write changes >= 1 row, an RPC succeeds.
-- Each check runs in its own rolled-back sub-transaction, so checks never affect each other.

create schema t;
create table t.ids (name text primary key, id uuid);
insert into t.ids values
  ('B',  'a1000000-0000-4000-8000-000000000001'), ('S',  'a1000000-0000-4000-8000-000000000002'),
  ('K',  'a1000000-0000-4000-8000-000000000003'), ('O',  'a1000000-0000-4000-8000-000000000004'),
  ('L1', 'a2000000-0000-4000-8000-000000000001'), ('L2', 'a2000000-0000-4000-8000-000000000002'),
  ('L3', 'a2000000-0000-4000-8000-000000000003'),
  ('I1', 'a3000000-0000-4000-8000-000000000001'), ('I2', 'a3000000-0000-4000-8000-000000000002'),
  ('C',  'a4000000-0000-4000-8000-000000000001'), ('M',  'a5000000-0000-4000-8000-000000000001'),
  ('CL', 'a6000000-0000-4000-8000-000000000001');

-- ── Fixture world ───────────────────────────────────────────────────────────
insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-4000-8000-000000000001', 'm-buyer@test.dev',    '{"full_name":"Matrix Buyer","role":"buyer"}'),
  ('a1000000-0000-4000-8000-000000000002', 'm-seller@test.dev',   '{"full_name":"Matrix Seller","role":"seller"}'),
  ('a1000000-0000-4000-8000-000000000003', 'm-broker@test.dev',   '{"full_name":"Matrix Broker","role":"broker"}'),
  ('a1000000-0000-4000-8000-000000000004', 'm-outsider@test.dev', '{"full_name":"Matrix Outsider","role":"buyer"}');
insert into public.properties (id, owner_id, title, description, price, area, location, property_type, status) values
  ('a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'L1', 'd', 100, 1, 'x', 'land', 'active'),
  ('a2000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002', 'L2', 'd', 100, 1, 'x', 'land', 'inactive'),
  ('a2000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000003', 'L3', 'd', 100, 1, 'x', 'commercial', 'active');
insert into public.property_images (id, property_id, storage_path, public_url) values
  ('a3000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002/L1/1.jpg', 'http://img/1'),
  ('a3000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002/L2/1.jpg', 'http://img/2');
insert into storage.objects (bucket_id, name) values
  ('landconnect-property-images', 'a1000000-0000-4000-8000-000000000002/L1/1.jpg');
insert into public.conversations (id, property_id, created_by, user_low, user_high) values
  ('a4000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002');
insert into public.conversation_participants (conversation_id, user_id) values
  ('a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001'),
  ('a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002');
insert into public.messages (id, conversation_id, sender_id, content) values
  ('a5000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Is it available?');
insert into public.calls (id, conversation_id, caller_id, receiver_id, call_type, status, room_name, ended_at) values
  ('a6000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000002', 'audio', 'ended', 'lc-matrix', now());
insert into public.favorites (user_id, property_id) values
  ('a1000000-0000-4000-8000-000000000004', 'a2000000-0000-4000-8000-000000000001');

-- ── Matrix ──────────────────────────────────────────────────────────────────
-- {me} = acting user (null for anon). {other} = another user who is NOT the actor
-- (the seller, or the buyer when the seller is acting). kind: read | write | rpc.
create table t.matrix (n serial, area text, action text, kind text, stmt text,
                       anon char, buyer char, seller char, broker char, outsider char);
insert into t.matrix (area, action, kind, stmt, anon, buyer, seller, broker, outsider) values
 ('properties', 'read active listing',                 'read',  $q$select 1 from public.properties where id = {L1}$q$,                     'Y','Y','Y','Y','Y'),
 ('properties', 'read paused listing (seller''s)',     'read',  $q$select 1 from public.properties where id = {L2}$q$,                     'N','N','Y','N','N'),
 ('properties', 'create own listing',                  'write', $q$insert into public.properties (owner_id,title,description,price,area,location,property_type) values ({me},'t','d',1,1,'x','land')$q$, 'N','N','Y','Y','N'),
 ('properties', 'create listing as someone else',      'write', $q$insert into public.properties (owner_id,title,description,price,area,location,property_type) values ({other},'t','d',1,1,'x','land')$q$, 'N','N','N','N','N'),
 ('properties', 'create listing already marked sold',  'write', $q$insert into public.properties (owner_id,title,description,price,area,location,property_type,status) values ({me},'t','d',1,1,'x','land','sold')$q$, 'N','N','N','N','N'),
 ('properties', 'edit seller''s listing details',      'write', $q$update public.properties set price = 5 where id = {L1}$q$,              'N','N','Y','N','N'),
 ('properties', 'edit broker''s listing details',      'write', $q$update public.properties set price = 5 where id = {L3}$q$,              'N','N','N','Y','N'),
 ('properties', 'mark seller''s listing sold',         'write', $q$update public.properties set status = 'sold' where id = {L1}$q$,        'N','N','Y','N','N'),
 ('properties', 'reassign seller''s listing owner',    'write', $q$update public.properties set owner_id = {K} where id = {L1}$q$,         'N','N','N','N','N'),
 ('properties', 'rewrite created_at',                  'write', $q$update public.properties set created_at = now() - interval '9 years' where id = {L1}$q$, 'N','N','N','N','N'),
 ('properties', 'delete seller''s listing',            'write', $q$delete from public.properties where id = {L1}$q$,                       'N','N','Y','N','N'),

 ('property_images', 'read photo of active listing',   'read',  $q$select 1 from public.property_images where id = {I1}$q$,                'Y','Y','Y','Y','Y'),
 ('property_images', 'read photo of paused listing',   'read',  $q$select 1 from public.property_images where id = {I2}$q$,                'N','N','Y','N','N'),
 ('property_images', 'add photo to seller''s listing', 'write', $q$insert into public.property_images (property_id,storage_path,public_url) values ({L1},'p/new.jpg','http://x')$q$, 'N','N','Y','N','N'),
 ('property_images', 'edit a photo row',               'write', $q$update public.property_images set public_url = 'http://evil' where id = {I1}$q$, 'N','N','N','N','N'),
 ('property_images', 'delete seller''s photo',         'write', $q$delete from public.property_images where id = {I1}$q$,                  'N','N','Y','N','N'),

 ('storage', 'upload photo to own folder',             'write', $q$insert into storage.objects (bucket_id,name) values ('landconnect-property-images', {me}::text || '/p/1.jpg')$q$, 'N','N','Y','Y','N'),
 ('storage', 'upload photo to seller''s folder',       'write', $q$insert into storage.objects (bucket_id,name) values ('landconnect-property-images', {S}::text || '/p/2.jpg')$q$, 'N','N','Y','N','N'),
 ('storage', 'delete seller''s photo file',            'write', $q$delete from storage.objects where name = {S}::text || '/L1/1.jpg'$q$,  'N','N','Y','N','N'),

 ('profiles', 'read own profile',                      'read',  $q$select 1 from public.profiles where id = {me}$q$,                       'N','Y','Y','Y','Y'),
 ('profiles', 'read seller profile',                   'read',  $q$select 1 from public.profiles where id = {S}$q$,                        'N','Y','Y','N','N'),
 ('profiles', 'read buyer profile',                    'read',  $q$select 1 from public.profiles where id = {B}$q$,                        'N','Y','Y','N','N'),
 ('profiles', 'edit own name',                         'write', $q$update public.profiles set full_name = 'New name' where id = {me}$q$,  'N','Y','Y','Y','Y'),
 ('profiles', 'change own role',                       'write', $q$update public.profiles set role = case when role = 'buyer' then 'seller'::public.app_role else 'buyer'::public.app_role end where id = {me}$q$, 'N','N','N','N','N'),
 ('profiles', 'edit someone else''s name',             'write', $q$update public.profiles set full_name = 'pwned' where id = {other}$q$,  'N','N','N','N','N'),
 ('profiles', 'create a profile row',                  'write', $q$insert into public.profiles (id, full_name) values (gen_random_uuid(), 'x')$q$, 'N','N','N','N','N'),
 ('profiles', 'delete own profile',                    'write', $q$delete from public.profiles where id = {me}$q$,                         'N','N','N','N','N'),

 ('favorites', 'save own favourite',                   'write', $q$insert into public.favorites (user_id, property_id) values ({me}, {L3})$q$, 'N','Y','Y','Y','Y'),
 ('favorites', 'save favourite for someone else',      'write', $q$insert into public.favorites (user_id, property_id) values ({other}, {L3})$q$, 'N','N','N','N','N'),
 ('favorites', 'read outsider''s favourites',          'read',  $q$select 1 from public.favorites where user_id = {O}$q$,                  'N','N','N','N','Y'),
 ('favorites', 'remove outsider''s favourite',         'write', $q$delete from public.favorites where user_id = {O}$q$,                    'N','N','N','N','Y'),

 ('conversations', 'read buyer–seller conversation',   'read',  $q$select 1 from public.conversations where id = {C}$q$,                   'N','Y','Y','N','N'),
 ('conversations', 'read its participants',            'read',  $q$select 1 from public.conversation_participants where conversation_id = {C}$q$, 'N','Y','Y','N','N'),
 ('conversations', 'create conversation row directly', 'write', $q$insert into public.conversations (created_by,user_low,user_high) values ({me},{B},{K})$q$, 'N','N','N','N','N'),
 ('conversations', 'join buyer–seller conversation',   'write', $q$insert into public.conversation_participants (conversation_id,user_id) values ({C},{me})$q$, 'N','N','N','N','N'),
 ('conversations', 'contact owner of active listing',  'rpc',   $q$select public.start_conversation({S}, {L1})$q$,                         'N','Y','N','Y','Y'),
 ('conversations', 'contact owner of paused listing',  'rpc',   $q$select public.start_conversation({S}, {L2})$q$,                         'N','N','N','N','N'),
 ('conversations', 'open listing chat without owner',  'rpc',   $q$select public.start_conversation(case when {me} = {K} then {B} else {K} end, {L1})$q$, 'N','N','Y','N','N'),

 ('messages', 'read buyer–seller messages',            'read',  $q$select 1 from public.messages where conversation_id = {C}$q$,           'N','Y','Y','N','N'),
 ('messages', 'send message in that chat as self',     'write', $q$insert into public.messages (conversation_id,sender_id,content) values ({C},{me},'hi')$q$, 'N','Y','Y','N','N'),
 ('messages', 'send message as someone else',          'write', $q$insert into public.messages (conversation_id,sender_id,content) values ({C},{other},'hi')$q$, 'N','N','N','N','N'),
 ('messages', 'edit a message',                        'write', $q$update public.messages set content = 'edited' where id = {M}$q$,      'N','N','N','N','N'),
 ('messages', 'delete a message',                      'write', $q$delete from public.messages where id = {M}$q$,                         'N','N','N','N','N'),

 ('calls', 'read buyer–seller call',                   'read',  $q$select 1 from public.calls where id = {CL}$q$,                          'N','Y','Y','N','N'),
 ('calls', 'start call in that chat',                  'rpc',   $q$select public.start_call({C}, case when {me} = {S} then {B} else {S} end, 'audio')$q$, 'N','Y','Y','N','N'),
 ('calls', 'insert call row directly',                 'write', $q$insert into public.calls (conversation_id,caller_id,receiver_id,call_type,room_name) values ({C},{me},{S},'audio','x')$q$, 'N','N','N','N','N'),
 ('calls', 'change call status directly',              'write', $q$update public.calls set status = 'accepted' where id = {CL}$q$,       'N','N','N','N','N');

create table t.results (n int, actor text, expected char, actual char, detail text);

create function t.run(n int, actor text, uid uuid, stmt text, kind text, expected char) returns void language plpgsql as $$
declare
  sql text := stmt; r record; cnt bigint; ok boolean := false; detail text := null;
  other uuid := case when uid = 'a1000000-0000-4000-8000-000000000002' then 'a1000000-0000-4000-8000-000000000001'::uuid
                     else 'a1000000-0000-4000-8000-000000000002'::uuid end;
begin
  if expected is null or expected = '-' then return; end if;
  for r in select * from t.ids loop sql := replace(sql, '{' || r.name || '}', quote_literal(r.id) || '::uuid'); end loop;
  sql := replace(sql, '{me}', coalesce(quote_literal(uid) || '::uuid', 'null::uuid'));
  sql := replace(sql, '{other}', quote_literal(other) || '::uuid');
  begin
    perform set_config('role', case when uid is null then 'anon' else 'authenticated' end, true);
    perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
    if kind = 'read' then
      execute 'select count(*) from (' || sql || ') q' into cnt; ok := cnt > 0;
    else
      execute sql; get diagnostics cnt = row_count; ok := cnt > 0;
    end if;
    raise exception using errcode = 'P0001', message = '__rollback__';
  exception when others then
    if sqlerrm <> '__rollback__' then ok := false; detail := sqlerrm; end if;
  end;
  insert into t.results values (n, actor, expected, case when ok then 'Y' else 'N' end, detail);
end $$;

do $$ declare m record; begin
  for m in select * from t.matrix order by n loop
    perform t.run(m.n, 'anon',     null,                                         m.stmt, m.kind, m.anon);
    perform t.run(m.n, 'buyer',    'a1000000-0000-4000-8000-000000000001',       m.stmt, m.kind, m.buyer);
    perform t.run(m.n, 'seller',   'a1000000-0000-4000-8000-000000000002',       m.stmt, m.kind, m.seller);
    perform t.run(m.n, 'broker',   'a1000000-0000-4000-8000-000000000003',       m.stmt, m.kind, m.broker);
    perform t.run(m.n, 'outsider', 'a1000000-0000-4000-8000-000000000004',       m.stmt, m.kind, m.outsider);
  end loop;
end $$;

-- Grid: ✓ = allowed, · = denied, ✗ = differs from the expectation (shown as got/expected).
\pset footer off
select m.area, m.action,
  max(case r.actor when 'anon'     then case when r.actual = r.expected then (case r.actual when 'Y' then '✓' else '·' end) else '✗ ' || r.actual || '/' || r.expected end end) as anon,
  max(case r.actor when 'buyer'    then case when r.actual = r.expected then (case r.actual when 'Y' then '✓' else '·' end) else '✗ ' || r.actual || '/' || r.expected end end) as buyer,
  max(case r.actor when 'seller'   then case when r.actual = r.expected then (case r.actual when 'Y' then '✓' else '·' end) else '✗ ' || r.actual || '/' || r.expected end end) as seller,
  max(case r.actor when 'broker'   then case when r.actual = r.expected then (case r.actual when 'Y' then '✓' else '·' end) else '✗ ' || r.actual || '/' || r.expected end end) as broker,
  max(case r.actor when 'outsider' then case when r.actual = r.expected then (case r.actual when 'Y' then '✓' else '·' end) else '✗ ' || r.actual || '/' || r.expected end end) as outsider
from t.matrix m join t.results r using (n)
group by m.n, m.area, m.action order by m.n;

select r.actor, m.area, m.action, r.expected, r.actual, r.detail
from t.results r join t.matrix m using (n) where r.actual <> r.expected order by m.n;

do $$ declare bad int; total int; begin
  select count(*) filter (where actual <> expected), count(*) into bad, total from t.results;
  if bad > 0 then raise exception 'FAIL: % of % access checks did not match the matrix', bad, total; end if;
  raise notice 'PASS: all % role × table access checks match the matrix', total;
end $$;
