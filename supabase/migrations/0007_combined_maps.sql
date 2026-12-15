-- Partner maps and combined maps.
--
-- A partner map is just two people. A combined (group) map is for any number of people, and
-- partner maps can be linked into it: everyone on the combined map then sees the partner map's
-- places, ratings, notes, dishes and photos, live, but read-only. Nothing is copied, and nothing
-- done on the combined map can change the partner map: ratings people add there are stored on
-- the combined map's own copy of the place.

alter table public.maps add column kind text not null default 'partner' check (kind in ('partner', 'group'));

create table public.map_links (
  group_map_id uuid not null references public.maps(id) on delete cascade,
  source_map_id uuid not null references public.maps(id) on delete cascade,
  linked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_map_id, source_map_id),
  check (group_map_id <> source_map_id)
);
create index map_links_source on public.map_links(source_map_id);

-- Can I see this map's data? Yes if I'm on it, or I'm on a combined map it's linked into.
create function public.can_view_map(p_map_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_map_member(p_map_id) or exists (
    select 1 from map_links l join map_members mm on mm.map_id = l.group_map_id
    where l.source_map_id = p_map_id and mm.user_id = auth.uid()
  );
$$;
revoke all on function public.can_view_map(uuid) from public, anon;
grant execute on function public.can_view_map(uuid) to authenticated;

-- Maps, members and names of linked partner maps are visible (read-only) from the combined map.
drop policy "maps_select" on public.maps;
create policy "maps_select" on public.maps for select using (public.can_view_map(id));
drop policy "members_select" on public.map_members;
create policy "members_select" on public.map_members for select using (public.can_view_map(map_id));
drop policy "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select using (
  id = auth.uid() or exists (select 1 from map_members b where b.user_id = profiles.id and public.can_view_map(b.map_id))
);

-- Restaurants, visits, ratings, dishes, photos: viewable via a link, writable only by members.
drop policy "restaurants_all" on public.restaurants;
create policy "restaurants_select" on public.restaurants for select using (public.can_view_map(map_id));
create policy "restaurants_insert" on public.restaurants for insert with check (public.is_map_member(map_id));
create policy "restaurants_update" on public.restaurants for update using (public.is_map_member(map_id)) with check (public.is_map_member(map_id));
create policy "restaurants_delete" on public.restaurants for delete using (public.is_map_member(map_id));

drop policy "visits_select" on public.visits;
create policy "visits_select" on public.visits for select using (public.can_view_map(public.restaurant_map_id(restaurant_id)));

drop policy "ratings_select" on public.ratings;
create policy "ratings_select" on public.ratings for select using (public.can_view_map(public.restaurant_map_id(restaurant_id)));

drop policy "dishes_all" on public.dishes;
create policy "dishes_select" on public.dishes for select using (public.can_view_map(public.visit_map_id(visit_id)));
create policy "dishes_write" on public.dishes for all
  using (public.is_map_member(public.visit_map_id(visit_id))) with check (public.is_map_member(public.visit_map_id(visit_id)));

drop policy "photos_all" on public.photos;
create policy "photos_select" on public.photos for select using (public.can_view_map(public.restaurant_map_id(restaurant_id)));
create policy "photos_write" on public.photos for all
  using (public.is_map_member(public.restaurant_map_id(restaurant_id))) with check (public.is_map_member(public.restaurant_map_id(restaurant_id)));

drop policy "photos_storage_select" on storage.objects;
create policy "photos_storage_select" on storage.objects for select using (
  bucket_id = 'photos' and exists (select 1 from public.maps m where m.id::text = (storage.foldername(objects.name))[1] and public.can_view_map(m.id))
);

-- Links: either side can see them and unlink; linking goes through link_map().
alter table public.map_links enable row level security;
create policy "map_links_select" on public.map_links for select using (public.is_map_member(group_map_id) or public.is_map_member(source_map_id));
create policy "map_links_delete" on public.map_links for delete using (public.is_map_member(group_map_id) or public.is_map_member(source_map_id));
grant select, delete on public.map_links to authenticated;

-- Share a partner map into a combined map. You must be on both.
create function public.link_map(p_group uuid, p_source uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_map_member(p_group) and public.is_map_member(p_source)) then raise exception 'You need to be on both maps'; end if;
  if (select kind from maps where id = p_group) <> 'group' then raise exception 'Partner maps can only be shared into a combined map'; end if;
  if (select kind from maps where id = p_source) <> 'partner' then raise exception 'Only partner maps can be shared into a combined map'; end if;
  insert into map_links (group_map_id, source_map_id, linked_by) values (p_group, p_source, auth.uid()) on conflict do nothing;
end $$;
revoke all on function public.link_map(uuid, uuid) from public, anon;
grant execute on function public.link_map(uuid, uuid) to authenticated;

-- create_map now takes a kind.
drop function public.create_map(text);
create function public.create_map(p_name text default 'Our Food Map', p_kind text default 'partner') returns public.maps
language plpgsql security definer set search_path = public as $$
declare m maps;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into maps (name, created_by, kind)
  values (coalesce(nullif(trim(p_name), ''), 'Our Food Map'), auth.uid(), case when p_kind = 'group' then 'group' else 'partner' end)
  returning * into m;
  insert into map_members (map_id, user_id) values (m.id, auth.uid());
  return m;
end $$;
revoke all on function public.create_map(text, text) from public, anon;
grant execute on function public.create_map(text, text) to authenticated;

-- Partner maps hold two people.
create or replace function public.join_map(p_code text) returns public.maps
language plpgsql security definer set search_path = public as $$
declare m maps;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into m from maps where invite_code = upper(trim(p_code));
  if m.id is null then raise exception 'That invite code was not found'; end if;
  if m.kind = 'partner' and not public.is_map_member(m.id)
     and (select count(*) from map_members where map_id = m.id) >= 2 then
    raise exception 'That partner map already has two people. Ask them for their combined map''s code instead.';
  end if;
  insert into map_members (map_id, user_id) values (m.id, auth.uid()) on conflict do nothing;
  return m;
end $$;

-- Live updates for link changes.
alter publication supabase_realtime add table public.map_links;
