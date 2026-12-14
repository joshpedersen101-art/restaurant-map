import { supabase } from './supabase';
import { compressImage } from './image';
import type { FoodMap, Photo, Profile, Restaurant, RestaurantDraft, RestaurantRow, Visit } from '../types';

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

const SELECT_ALL = '*, visits(*, dishes(*)), photos(*)';

type RawRestaurant = RestaurantRow & { visits: Visit[]; photos: Photo[] };

export function enrich(raw: RawRestaurant): Restaurant {
  const visits = [...(raw.visits ?? [])]
    .map((v) => ({ ...v, overall_rating: Number(v.overall_rating), dishes: (v.dishes ?? []).map((d) => ({ ...d, rating: d.rating == null ? null : Number(d.rating) })) }))
    .sort((a, b) => b.visit_date.localeCompare(a.visit_date) || b.created_at.localeCompare(a.created_at));
  const photos = [...(raw.photos ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const ratingByUser: Record<string, number> = {};
  for (const v of visits) if (!(v.user_id in ratingByUser)) ratingByUser[v.user_id] = v.overall_rating;
  const latest = Object.values(ratingByUser);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  return {
    ...raw,
    tags: raw.tags ?? [],
    visits,
    photos,
    ratingByUser,
    combinedRating: avg(latest),
    averageRating: avg(visits.map((v) => v.overall_rating)),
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

// ---------- visits & dishes ----------

export type VisitInput = Pick<Visit, 'visit_date' | 'overall_rating' | 'food_rating' | 'service_rating' | 'atmosphere_rating' | 'value_rating' | 'notes'>;
export type DishInput = { name: string; rating: number | null; would_order_again: boolean | null };

export async function saveVisit(restaurantId: string, visit: VisitInput, dishes: DishInput[], visitId?: string): Promise<string> {
  let id = visitId;
  if (id) {
    check(await supabase.from('visits').update(visit).eq('id', id));
    check(await supabase.from('dishes').delete().eq('visit_id', id));
  } else {
    const row = check(await supabase.from('visits').insert({ ...visit, restaurant_id: restaurantId }).select('id').single());
    id = (row as { id: string }).id;
  }
  const clean = dishes.filter((d) => d.name.trim());
  if (clean.length) check(await supabase.from('dishes').insert(clean.map((d) => ({ ...d, name: d.name.trim(), visit_id: id }))));
  return id!;
}

/** Change just the overall rating on one of your visits. */
export async function updateVisitRating(id: string, overall_rating: number) {
  check(await supabase.from('visits').update({ overall_rating }).eq('id', id));
}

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
