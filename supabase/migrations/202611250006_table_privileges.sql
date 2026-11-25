-- Exact read/write privileges per table and column for the API roles.
-- Privileges decide WHICH operations/columns a role may touch; RLS policies then
-- decide WHICH ROWS. Both must allow an action for it to succeed.
--
--   table                      anon     authenticated
--   profiles                   -        select; update(full_name)            (role is never writable)
--   properties                 select   select; insert(listing fields + owner_id); update(listing fields + status); delete
--   property_images            select   select; insert(property_id, storage_path, public_url, sort_order); delete
--   favorites                  -        select; insert(user_id, property_id); delete
--   conversations              -        select                               (created only via start_conversation())
--   conversation_participants  -        select                               (created only via start_conversation())
--   messages                   -        select; insert(conversation_id, sender_id, content)  (no edit/delete)
--   calls                      -        select                               (changed only via start_call()/transition_call())

revoke all on table
  public.profiles, public.properties, public.property_images, public.favorites,
  public.conversations, public.conversation_participants, public.messages, public.calls
from anon, authenticated;

grant usage on schema public to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

grant select on public.properties to anon, authenticated;
grant insert (owner_id, title, description, price, area, area_unit, location, latitude, longitude, property_type)
  on public.properties to authenticated;
grant update (title, description, price, area, area_unit, location, latitude, longitude, property_type, status)
  on public.properties to authenticated;
grant delete on public.properties to authenticated;

grant select on public.property_images to anon, authenticated;
grant insert (property_id, storage_path, public_url, sort_order) on public.property_images to authenticated;
grant delete on public.property_images to authenticated;

grant select, delete on public.favorites to authenticated;
grant insert (user_id, property_id) on public.favorites to authenticated;

grant select on public.conversations, public.conversation_participants to authenticated;

grant select on public.messages to authenticated;
grant insert (conversation_id, sender_id, content) on public.messages to authenticated;

grant select on public.calls to authenticated;
