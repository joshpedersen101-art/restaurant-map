-- Shared price ranges: per-person dollar cutoffs between $, $$, $$$ and $$$$.
-- Defaults: $ under $10, $$ $10–20, $$$ $20–40, $$$$ $40+.
alter table public.maps
  add column if not exists price_breaks integer[] not null default '{10,20,40}';

alter table public.maps drop constraint if exists maps_price_breaks_check;
alter table public.maps add constraint maps_price_breaks_check check (
  array_length(price_breaks, 1) = 3
  and price_breaks[1] > 0
  and price_breaks[1] < price_breaks[2]
  and price_breaks[2] < price_breaks[3]
);

-- So a change on one phone shows up on the other right away.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'maps'
  ) then
    alter publication supabase_realtime add table public.maps;
  end if;
end $$;
