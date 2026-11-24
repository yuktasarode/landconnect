# LandConnect Marketplace

## Database setup

Apply `migrations/202611240001_marketplace.sql` to the Supabase project (Supabase CLI migration workflow or SQL Editor). It creates:

- `properties` and `property_images`
- `favorites` (schema and owner-only access; UI is not included yet)
- row-level security policies
- the public `landconnect-property-images` storage bucket and its upload/delete policies

The migration assumes the existing `public.profiles` table has `id` and `role`, with role values `buyer`, `seller`, and `broker`. It does not change authentication or profile-role assignment.


## Roles

Only profiles with `seller` or `broker` roles can create listings. Buyers can view active listings but cannot create them. Existing profile role protections are intentionally not changed; use the project's approved role-administration process when testing seller/broker accounts.


## Tests

Run `npm test` and `npm run typecheck` after installing dependencies. Marketplace validation tests cover required fields and positive numeric values. Supabase RLS and Storage policies should also be verified against a Supabase test project before deployment.


## Current scope / limitations

- Listing search is title/location text filtering; no geocoding or map view is included.
- Photos are uploaded to Supabase Storage and associated with a listing. The UI allows adding photos during create/edit, but existing photos cannot yet be removed from the edit form.
- Favorites table and policies are prepared, but the favorites UI is not included.
- Messaging, contact exchange, and calls are not included in this marketplace patch.
