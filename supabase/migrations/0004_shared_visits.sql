-- Shared visits: one visit = one meal out together, with a rating from each person who was there.
-- Ratings can also exist on their own (visit_id null): "rate it" without counting a visit.

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  visit_id uuid references public.visits (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade, -- whose rating this is
  created_by uuid default auth.uid() references public.profiles (id) on delete set null, -- who typed it in
  overall_rating numeric(4,2) not null check (overall_rating between 1 and 10 and overall_rating * 4 = floor(overall_rating * 4)),
  food_rating smallint check (food_rating between 1 and 5),
  service_rating smallint check (service_rating between 1 and 5),
  atmosphere_rating smallint check (atmosphere_rating between 1 and 5),
  value_rating smallint check (value_rating between 1 and 5),
  notes text,
  rated_on date not null default current_date, -- for ratings without a visit
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (visit_id, user_id) -- one rating per person per visit
);
create index ratings_restaurant_id_idx on public.ratings (restaurant_id);
create index ratings_visit_id_idx on public.ratings (visit_id);
create trigger ratings_touch before update on public.ratings for each row execute function public.touch_updated_at();

-- ---- Move existing data over ----
-- Visits to the same restaurant on the same day are the same meal: merge them into the earliest one.
create temp table visit_merge on commit drop as
select v.id as old_id,
       first_value(v.id) over (partition by v.restaurant_id, v.visit_date order by v.created_at) as keep_id,
       v.*
from public.visits v;

-- Each person's rating on that day (their latest one, if they logged it more than once).
insert into public.ratings (restaurant_id, visit_id, user_id, created_by, overall_rating, food_rating, service_rating,
                            atmosphere_rating, value_rating, notes, rated_on, created_at)
select distinct on (keep_id, user_id)
       restaurant_id, keep_id, user_id, user_id, overall_rating, food_rating, service_rating,
       atmosphere_rating, value_rating, nullif(trim(notes), ''), visit_date, created_at
from visit_merge
order by keep_id, user_id, created_at desc;

update public.dishes d set visit_id = m.keep_id from visit_merge m where d.visit_id = m.old_id and m.old_id <> m.keep_id;
update public.photos p set visit_id = m.keep_id from visit_merge m where p.visit_id = m.old_id and m.old_id <> m.keep_id;
delete from public.visits v using visit_merge m where v.id = m.old_id and m.old_id <> m.keep_id;

-- Ratings now live in their own table.
alter table public.visits
  drop column overall_rating,
  drop column food_rating,
  drop column service_rating,
  drop column atmosphere_rating,
  drop column value_rating,
  drop column notes;
comment on column public.visits.user_id is 'Who logged the visit';

-- ---- Permissions ----
-- Visits are shared, so anyone on the map can edit or delete them (like restaurants).
drop policy if exists "visits_insert" on public.visits;
drop policy if exists "visits_update" on public.visits;
drop policy if exists "visits_delete" on public.visits;
create policy "visits_insert" on public.visits for insert with check (public.is_map_member(public.restaurant_map_id(restaurant_id)));
create policy "visits_update" on public.visits for update
  using (public.is_map_member(public.restaurant_map_id(restaurant_id)))
  with check (public.is_map_member(public.restaurant_map_id(restaurant_id)));
create policy "visits_delete" on public.visits for delete using (public.is_map_member(public.restaurant_map_id(restaurant_id)));

-- Anyone on the map can enter a rating for anyone on the same map (e.g. both ratings from one phone).
alter table public.ratings enable row level security;
create policy "ratings_select" on public.ratings for select using (public.is_map_member(public.restaurant_map_id(restaurant_id)));
create policy "ratings_write" on public.ratings for all
  using (public.is_map_member(public.restaurant_map_id(restaurant_id)))
  with check (
    public.is_map_member(public.restaurant_map_id(restaurant_id))
    and exists (select 1 from public.map_members m where m.map_id = public.restaurant_map_id(restaurant_id) and m.user_id = ratings.user_id)
    and (visit_id is null or exists (select 1 from public.visits v where v.id = visit_id and v.restaurant_id = ratings.restaurant_id))
  );
grant select, insert, update, delete on public.ratings to authenticated;

alter publication supabase_realtime add table public.ratings;
