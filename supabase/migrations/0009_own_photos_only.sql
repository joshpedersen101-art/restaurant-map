-- Photos can only be deleted by the person who added them.
drop policy "photos_write" on public.photos;
create policy "photos_insert" on public.photos for insert
  with check (public.is_map_member(public.restaurant_map_id(restaurant_id)) and uploaded_by = auth.uid());
create policy "photos_update" on public.photos for update
  using (public.is_map_member(public.restaurant_map_id(restaurant_id))) with check (public.is_map_member(public.restaurant_map_id(restaurant_id)));
create policy "photos_delete" on public.photos for delete
  using (public.is_map_member(public.restaurant_map_id(restaurant_id)) and uploaded_by = auth.uid());

drop policy "photos_storage_delete" on storage.objects;
create policy "photos_storage_delete" on storage.objects for delete using (
  bucket_id = 'photos' and owner_id = auth.uid()::text
  and exists (select 1 from public.map_members m where m.user_id = auth.uid() and m.map_id::text = (storage.foldername(objects.name))[1])
);
