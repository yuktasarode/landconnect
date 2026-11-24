-- LandConnect marketplace tables, access policies, and image storage.
create extension if not exists pgcrypto;


create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  description text not null,
  price numeric(14,2) not null check (price > 0),
  area numeric(14,2) not null check (area > 0),
  area_unit text not null default 'sqft' check (area_unit in ('sqft', 'sqm', 'acre')),
  location text not null,
  latitude double precision,
  longitude double precision,
  property_type text not null check (property_type in ('land', 'residential', 'commercial', 'agricultural', 'other')),
  status text not null default 'active' check (status in ('active', 'sold', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists properties_status_created_idx on public.properties(status, created_at desc);
create index if not exists properties_owner_idx on public.properties(owner_id);
create index if not exists properties_type_idx on public.properties(property_type);

create table if not exists public.property_images (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  storage_path text not null unique,
  public_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists property_images_property_idx on public.property_images(property_id, sort_order);

create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, property_id)
);


create or replace function public.set_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists properties_updated_at on public.properties;
create trigger properties_updated_at before update on public.properties for each row execute function public.set_updated_at();


alter table public.properties enable row level security;
alter table public.property_images enable row level security;
alter table public.favorites enable row level security;

drop policy if exists "Active properties are public and owners can see all" on public.properties;
create policy "Active properties are public and owners can see all" on public.properties for select using (status = 'active' or owner_id = auth.uid());
drop policy if exists "Eligible users create their own properties" on public.properties;
create policy "Eligible users create their own properties" on public.properties for insert with check (owner_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('seller', 'broker')));
drop policy if exists "Owners update properties" on public.properties;
create policy "Owners update properties" on public.properties for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "Owners delete properties" on public.properties;
create policy "Owners delete properties" on public.properties for delete using (owner_id = auth.uid());

drop policy if exists "Images visible for public or owner listings" on public.property_images;
create policy "Images visible for public or owner listings" on public.property_images for select using (exists (select 1 from public.properties p where p.id = property_id and (p.status = 'active' or p.owner_id = auth.uid())));
drop policy if exists "Owners add property images" on public.property_images;
create policy "Owners add property images" on public.property_images for insert with check (exists (select 1 from public.properties p where p.id = property_id and p.owner_id = auth.uid()));
drop policy if exists "Owners delete property images" on public.property_images;
create policy "Owners delete property images" on public.property_images for delete using (exists (select 1 from public.properties p where p.id = property_id and p.owner_id = auth.uid()));

drop policy if exists "Users manage own favorites" on public.favorites;
create policy "Users manage own favorites" on public.favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());


insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('landconnect-property-images', 'landconnect-property-images', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read property photos" on storage.objects;
create policy "Public read property photos" on storage.objects for select using (bucket_id = 'landconnect-property-images');
drop policy if exists "Owners upload property photos" on storage.objects;
create policy "Owners upload property photos" on storage.objects for insert with check (bucket_id = 'landconnect-property-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Owners remove property photos" on storage.objects;
create policy "Owners remove property photos" on storage.objects for delete using (bucket_id = 'landconnect-property-images' and (storage.foldername(name))[1] = auth.uid()::text);
