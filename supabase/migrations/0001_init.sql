-- ============================================================================
-- Our Food Map — database setup
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- It is safe to run once on a brand-new project.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row per person (created automatically when someone signs in the first time).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

-- A shared map. You and your partner are both members of the same map.
create table public.maps (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our Food Map',
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8)),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.map_members (
  map_id uuid not null references public.maps (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (map_id, user_id)
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps (id) on delete cascade,
  google_place_id text,
  name text not null check (length(name) between 1 and 200),
  address text,
  city text,
  region text,
  country text,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  cuisine text,
  tags text[] not null default '{}',
  price_level smallint check (price_level between 0 and 4),
  phone text,
  website text,
  is_favorite boolean not null default false,
  status text not null default 'visited' check (status in ('visited', 'want_to_try')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (map_id, google_place_id)
);
create index restaurants_map_id_idx on public.restaurants (map_id);

-- Each person rates each visit separately.
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  visit_date date not null default current_date,
  overall_rating numeric(3,1) not null check (overall_rating between 1 and 10 and overall_rating * 2 = floor(overall_rating * 2)),
  food_rating smallint check (food_rating between 1 and 5),
  service_rating smallint check (service_rating between 1 and 5),
  atmosphere_rating smallint check (atmosphere_rating between 1 and 5),
  value_rating smallint check (value_rating between 1 and 5),
  notes text,
  created_at timestamptz not null default now()
);
create index visits_restaurant_id_idx on public.visits (restaurant_id);

create table public.dishes (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id) on delete cascade,
  name text not null,
  rating numeric(3,1) check (rating between 1 and 10),
  would_order_again boolean,
  created_at timestamptz not null default now()
);
create index dishes_visit_id_idx on public.dishes (visit_id);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  visit_id uuid references public.visits (id) on delete set null,
  storage_path text not null,
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index photos_restaurant_id_idx on public.photos (restaurant_id);

-- Keep restaurants.updated_at current.
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
create trigger restaurants_touch before update on public.restaurants
  for each row execute function public.touch_updated_at();

-- Create a profile automatically for every new login.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(split_part(new.email, '@', 1), 'Me'))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Helper functions used by the security rules
-- ---------------------------------------------------------------------------

create function public.is_map_member(p_map_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from map_members where map_id = p_map_id and user_id = auth.uid());
$$;

create function public.restaurant_map_id(p_restaurant_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select map_id from restaurants where id = p_restaurant_id;
$$;

create function public.visit_map_id(p_visit_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select r.map_id from visits v join restaurants r on r.id = v.restaurant_id where v.id = p_visit_id;
$$;

-- Create a new shared map and join it.
create function public.create_map(p_name text default 'Our Food Map') returns public.maps
language plpgsql security definer set search_path = public as $$
declare m maps;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into maps (name, created_by) values (coalesce(nullif(trim(p_name), ''), 'Our Food Map'), auth.uid()) returning * into m;
  insert into map_members (map_id, user_id) values (m.id, auth.uid());
  return m;
end $$;

-- Join your partner's map using their invite code.
create function public.join_map(p_code text) returns public.maps
language plpgsql security definer set search_path = public as $$
declare m maps;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into m from maps where invite_code = upper(trim(p_code));
  if m.id is null then raise exception 'That invite code was not found'; end if;
  insert into map_members (map_id, user_id) values (m.id, auth.uid()) on conflict do nothing;
  return m;
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security: you can only see and change maps you are a member of.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.maps enable row level security;
alter table public.map_members enable row level security;
alter table public.restaurants enable row level security;
alter table public.visits enable row level security;
alter table public.dishes enable row level security;
alter table public.photos enable row level security;

-- Profiles: see yourself and people who share a map with you; edit only yourself.
create policy "profiles_select" on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from map_members a join map_members b on a.map_id = b.map_id
    where a.user_id = auth.uid() and b.user_id = profiles.id
  )
);
create policy "profiles_update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- Maps: members can see and rename. Creating/joining happens through the functions above.
create policy "maps_select" on public.maps for select using (public.is_map_member(id));
create policy "maps_update" on public.maps for update using (public.is_map_member(id)) with check (public.is_map_member(id));

create policy "members_select" on public.map_members for select using (public.is_map_member(map_id));
create policy "members_leave" on public.map_members for delete using (user_id = auth.uid());

-- Restaurants: any member can add, edit or delete.
create policy "restaurants_all" on public.restaurants for all
  using (public.is_map_member(map_id)) with check (public.is_map_member(map_id));

-- Visits: members can see all visits; you can only add/edit/delete your own ratings.
create policy "visits_select" on public.visits for select using (public.is_map_member(public.restaurant_map_id(restaurant_id)));
create policy "visits_insert" on public.visits for insert with check (user_id = auth.uid() and public.is_map_member(public.restaurant_map_id(restaurant_id)));
create policy "visits_update" on public.visits for update using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_map_member(public.restaurant_map_id(restaurant_id)));
create policy "visits_delete" on public.visits for delete using (user_id = auth.uid());

create policy "dishes_all" on public.dishes for all
  using (public.is_map_member(public.visit_map_id(visit_id))) with check (public.is_map_member(public.visit_map_id(visit_id)));

create policy "photos_all" on public.photos for all
  using (public.is_map_member(public.restaurant_map_id(restaurant_id))) with check (public.is_map_member(public.restaurant_map_id(restaurant_id)));

-- ---------------------------------------------------------------------------
-- Photo storage: private bucket. Files live at <map_id>/<restaurant_id>/<file>.jpg
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "photos_storage_select" on storage.objects for select using (
  bucket_id = 'photos' and exists (select 1 from public.map_members m where m.user_id = auth.uid() and m.map_id::text = (storage.foldername(name))[1])
);
create policy "photos_storage_insert" on storage.objects for insert with check (
  bucket_id = 'photos' and exists (select 1 from public.map_members m where m.user_id = auth.uid() and m.map_id::text = (storage.foldername(name))[1])
);
create policy "photos_storage_delete" on storage.objects for delete using (
  bucket_id = 'photos' and exists (select 1 from public.map_members m where m.user_id = auth.uid() and m.map_id::text = (storage.foldername(name))[1])
);

-- ---------------------------------------------------------------------------
-- Live updates: when one of you adds a place, the other's map updates instantly.
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.restaurants, public.visits, public.dishes, public.photos;

-- Table permissions for signed-in users (Row Level Security above still limits
-- each person to their own map). Newer Supabase projects don't grant these by default.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.maps, public.map_members, public.restaurants,
  public.visits, public.dishes, public.photos
to authenticated;
grant execute on function public.is_map_member(uuid), public.restaurant_map_id(uuid), public.visit_map_id(uuid) to authenticated;

-- Function permissions
revoke all on function public.create_map(text) from public, anon;
revoke all on function public.join_map(text) from public, anon;
grant execute on function public.create_map(text) to authenticated;
grant execute on function public.join_map(text) to authenticated;
