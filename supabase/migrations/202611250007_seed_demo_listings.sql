-- Demo data so Discover isn't empty: three ready-to-use accounts (one per role),
-- listings owned by the seller and the broker, and photos for them.
-- Idempotent: fixed ids + ON CONFLICT DO NOTHING, so re-running changes nothing.
--
-- Demo logins (password for all three: LandConnect@123):
--   demo.buyer@landconnect.dev    buyer
--   demo.seller@landconnect.dev   seller
--   demo.broker@landconnect.dev   broker
-- Remove these accounts before a public launch (delete the users in Auth;
-- their profiles, listings and photos cascade).

create extension if not exists pgcrypto with schema extensions;

do $$
declare
  demo record;
begin
  for demo in
    select * from (values
      ('d0000000-0000-4000-8000-000000000001'::uuid, 'demo.buyer@landconnect.dev',  'Asha Buyer',    'buyer'),
      ('d0000000-0000-4000-8000-000000000002'::uuid, 'demo.seller@landconnect.dev', 'Ravi Seller',   'seller'),
      ('d0000000-0000-4000-8000-000000000003'::uuid, 'demo.broker@landconnect.dev', 'Meera Broker',  'broker')
    ) as t(id, email, full_name, role)
  loop
    -- Signing up through auth.users fires handle_new_user(), which creates the profile with this role.
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', demo.id, 'authenticated', 'authenticated', demo.email,
      extensions.crypt('LandConnect@123', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', demo.full_name, 'role', demo.role),
      now(), now(), '', '', '', ''
    ) on conflict do nothing;

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (
      demo.id, demo.id, demo.id::text, 'email',
      jsonb_build_object('sub', demo.id::text, 'email', demo.email, 'email_verified', true),
      now(), now(), now()
    ) on conflict do nothing;
  end loop;
end $$;

-- Listings (only inserted when the owner's profile exists).
insert into public.properties
  (id, owner_id, title, description, price, area, area_unit, location, latitude, longitude, property_type, status)
select v.* from (values
  ('e0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000002'::uuid,
   '2-acre farmland near Nashik', 'Fertile black-soil plot with borewell and road access, 20 minutes from Nashik city. Clear title, ready for registration.',
   3800000, 2, 'acre', 'Dindori Road, Nashik, Maharashtra', 20.0059, 73.7898, 'agricultural', 'active'),
  ('e0000000-0000-4000-8000-000000000002'::uuid, 'd0000000-0000-4000-8000-000000000002'::uuid,
   'Farmhouse with barn, Lonavala', 'Weekend farmhouse on 1.5 acres with an old barn, fruit trees and a valley view. Electricity and water connected.',
   12500000, 1.5, 'acre', 'Pawna Lake Road, Lonavala, Maharashtra', 18.7481, 73.4072, 'agricultural', 'active'),
  ('e0000000-0000-4000-8000-000000000003'::uuid, 'd0000000-0000-4000-8000-000000000002'::uuid,
   '4BHK villa with pool, Baner', 'Independent villa with private pool, garden and two covered parking spots in a gated community.',
   42000000, 3200, 'sqft', 'Baner, Pune, Maharashtra', 18.5590, 73.7868, 'residential', 'active'),
  ('e0000000-0000-4000-8000-000000000004'::uuid, 'd0000000-0000-4000-8000-000000000002'::uuid,
   'Open plot near Satara', 'NA-approved residential plot on the Satara–Kas road. Paused while documents are updated.',
   1500000, 2400, 'sqft', 'Kas Road, Satara, Maharashtra', null, null, 'land', 'inactive'),
  ('e0000000-0000-4000-8000-000000000005'::uuid, 'd0000000-0000-4000-8000-000000000003'::uuid,
   'Office floor in Bandra Kurla Complex', 'Fully fitted 8,000 sqft office floor, 120 workstations, two meeting rooms. Listed on behalf of a client.',
   210000000, 8000, 'sqft', 'Bandra Kurla Complex, Mumbai, Maharashtra', 19.0660, 72.8679, 'commercial', 'active'),
  ('e0000000-0000-4000-8000-000000000006'::uuid, 'd0000000-0000-4000-8000-000000000003'::uuid,
   'Modern 3BHK bungalow, Whitefield', 'Contemporary bungalow with large glass frontage and mature trees, close to ITPL. Listed on behalf of a client.',
   31000000, 2600, 'sqft', 'Whitefield, Bengaluru, Karnataka', 12.9698, 77.7500, 'residential', 'active'),
  ('e0000000-0000-4000-8000-000000000007'::uuid, 'd0000000-0000-4000-8000-000000000003'::uuid,
   'Apartment block, Thane West', 'Five-storey residential block with 12 flats, sold as a whole. Good rental yield.',
   95000000, 14000, 'sqft', 'Ghodbunder Road, Thane, Maharashtra', 19.2350, 72.9781, 'residential', 'active'),
  ('e0000000-0000-4000-8000-000000000008'::uuid, 'd0000000-0000-4000-8000-000000000003'::uuid,
   'Corner plot for a showroom, Nagpur', 'Commercial corner plot on a main road, suitable for a showroom or clinic. No photos yet.',
   8800000, 3000, 'sqft', 'Wardha Road, Nagpur, Maharashtra', 21.0950, 79.0700, 'commercial', 'active')
) as v(id, owner_id, title, description, price, area, area_unit, location, latitude, longitude, property_type, status)
where exists (select 1 from public.profiles p where p.id = v.owner_id)
on conflict (id) do nothing;

-- Photos (Unsplash, free to use). storage_path is under seed/ so it never clashes with uploads.
insert into public.property_images (property_id, storage_path, public_url, sort_order)
select v.* from (values
  ('e0000000-0000-4000-8000-000000000001'::uuid, 'seed/nashik-farmland/1.jpg',   'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1200&q=80', 0),
  ('e0000000-0000-4000-8000-000000000001'::uuid, 'seed/nashik-farmland/2.jpg',   'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?w=1200&q=80', 1),
  ('e0000000-0000-4000-8000-000000000002'::uuid, 'seed/lonavala-farmhouse/1.jpg', 'https://images.unsplash.com/photo-1500076656116-558758c991c1?w=1200&q=80', 0),
  ('e0000000-0000-4000-8000-000000000003'::uuid, 'seed/baner-villa/1.jpg',       'https://images.unsplash.com/photo-1416331108676-a22ccb276e35?w=1200&q=80', 0),
  ('e0000000-0000-4000-8000-000000000003'::uuid, 'seed/baner-villa/2.jpg',       'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1200&q=80', 1),
  ('e0000000-0000-4000-8000-000000000004'::uuid, 'seed/satara-plot/1.jpg',       'https://images.unsplash.com/photo-1605146769289-440113cc3d00?w=1200&q=80', 0),
  ('e0000000-0000-4000-8000-000000000005'::uuid, 'seed/bkc-office/1.jpg',        'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200&q=80', 0),
  ('e0000000-0000-4000-8000-000000000005'::uuid, 'seed/bkc-office/2.jpg',        'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&q=80', 1),
  ('e0000000-0000-4000-8000-000000000006'::uuid, 'seed/whitefield-bungalow/1.jpg','https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=80', 0),
  ('e0000000-0000-4000-8000-000000000007'::uuid, 'seed/thane-apartments/1.jpg',  'https://images.unsplash.com/photo-1574362848149-11496d93a7c7?w=1200&q=80', 0)
) as v(property_id, storage_path, public_url, sort_order)
where exists (select 1 from public.properties p where p.id = v.property_id)
on conflict (storage_path) do nothing;
