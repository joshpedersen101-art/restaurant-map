-- 0007's photo rule compared the folder to the map's *name* (an unqualified "name" inside the
-- subquery on maps). Compare it to the photo file's path instead.
drop policy "photos_storage_select" on storage.objects;
create policy "photos_storage_select" on storage.objects for select using (
  bucket_id = 'photos' and exists (
    select 1 from public.maps m where m.id::text = (storage.foldername(objects.name))[1] and public.can_view_map(m.id)
  )
);
