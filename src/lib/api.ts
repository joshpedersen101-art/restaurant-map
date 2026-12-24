import { supabase } from './supabase';
import { toFriendly } from './errors';
import { compressImage } from './image';
import { photoFiles, thumbPath } from './photos';
import type { Dish, FoodMap, MapRef, Photo, Profile, Rating, Restaurant, RestaurantDraft, RestaurantRow, Visit } from '../types';

function check<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw toFriendly(res.error);
  return res.data;
}

// ---------- maps & people ----------

const MAP_FIELDS = 'id, name, invite_code, created_by, price_breaks, kind';

/** Every map you're on, most recently joined first. */
export async function getMyMaps(userId: string): Promise<FoodMap[]> {
  const rows = check(await supabase.from('map_members').select(`joined_at, maps(${MAP_FIELDS})`).eq('user_id', userId).order('joined_at', { ascending: false }));
  return ((rows ?? []) as unknown as { maps: FoodMap | null }[]).map((r) => r.maps).filter((m): m is FoodMap => !!m);
}

export async function createMap(name: string, kind: FoodMap['kind'] = 'partner'): Promise<FoodMap> {
  return check(await supabase.rpc('create_map', { p_name: name, p_kind: kind })) as FoodMap;
}

export async function joinMap(code: string): Promise<FoodMap> {
  return check(await supabase.rpc('join_map', { p_code: code })) as FoodMap;
}

/** For a combined map: the partner maps shown on it. For a partner map: the combined maps it's shared into. */
export async function getLinkedMaps(map: FoodMap): Promise<MapRef[]> {
  const mine = map.kind === 'group' ? 'group_map_id' : 'source_map_id';
  const other = map.kind === 'group' ? 'source_map_id' : 'group_map_id';
  const rows = check(await supabase.from('map_links').select(`${other}`).eq(mine, map.id)) as unknown as Record<string, string>[];
  const ids = rows.map((r) => r[other]);
  if (!ids.length) return [];
  const maps = check(await supabase.from('maps').select('id, name').in('id', ids)) as MapRef[];
  return maps;
}

/** Show a partner map on a combined map (you must be on both). */
export async function linkMap(groupId: string, sourceId: string) {
  check(await supabase.rpc('link_map', { p_group: groupId, p_source: sourceId }));
}

export async function unlinkMap(groupId: string, sourceId: string) {
  check(await supabase.from('map_links').delete().eq('group_map_id', groupId).eq('source_map_id', sourceId));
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

/** Everyone on any of these maps (for showing names). */
export async function getPeople(mapIds: string[]): Promise<Profile[]> {
  const rows = check(await supabase.from('map_members').select('user_id, profiles(id, display_name)').in('map_id', mapIds));
  const seen = new Map<string, Profile>();
  for (const r of rows as unknown as { profiles: Profile | null }[]) if (r.profiles) seen.set(r.profiles.id, r.profiles);
  return [...seen.values()];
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

export function enrich(raw: RawRestaurant, readOnlyRows: Set<string> = new Set()): Restaurant {
  const ro = (restaurantId: string) => readOnlyRows.has(restaurantId);
  const visitDate = new Map((raw.visits ?? []).map((v) => [v.id, v.visit_date]));
  const ratings: Rating[] = (raw.ratings ?? [])
    .map((x) => ({ ...x, overall_rating: Number(x.overall_rating), food_rating: num(x.food_rating), service_rating: num(x.service_rating), atmosphere_rating: num(x.atmosphere_rating), value_rating: num(x.value_rating), date: (x.visit_id && visitDate.get(x.visit_id)) || x.rated_on, readOnly: ro(x.restaurant_id) }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.updated_at.localeCompare(a.updated_at));
  const visits: Visit[] = (raw.visits ?? [])
    .map((v) => ({
      ...v,
      readOnly: ro(v.restaurant_id),
      dishes: (v.dishes ?? []).map((d) => ({ ...d, rating: num(d.rating) })),
      ratings: ratings.filter((x) => x.visit_id === v.id),
    }))
    .sort((a, b) => b.visit_date.localeCompare(a.visit_date) || b.created_at.localeCompare(a.created_at));
  const photos = (raw.photos ?? []).map((p) => ({ ...p, readOnly: ro(p.restaurant_id) })).sort((a, b) => b.created_at.localeCompare(a.created_at));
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
    rowIds: [raw.id],
    ownId: raw.id,
    linkedFrom: null,
  };
}

/** Same place on two maps? Google's place id, or else the name and spot. */
const placeKey = (r: RestaurantRow) => r.google_place_id || `${r.name.trim().toLowerCase()}|${r.lat.toFixed(4)}|${r.lng.toFixed(4)}`;

/**
 * Load a map's places. On a combined map, the linked partner maps' places come too, merged with this
 * map's own row for the same place: details, visits and ratings from the partner map (view only),
 * plus any ratings and visits people added on the combined map.
 */
export async function listRestaurants(map: FoodMap, linked: MapRef[] = []): Promise<Restaurant[]> {
  const ids = [map.id, ...linked.map((m) => m.id)];
  const rows = check(await supabase.from('restaurants').select(SELECT_ALL).in('map_id', ids)) as RawRestaurant[];
  const own = rows.filter((r) => r.map_id === map.id);
  const others = rows.filter((r) => r.map_id !== map.id);
  if (!others.length) return own.map((r) => enrich(r));

  const mapName = new Map(linked.map((m) => [m.id, m]));
  const groups = new Map<string, { base: RawRestaurant; rows: RawRestaurant[] }>();
  for (const r of others) {
    const k = placeKey(r);
    const g = groups.get(k);
    if (g) g.rows.push(r);
    else groups.set(k, { base: r, rows: [r] });
  }
  const out: Restaurant[] = [];
  for (const r of own) {
    const g = groups.get(placeKey(r));
    if (g && !g.rows.some((x) => x.map_id === map.id)) g.rows.push(r);
    else out.push(enrich(r));
  }
  for (const { base, rows: rs } of groups.values()) {
    const ownRow = rs.find((x) => x.map_id === map.id) ?? null;
    const readOnly = new Set(rs.filter((x) => x.map_id !== map.id).map((x) => x.id));
    const merged: RawRestaurant = {
      ...base,
      status: rs.some((x) => x.status === 'visited') ? 'visited' : base.status,
      visits: rs.flatMap((x) => x.visits ?? []),
      ratings: rs.flatMap((x) => x.ratings ?? []),
      photos: rs.flatMap((x) => x.photos ?? []),
    };
    const e = enrich(merged, readOnly);
    out.push({ ...e, id: ownRow?.id ?? base.id, rowIds: rs.map((x) => x.id), ownId: ownRow?.id ?? null, linkedFrom: mapName.get(base.map_id) ?? { id: base.map_id, name: 'a partner map' } });
  }
  return out;
}

/** The fields that describe the place itself (copied when a combined map needs its own row for a linked place). */
export function placeFields(r: RestaurantRow): RestaurantDraft {
  const { google_place_id, name, address, city, region, country, lat, lng, cuisine, tags, price_level, phone, website } = r;
  return { google_place_id, name, address, city, region, country, lat, lng, cuisine, tags, price_level, phone, website, status: 'visited', is_favorite: false };
}

/** The row on this map that new ratings and visits for the place go on, creating it for a linked place. */
export async function ensureOwnRow(mapId: string, r: Restaurant): Promise<string> {
  if (r.ownId) return r.ownId;
  const row = await createRestaurant(mapId, placeFields(r));
  return row.id;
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
  // Delete the place first (its visits, ratings and photo rows go with it), then tidy up the photo files.
  const gone = check(await supabase.from('restaurants').delete().eq('id', r.id).select('id')) as { id: string }[];
  if (!gone.length) throw new Error("Couldn't delete this place. Only the person who added it can delete it.");
  if (r.photos.length) await supabase.storage.from('photos').remove(r.photos.flatMap((p) => photoFiles(p.storage_path)));
}

// ---------- visits, ratings & dishes ----------

export type RatingInput = Pick<Rating, 'food_rating' | 'service_rating' | 'atmosphere_rating' | 'value_rating' | 'notes'> & {
  /** Null until a score has been picked. Ratings are only saved once there is one (see readyRatings). */
  overall_rating: number | null;
};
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
    const { full, thumb } = await compressImage(file);
    const path = `${mapId}/${restaurantId}/${crypto.randomUUID()}_l.jpg`;
    const options = { contentType: 'image/jpeg', cacheControl: '31536000' };
    const up = await supabase.storage.from('photos').upload(path, full, options);
    if (up.error) throw toFriendly(up.error);
    // The small copy is a bonus: if it fails, lists just show the full photo.
    const small = await supabase.storage.from('photos').upload(thumbPath(path)!, thumb, options);
    if (small.error) console.error(small.error);
    check(await supabase.from('photos').insert({ restaurant_id: restaurantId, visit_id: visitId, storage_path: path }));
  }
}

/** Delete a photo you added (the database refuses anyone else's). */
export async function deletePhoto(p: Photo) {
  const gone = check(await supabase.from('photos').delete().eq('id', p.id).select('id'));
  if (!gone?.length) throw new Error('You can only delete photos you added.');
  await supabase.storage.from('photos').remove(photoFiles(p.storage_path));
}

/** Private photos need temporary signed links. Valid for 7 days. */
export async function signPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from('photos').createSignedUrls(paths, 60 * 60 * 24 * 7);
  if (error) throw toFriendly(error);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}
