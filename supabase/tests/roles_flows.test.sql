-- Scenario tests: end-to-end duties per role (signup → list → contact → chat → call → sell).
-- The full permission grid lives in roles_matrix.test.sql. Run with: npm run test:db
-- Each check prints "PASS: ..." or raises "FAIL: ...".

\set buyer   '''11111111-1111-1111-1111-111111111111'''
\set seller  '''22222222-2222-2222-2222-222222222222'''
\set broker  '''33333333-3333-3333-3333-333333333333'''
\set seller2 '''44444444-4444-4444-4444-444444444444'''
\set buyer2  '''55555555-5555-5555-5555-555555555555'''
\set hacker  '''66666666-6666-6666-6666-666666666666'''
\set nometa  '''77777777-7777-7777-7777-777777777777'''

-- Seed: users sign up through auth.users exactly like supabase.auth.signUp.
insert into auth.users (id, email, raw_user_meta_data) values
  (:buyer,   'buyer@test.dev',   '{"full_name":"Bea Buyer","role":"buyer"}'),
  (:seller,  'seller@test.dev',  '{"full_name":"Sam Seller","role":"seller"}'),
  (:broker,  'broker@test.dev',  '{"full_name":"Bo Broker","role":"broker"}'),
  (:seller2, 'seller2@test.dev', '{"full_name":"Sid Seller","role":"seller"}'),
  (:buyer2,  'buyer2@test.dev',  '{"full_name":"Ben Buyer","role":"buyer"}'),
  (:hacker,  'hacker@test.dev',  '{"full_name":"Hal Hacker","role":"admin"}'),
  (:nometa,  'nometa@test.dev',  '{}');

-- Fixed listings owned by seller (active + inactive) and broker (active).
insert into public.properties (id, owner_id, title, description, price, area, location, property_type, status) values
  ('aaaaaaaa-0000-0000-0000-000000000001', :seller, 'Seller active plot',   'd', 100, 10, 'Pune',   'land', 'active'),
  ('aaaaaaaa-0000-0000-0000-000000000002', :seller, 'Seller paused plot',   'd', 100, 10, 'Pune',   'land', 'inactive'),
  ('aaaaaaaa-0000-0000-0000-000000000003', :broker, 'Broker client farm',   'd', 900, 5,  'Nashik', 'agricultural', 'active');

-- ── Signup / roles ──────────────────────────────────────────────────────────
do $$ begin
  assert (select role::text from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'buyer',  'FAIL: buyer role';
  assert (select role::text from public.profiles where id = '22222222-2222-2222-2222-222222222222') = 'seller', 'FAIL: seller role';
  assert (select role::text from public.profiles where id = '33333333-3333-3333-3333-333333333333') = 'broker', 'FAIL: broker role';
  raise notice 'PASS: signup stores the chosen buyer / seller / broker role';
end $$;

do $$ begin
  assert (select role::text from public.profiles where id = '66666666-6666-6666-6666-666666666666') = 'buyer', 'FAIL: unknown role "admin" must fall back to buyer';
  assert (select role::text from public.profiles where id = '77777777-7777-7777-7777-777777777777') = 'buyer', 'FAIL: missing role must default to buyer';
  raise notice 'PASS: crafted signup role (admin / missing) falls back to buyer';
end $$;

-- ── Anonymous visitor ───────────────────────────────────────────────────────
set role anon; reset request.jwt.claim.sub;
do $$ begin
  assert (select count(*) from public.properties where id::text like 'aaaaaaaa%') = 2, 'FAIL: anon should see only the 2 active listings';
  raise notice 'PASS: anon can browse active listings only';
end $$;
do $$ begin
  insert into public.properties (owner_id, title, description, price, area, location, property_type)
    values ('22222222-2222-2222-2222-222222222222', 'x', 'd', 1, 1, 'x', 'land');
  raise exception 'FAIL: anon inserted a property';
exception when insufficient_privilege then raise notice 'PASS: anon cannot create listings';
end $$;
do $$ begin
  perform 1 from public.profiles;
  raise exception 'FAIL: anon read profiles';
exception when insufficient_privilege then raise notice 'PASS: anon cannot read profiles';
end $$;
reset role;

-- ── Buyer ───────────────────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  assert (select count(*) from public.properties where id::text like 'aaaaaaaa%') = 2, 'FAIL: buyer should see 2 active listings';
  assert not exists (select 1 from public.properties where status <> 'active'), 'FAIL: buyer saw a paused listing';
  raise notice 'PASS: buyer sees active seller + broker listings, not paused ones';
end $$;
do $$ begin
  insert into public.properties (owner_id, title, description, price, area, location, property_type)
    values ('11111111-1111-1111-1111-111111111111', 'x', 'd', 1, 1, 'x', 'land');
  raise exception 'FAIL: buyer created a listing';
exception when insufficient_privilege then raise notice 'PASS: buyer cannot create a listing';
end $$;
do $$ begin
  -- Edge case 1: buyer tries to sneak a listing in under a seller's id.
  insert into public.properties (owner_id, title, description, price, area, location, property_type)
    values ('22222222-2222-2222-2222-222222222222', 'x', 'd', 1, 1, 'x', 'land');
  raise exception 'FAIL: buyer created a listing as the seller';
exception when insufficient_privilege then raise notice 'PASS: buyer cannot create a listing by spoofing owner_id';
end $$;
do $$ declare n int; begin
  update public.properties set price = 1 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'FAIL: buyer edited a seller listing';
  delete from public.properties where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'FAIL: buyer deleted a seller listing';
  raise notice 'PASS: buyer cannot edit or delete listings';
end $$;
do $$ begin
  -- Edge case 2: buyer tries to promote themselves to seller.
  update public.profiles set role = 'seller' where id = '11111111-1111-1111-1111-111111111111';
  raise exception 'FAIL: buyer changed own role';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'PASS: buyer cannot upgrade own role (%)', sqlerrm;
end $$;
do $$ declare n int; begin
  update public.profiles set full_name = 'Bea B.' where id = '11111111-1111-1111-1111-111111111111';
  get diagnostics n = row_count;
  assert n = 1, 'FAIL: buyer could not edit own name';
  update public.profiles set full_name = 'pwned' where id = '22222222-2222-2222-2222-222222222222';
  get diagnostics n = row_count;
  assert n = 0, 'FAIL: buyer edited another profile';
  raise notice 'PASS: buyer can edit own name only';
end $$;
do $$ begin
  assert not exists (select 1 from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'FAIL: buyer read seller profile without a conversation';
  raise notice 'PASS: buyer cannot see seller profile before contacting them';
end $$;
do $$ begin
  perform public.start_conversation('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002');
  raise exception 'FAIL: conversation started on paused listing';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'PASS: buyer cannot contact owner about a paused listing';
end $$;
do $$ begin
  perform public.start_conversation('55555555-5555-5555-5555-555555555555', 'aaaaaaaa-0000-0000-0000-000000000001');
  raise exception 'FAIL: conversation about a listing without its owner';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'PASS: listing conversations must include the listing owner';
end $$;
do $$ declare c uuid; c2 uuid; begin
  c := public.start_conversation('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001');
  c2 := public.start_conversation('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001');
  assert c = c2, 'FAIL: contacting twice created a duplicate conversation';
  insert into public.messages (conversation_id, sender_id, content) values (c, '11111111-1111-1111-1111-111111111111', 'Is the plot available?');
  assert exists (select 1 from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'FAIL: buyer cannot see seller name after contacting';
  perform set_config('lc.conv', c::text, false);
  raise notice 'PASS: buyer contacts seller about a listing, messages, and sees seller name';
end $$;
do $$ begin
  insert into public.messages (conversation_id, sender_id, content)
    values (current_setting('lc.conv')::uuid, '22222222-2222-2222-2222-222222222222', 'fake reply');
  raise exception 'FAIL: buyer sent a message as the seller';
exception when insufficient_privilege then raise notice 'PASS: buyer cannot send messages as someone else';
end $$;
do $$ begin
  insert into public.property_images (property_id, storage_path, public_url)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'x/y.jpg', 'http://x');
  raise exception 'FAIL: buyer added a photo to a seller listing';
exception when insufficient_privilege then raise notice 'PASS: buyer cannot add photos to listings';
end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('landconnect-property-images', '22222222-2222-2222-2222-222222222222/aaaa/evil.jpg');
  raise exception 'FAIL: buyer uploaded into seller photo folder';
exception when insufficient_privilege then raise notice 'PASS: buyer cannot upload into a seller photo folder';
end $$;
do $$ begin
  insert into public.favorites (user_id, property_id) values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001');
  begin
    insert into public.favorites (user_id, property_id) values ('55555555-5555-5555-5555-555555555555', 'aaaaaaaa-0000-0000-0000-000000000003');
    raise exception 'FAIL: buyer saved a favorite for another user';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: buyer can save favorites for themselves only';
end $$;
do $$ declare call_id uuid; begin
  select id into call_id from public.start_call(current_setting('lc.conv')::uuid, '22222222-2222-2222-2222-222222222222', 'audio');
  perform set_config('lc.call', call_id::text, false);
  raise notice 'PASS: buyer can call the seller inside their conversation';
end $$;
reset role;

-- ── Seller ──────────────────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  insert into public.properties (owner_id, title, description, price, area, location, property_type)
    values ('22222222-2222-2222-2222-222222222222', 'New seller plot', 'd', 500, 2, 'Satara', 'land');
  raise notice 'PASS: seller can create a listing';
end $$;
do $$ begin
  insert into public.properties (owner_id, title, description, price, area, location, property_type)
    values ('33333333-3333-3333-3333-333333333333', 'x', 'd', 1, 1, 'x', 'land');
  raise exception 'FAIL: seller created a listing as the broker';
exception when insufficient_privilege then raise notice 'PASS: seller cannot create listings for someone else';
end $$;
do $$ begin
  assert exists (select 1 from public.properties where id = 'aaaaaaaa-0000-0000-0000-000000000002'), 'FAIL: seller cannot see own paused listing';
  assert (select count(*) from public.properties where owner_id = '22222222-2222-2222-2222-222222222222') = 3, 'FAIL: seller should see all 3 of own listings';
  raise notice 'PASS: seller sees own paused listing in My listings';
end $$;
do $$ declare n int; begin
  update public.properties set price = 1 where id = 'aaaaaaaa-0000-0000-0000-000000000003';
  get diagnostics n = row_count;
  assert n = 0, 'FAIL: seller edited broker listing';
  raise notice 'PASS: seller cannot edit another owner''s listing';
end $$;
do $$ begin
  update public.properties set owner_id = '33333333-3333-3333-3333-333333333333' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  raise exception 'FAIL: seller handed their listing to another owner';
exception when insufficient_privilege then raise notice 'PASS: seller cannot reassign a listing to another owner';
end $$;
do $$ begin
  insert into public.property_images (property_id, storage_path, public_url)
    values ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222/aaaa/1.jpg', 'http://img');
  insert into storage.objects (bucket_id, name) values ('landconnect-property-images', '22222222-2222-2222-2222-222222222222/aaaa/1.jpg');
  raise notice 'PASS: seller can add photos to own listing';
end $$;
do $$ begin
  assert (select count(*) from public.messages where conversation_id = current_setting('lc.conv')::uuid) = 1, 'FAIL: seller cannot read buyer message';
  insert into public.messages (conversation_id, sender_id, content) values (current_setting('lc.conv')::uuid, '22222222-2222-2222-2222-222222222222', 'Yes, still available');
  assert exists (select 1 from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'FAIL: seller cannot see buyer name';
  raise notice 'PASS: seller reads buyer message, replies, and sees buyer name';
end $$;
do $$ begin
  assert exists (select 1 from public.calls where id = current_setting('lc.call')::uuid), 'FAIL: seller cannot see incoming call';
  perform public.transition_call(current_setting('lc.call')::uuid, 'accept');
  perform public.transition_call(current_setting('lc.call')::uuid, 'end');
  raise notice 'PASS: seller receives, accepts and ends the buyer call';
end $$;
do $$ declare n int; begin
  update public.properties set status = 'sold' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 1, 'FAIL: seller could not mark listing sold';
  raise notice 'PASS: seller can mark own listing as sold';
end $$;
do $$ begin
  update public.profiles set role = 'broker' where id = '22222222-2222-2222-2222-222222222222';
  raise exception 'FAIL: seller changed own role';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'PASS: seller cannot change own role';
end $$;
reset role;

-- ── Buyer after the sale ────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  assert not exists (select 1 from public.properties where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'FAIL: sold listing still visible to buyer';
  raise notice 'PASS: sold listing disappears from buyer Discover';
end $$;
reset role;

-- ── Outsider (another buyer) ────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = '55555555-5555-5555-5555-555555555555';
do $$ begin
  assert not exists (select 1 from public.conversations), 'FAIL: outsider sees others'' conversations';
  assert not exists (select 1 from public.messages), 'FAIL: outsider reads others'' messages';
  assert not exists (select 1 from public.calls), 'FAIL: outsider sees others'' calls';
  assert not exists (select 1 from public.favorites), 'FAIL: outsider sees others'' favorites';
  assert (select count(*) from public.profiles) = 1, 'FAIL: outsider sees other profiles';
  raise notice 'PASS: another buyer cannot see private conversations, messages, calls, favorites or profiles';
end $$;
do $$ begin
  insert into public.messages (conversation_id, sender_id, content) values (current_setting('lc.conv')::uuid, '55555555-5555-5555-5555-555555555555', 'hi');
  raise exception 'FAIL: outsider posted into a private conversation';
exception when insufficient_privilege then raise notice 'PASS: another buyer cannot post into a private conversation';
end $$;
do $$ begin
  perform public.start_call(current_setting('lc.conv')::uuid, '22222222-2222-2222-2222-222222222222', 'audio');
  raise exception 'FAIL: outsider started a call in a private conversation';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'PASS: another buyer cannot call into a private conversation';
end $$;
reset role;

-- ── Broker ──────────────────────────────────────────────────────────────────
set role authenticated; set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$ declare n int; begin
  insert into public.properties (owner_id, title, description, price, area, location, property_type)
    values ('33333333-3333-3333-3333-333333333333', 'Client shop', 'd', 700, 3, 'Mumbai', 'commercial');
  update public.properties set status = 'inactive' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
  get diagnostics n = row_count;
  assert n = 1, 'FAIL: broker could not pause own listing';
  raise notice 'PASS: broker can create and manage client listings';
end $$;
do $$ declare c uuid; begin
  -- Broker coordinates with a seller about the seller's listing.
  c := public.start_conversation('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002');
  raise exception 'FAIL: broker contacted owner about a paused listing';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'PASS: broker also cannot open chats on paused listings';
end $$;
do $$ declare c uuid; begin
  c := public.start_conversation('22222222-2222-2222-2222-222222222222', null);
  insert into public.messages (conversation_id, sender_id, content) values (c, '33333333-3333-3333-3333-333333333333', 'I have a buyer for you');
  raise notice 'PASS: broker can message a seller directly';
end $$;
do $$ begin
  assert not exists (select 1 from public.messages where conversation_id = current_setting('lc.conv')::uuid), 'FAIL: broker read buyer-seller chat';
  raise notice 'PASS: broker cannot read other people''s chats';
end $$;
reset role;
