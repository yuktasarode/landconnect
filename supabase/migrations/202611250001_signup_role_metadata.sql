-- Allow users to select their account role during signup only.
-- Subsequent profile role changes remain blocked by the existing trigger.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role text := coalesce(new.raw_user_meta_data ->> 'role', 'buyer');
begin
  if requested_role not in ('buyer', 'seller', 'broker') then
    requested_role := 'buyer';
  end if;

  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    requested_role::public.app_role
  );

  return new;
end;
$$;
