-- New Supabase projects no longer auto-grant table privileges to the API roles,
-- so queries failed with "permission denied for table ..." even though RLS
-- policies exist. Grant the privileges the app uses; RLS remains the authority.

grant usage on schema public to anon, authenticated;

grant select, update on public.profiles to authenticated;

grant select on public.properties to anon, authenticated;
grant insert, update, delete on public.properties to authenticated;

grant select on public.property_images to anon, authenticated;
grant insert, delete on public.property_images to authenticated;

grant select, insert, delete on public.favorites to authenticated;
