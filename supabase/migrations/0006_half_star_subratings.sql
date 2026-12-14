-- Food / service / atmosphere / value can be rated in half stars (1, 1.5, 2 … 5).
alter table public.ratings
  drop constraint if exists ratings_food_rating_check,
  drop constraint if exists ratings_service_rating_check,
  drop constraint if exists ratings_atmosphere_rating_check,
  drop constraint if exists ratings_value_rating_check;

alter table public.ratings
  alter column food_rating type numeric(2,1),
  alter column service_rating type numeric(2,1),
  alter column atmosphere_rating type numeric(2,1),
  alter column value_rating type numeric(2,1);

alter table public.ratings
  add constraint ratings_food_rating_check check (food_rating between 1 and 5 and food_rating * 2 = floor(food_rating * 2)),
  add constraint ratings_service_rating_check check (service_rating between 1 and 5 and service_rating * 2 = floor(service_rating * 2)),
  add constraint ratings_atmosphere_rating_check check (atmosphere_rating between 1 and 5 and atmosphere_rating * 2 = floor(atmosphere_rating * 2)),
  add constraint ratings_value_rating_check check (value_rating between 1 and 5 and value_rating * 2 = floor(value_rating * 2));
