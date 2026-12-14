-- Allow overall ratings in quarter steps (7, 7.25, 7.5, 7.75, ...) instead of halves.
alter table public.visits drop constraint if exists visits_overall_rating_check;
alter table public.visits alter column overall_rating type numeric(4,2);
alter table public.visits add constraint visits_overall_rating_check check (
  overall_rating between 1 and 10
  and overall_rating * 4 = floor(overall_rating * 4)
);
