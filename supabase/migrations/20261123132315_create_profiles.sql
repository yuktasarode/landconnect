-- 1. Define the allowed roles
create type public.app_role as enum (
  'buyer',
  'seller',
  'broker'
);

-- 2. Create the profiles table
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.app_role not null default 'buyer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Enable RLS
alter table public.profiles enable row level security;

-- 4. Users can view their own profile
create policy "Users can view own profile"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

-- 5. Users can update their own profile
create policy "Users can update own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- 6. Create profile automatically when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    'buyer'
  );

  return new;
end;
$$;

-- 7. Trigger on Supabase Auth signup
create trigger on_auth_user_created
after insert on auth.users
for each row
execute procedure public.handle_new_user();

-- 8. Protect role from being changed by users
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    raise exception 'You are not allowed to change your role';
  end if;

  return new;
end;
$$;

create trigger protect_profile_role
before update on public.profiles
for each row
execute procedure public.prevent_role_change();