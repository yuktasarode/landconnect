-- Only sellers and brokers can upload listing photos (buyers could previously
-- upload files into their own folder even though they can never attach them).
drop policy if exists "Owners upload property photos" on storage.objects;
create policy "Owners upload property photos" on storage.objects for insert
with check (
  bucket_id = 'landconnect-property-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('seller', 'broker'))
);
