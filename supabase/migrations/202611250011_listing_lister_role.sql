-- "Listed by Owner" / "Listed by Broker" badge on listings.
-- Buyers cannot read other users' profiles (privacy), so the lister's role is copied onto the
-- listing itself. A trigger sets it from the owner's profile on insert; clients have no column
-- privilege to write it, and roles cannot change after sign-up, so it can't be spoofed.

alter table public.properties add column if not exists listed_by text
  check (listed_by in ('seller', 'broker'));

update public.properties p set listed_by = pr.role
  from public.profiles pr
  where pr.id = p.owner_id and pr.role in ('seller', 'broker') and p.listed_by is null;

create or replace function public.set_property_listed_by()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  select role into new.listed_by from profiles where id = new.owner_id and role in ('seller', 'broker');
  return new;
end;
$$;
revoke all on function public.set_property_listed_by() from public;

drop trigger if exists properties_set_listed_by on public.properties;
create trigger properties_set_listed_by before insert or update of owner_id on public.properties
  for each row execute function public.set_property_listed_by();
