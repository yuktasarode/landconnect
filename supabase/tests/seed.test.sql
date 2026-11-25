-- Checks the demo seed migration: accounts, roles, listings, photos, visibility,
-- and that it is idempotent (scripts/test-db.sh applies it twice before this runs).

do $$ begin
  assert (select count(*) from auth.users where email like 'demo.%@landconnect.dev') = 3, 'FAIL: expected 3 demo accounts';
  assert (select count(*) from auth.identities where provider = 'email' and user_id in (select id from auth.users where email like 'demo.%@landconnect.dev')) = 3, 'FAIL: demo accounts need email identities to log in';
  assert (select role::text from public.profiles where id = 'd0000000-0000-4000-8000-000000000001') = 'buyer',  'FAIL: demo buyer role';
  assert (select role::text from public.profiles where id = 'd0000000-0000-4000-8000-000000000002') = 'seller', 'FAIL: demo seller role';
  assert (select role::text from public.profiles where id = 'd0000000-0000-4000-8000-000000000003') = 'broker', 'FAIL: demo broker role';
  assert (select encrypted_password = extensions.crypt('LandConnect@123', encrypted_password) from auth.users where id = 'd0000000-0000-4000-8000-000000000002'), 'FAIL: demo password hash';
  raise notice 'PASS: 3 demo accounts (buyer, seller, broker) with working password hashes';
end $$;

do $$ begin
  assert (select count(*) from public.properties where id::text like 'e0000000%') = 8, 'FAIL: expected exactly 8 seeded listings (seed must be idempotent)';
  assert (select count(*) from public.property_images where storage_path like 'seed/%') = 10, 'FAIL: expected exactly 10 seeded photos (seed must be idempotent)';
  assert (select count(*) from public.properties where id::text like 'e0000000%' and owner_id = 'd0000000-0000-4000-8000-000000000001') = 0, 'FAIL: buyer must own no listings';
  assert (select count(distinct property_type) from public.properties where id::text like 'e0000000%') >= 3, 'FAIL: seed should cover several property types';
  raise notice 'PASS: 8 listings + 10 photos, owned only by the seller and broker; re-running the seed adds nothing';
end $$;

set role anon; reset request.jwt.claim.sub;
do $$ begin
  assert (select count(*) from public.properties where id::text like 'e0000000%') = 7, 'FAIL: anon should see the 7 active seeded listings';
  assert not exists (select 1 from public.properties where id = 'e0000000-0000-4000-8000-000000000004'), 'FAIL: paused seed listing visible';
  assert (select count(*) from public.property_images where storage_path like 'seed/%') = 9, 'FAIL: anon should see photos of active listings only';
  raise notice 'PASS: Discover shows 7 active demo listings with photos; the paused one and its photo stay hidden';
end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = 'd0000000-0000-4000-8000-000000000002';
do $$ begin
  assert (select count(*) from public.properties where owner_id = auth.uid()) = 4, 'FAIL: demo seller should see all 4 own listings incl. paused';
  raise notice 'PASS: demo seller sees all 4 of their listings, including the paused one';
end $$;
reset role;
