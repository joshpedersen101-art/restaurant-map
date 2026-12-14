import { supabase } from './supabase';
import { compressImage } from './image';
import type { Dish, FoodMap, Photo, Profile, Rating, Restaurant, RestaurantDraft, RestaurantRow, Visit } from '../types';

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// ---------- maps & people ----------

/** The map you joined most recently (joining your partner's map switches you to it). */
export async function getMyMap(userId: string): Promise<FoodMap | null> {
  const rows = check(
    await supabase.from('map_members').select('joined_at, maps(id, name, invite_code, created_by, price_breaks)').eq('user_id', userId).order('joined_at', { ascending: false }).limit(1),
  );
  return ((rows?.[0] as unknown as { maps: FoodMap } | undefined)?.maps) ?? null;
}

export async function createMap(name: string): Promise<FoodMap> {
  return check(await supabase.rpc('create_map', { p_name: name })) as FoodMap;
}

export async function joinMap(code: string): Promise<FoodMap> {
  return check(await supabase.rpc('join_map', { p_code: code })) as FoodMap;
}

export async function renameMap(id: string, name: string) {
  check(await supabase.from('maps').update({ name }).eq('id', id));
}

export async function updatePriceBreaks(id: string, price_breaks: [number, number, number]) {
  check(await supabase.from('maps').update({ price_breaks }).eq('id', id));
}

export async function getMembers(mapId: string): Promise<Profile[]> {
  const rows = check(await supabase.from('map_members').select('user_id, profiles(id, display_name)').eq('map_id', mapId));
  return (rows as unknown as { profiles: Profile }[]).map((r) => r.profiles).filter(Boolean);
}

export async function updateDisplayName(userId: string, display_name: string) {
  check(await supabase.from('profiles').update({ display_name }).eq('id', userId));
}

// ---------- restaurants ----------

const SELECT_ALL = '*, visits(*, dishes(*)), ratings(*), photos(*)';

type RawVisit = Omit<Visit, 'ratings' | 'dishes'> & { dishes: Dish[] | null };
type RawRating = Omit<Rating, 'date'>;
type RawRestaurant = RestaurantRow & { visits: RawVisit[] | null; ratings: RawRating[] | null; photos: Photo[] | null };

const num = (x: unknown) => (x == null ? null : Number(x));

export function enrich(raw: RawRestaurant): Restaurant {
  const visitDate = new Map((raw.visits ?? []).map((v) => [v.id, v.visit_date]));
  const ratings: Rating[] = (raw.ratings ?? [])
    .map((x) => ({ ...x, overall_rating: Number(x.overall_rating), food_rating: num(x.food_rating), service_rating: num(x.service_rating), atmosphere_rating: num(x.atmosphere_rating), value_rating: num(x.value_rating), date: (x.visit_id && visitDate.get(x.visit_id)) || x.rated_on }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.updated_at.localeCompare(a.updated_at));
  const visits: Visit[] = (raw.visits ?? [])
    .map((v) => ({
      ...v,
      dishes: (v.dishes ?? []).map((d) => ({ ...d, rating: num(d.rating) })),
      ratings: ratings.filter((x) => x.visit_id === v.id),
    }))
    .sort((a, b) => b.visit_date.localeCompare(a.visit_date) || b.created_at.localeCompare(a.created_at));
  const photos = [...(raw.photos ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const latestByUser: Record<string, Rating> = {};
  for (const x of ratings) if (!(x.user_id in latestByUser)) latestByUser[x.user_id] = x;
  const ratingByUser = Object.fromEntries(Object.entries(latestByUser).map(([k, x]) => [k, x.overall_rating]));
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  return {
    ...raw,
    tags: raw.tags ?? [],
    visits,
    ratings,
    photos,
    latestByUser,
    ratingByUser,
    combinedRating: avg(Object.values(ratingByUser)),
    averageRating: avg(ratings.map((x) => x.overall_rating)),
    lastVisitDate: visits[0]?.visit_date ?? null,
  };
}

export async function listRestaurants(mapId: string): Promise<Restaurant[]> {
  const rows = check(await supabase.from('restaurants').select(SELECT_ALL).eq('map_id', mapId));
  return (rows as RawRestaurant[]).map(enrich);
}

export async function findByPlaceId(mapId: string, placeId: string): Promise<string | null> {
  const rows = check(await supabase.from('restaurants').select('id').eq('map_id', mapId).eq('google_place_id', placeId).limit(1));
  return rows?.[0]?.id ?? null;
}

export async function createRestaurant(mapId: string, draft: RestaurantDraft): Promise<RestaurantRow> {
  return check(await supabase.from('restaurants').insert({ ...draft, map_id: mapId }).select().single()) as RestaurantRow;
}

export async function updateRestaurant(id: string, patch: RestaurantDraft) {
  check(await supabase.from('restaurants').update(patch).eq('id', id));
}

export async function deleteRestaurant(r: Restaurant) {
  if (r.photos.length) await supabase.storage.from('photos').remove(r.photos.map((p) => p.storage_path));
  check(await supabase.from('restaurants').delete().eq('id', r.id));
}

// ---------- visits, ratings & dishes ----------

export type RatingInput = Pick<Rating, 'overall_rating' | 'food_rating' | 'service_rating' | 'atmosphere_rating' | 'value_rating' | 'notes'>;
/** Ratings being entered, keyed by whose rating it is (null = that person isn't rating). */
export type RatingDrafts = Record<string, RatingInput | null>;
export type DishInput = { name: string; rating: number | null; would_order_again: boolean | null };

const cleanRating = (d: RatingInput): RatingInput => ({ ...d, notes: d.notes?.trim() ? d.notes.trim() : null });

/** Save a shared visit: its date and dishes, plus a rating for each person who's rating it. */
export async function saveVisit(restaurantId: string, visitDate: string, ratings: RatingDrafts, dishes: DishInput[], visitId?: string): Promise<string> {
  let id = visitId;
  if (id) {
    check(await supabase.from('visits').update({ visit_date: visitDate }).eq('id', id));
    check(await supabase.from('dishes').delete().eq('visit_id', id));
  } else {
    const row = check(await supabase.from('visits').insert({ visit_date: visitDate, restaurant_id: restaurantId }).select('id').single());
    id = (row as { id: string }).id;
  }
  const keep = Object.entries(ratings).filter(([, d]) => d) as [string, RatingInput][];
  const drop = Object.entries(ratings).filter(([, d]) => !d).map(([uid]) => uid);
  if (keep.length) {
    check(await supabase.from('ratings').upsert(
      keep.map(([uid, d]) => ({ ...cleanRating(d), restaurant_id: restaurantId, visit_id: id, user_id: uid, rated_on: visitDate })),
      { onConflict: 'visit_id,user_id' },
    ));
  }
  if (drop.length && visitId) check(await supabase.from('ratings').delete().eq('visit_id', id).in('user_id', drop));
  const clean = dishes.filter((d) => d.name.trim());
  if (clean.length) check(await supabase.from('dishes').insert(clean.map((d) => ({ ...d, name: d.name.trim(), visit_id: id }))));
  return id!;
}

/**
 * Add to a visit someone already logged (same meal): your rating replaces only yours,
 * everyone else's ratings and dishes are kept, and new dishes are added.
 */
export async function joinVisit(restaurantId: string, visitId: string, visitDate: string, ratings: RatingDrafts, dishes: DishInput[]) {
  const keep = Object.entries(ratings).filter(([, d]) => d) as [string, RatingInput][];
  if (keep.length) {
    check(await supabase.from('ratings').upsert(
      keep.map(([uid, d]) => ({ ...cleanRating(d), restaurant_id: restaurantId, visit_id: visitId, user_id: uid, rated_on: visitDate })),
      { onConflict: 'visit_id,user_id' },
    ));
  }
  const clean = dishes.filter((d) => d.name.trim());
  if (clean.length) check(await supabase.from('dishes').insert(clean.map((d) => ({ ...d, name: d.name.trim(), visit_id: visitId }))));
}

/**
 * Save only what changed on an existing visit, so two phones editing the same visit
 * don't overwrite each other's ratings.
 */
export async function updateVisitChanges(restaurantId: string, visitId: string, before: { visit_date: string; ratings: RatingDrafts; dishes: DishInput[] },
  after: { visit_date: string; ratings: RatingDrafts; dishes: DishInput[] }) {
  if (after.visit_date !== before.visit_date) check(await supabase.from('visits').update({ visit_date: after.visit_date }).eq('id', visitId));
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const changed: RatingDrafts = {};
  const removed: string[] = [];
  for (const uid of new Set([...Object.keys(before.ratings), ...Object.keys(after.ratings)])) {
    const b = before.ratings[uid] ?? null, a = after.ratings[uid] ?? null;
    if (!a && b) removed.push(uid);
    else if (a && !same(a, b)) changed[uid] = a;
  }
  if (removed.length) check(await supabase.from('ratings').delete().eq('visit_id', visitId).in('user_id', removed));
  const dishesChanged = !same(before.dishes, after.dishes);
  if (dishesChanged) check(await supabase.from('dishes').delete().eq('visit_id', visitId));
  await joinVisit(restaurantId, visitId, after.visit_date, changed, dishesChanged ? after.dishes : []);
}

/** Ratings that don't count as a visit. */
export async function addRatings(restaurantId: string, ratings: RatingDrafts) {
  const rows = Object.entries(ratings).filter(([, d]) => d).map(([uid, d]) => ({ ...cleanRating(d!), restaurant_id: restaurantId, user_id: uid }));
  if (rows.length) check(await supabase.from('ratings').insert(rows));
}

export async function updateRating(id: string, patch: Partial<RatingInput>) {
  check(await supabase.from('ratings').update(patch).eq('id', id));
}

export async function deleteRating(id: string) {
  check(await supabase.from('ratings').delete().eq('id', id));
}

/** Deletes the visit along with the ratings that were part of it. */
export async function deleteVisit(id: string) {
  check(await supabase.from('visits').delete().eq('id', id));
}

// ---------- photos ----------

export async function uploadPhotos(mapId: string, restaurantId: string, visitId: string | null, files: File[]) {
  for (const file of files) {
    const blob = await compressImage(file);
    const path = `${mapId}/${restaurantId}/${crypto.randomUUID()}.jpg`;
    const up = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (up.error) throw new Error(up.error.message);
    check(await supabase.from('photos').insert({ restaurant_id: restaurantId, visit_id: visitId, storage_path: path }));
  }
}

export async function deletePhoto(p: Photo) {
  await supabase.storage.from('photos').remove([p.storage_path]);
  check(await supabase.from('photos').delete().eq('id', p.id));
}

/** Private photos need temporary signed links. Valid for 7 days. */
export async function signPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from('photos').createSignedUrls(paths, 60 * 60 * 24 * 7);
  if (error) throw new Error(error.message);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}
