import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import * as api from '../lib/api';
import { forgetPhotoLinks, photoFiles, photoLinks } from '../lib/photos';
import { DEFAULT_PRICE_BREAKS, isValidPriceBreaks, priceLabel, type PriceBreaks } from '../lib/format';
import type { FoodMap, MapRef, Profile, Restaurant } from '../types';

interface AppData {
  session: Session | null;
  userId: string | null;
  authLoading: boolean;
  recovering: boolean;
  endRecovery: () => void;
  map: FoodMap | null;
  /** Every map you're on (a partner map, combined maps…). */
  maps: FoodMap[];
  /** Look at another of your maps (remembered on this phone). */
  switchMap: (id: string) => Promise<void>;
  /** On a combined map: the partner maps shown on it. On a partner map: the combined maps it's shared into. */
  linked: MapRef[];
  mapLoading: boolean;
  /** People on the current map (who can rate here). */
  members: Profile[];
  me: Profile | null;
  partner: Profile | null;
  restaurants: Restaurant[];
  /** Has this map's list of places arrived yet? Until it has, an empty list doesn't mean there are no places. */
  loadState: 'loading' | 'ready' | 'failed';
  /** Same question for your list of maps, right after signing in. */
  mapsState: 'loading' | 'ready' | 'failed';
  error: string | null;
  /** Load everything again after an error. */
  retry: () => Promise<void>;
  photoUrls: Record<string, string>;
  /** A photo's link stopped working: get a new one (once). */
  renewPhoto: (path: string) => void;
  refresh: () => Promise<void>;
  reloadMap: () => Promise<void>;
  nameOf: (userId: string | null | undefined) => string;
  /** Shared $/$$/$$$/$$$$ cutoffs for this map. */
  priceBreaks: PriceBreaks;
  setPriceBreaks: (b: PriceBreaks) => void;
}

const Ctx = createContext<AppData | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [recovering, setRecovering] = useState(false);
  const [map, setMap] = useState<FoodMap | null>(null);
  const [maps, setMaps] = useState<FoodMap[]>([]);
  const [linked, setLinked] = useState<MapRef[]>([]);
  const [mapLoading, setMapLoading] = useState(false);
  const [members, setMembers] = useState<Profile[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  // Which map / person the lists on screen belong to (null = still waiting for them).
  const [loadedMapId, setLoadedMapId] = useState<string | null>(null);
  const [mapsFor, setMapsFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const photoUrlsRef = useRef(photoUrls);
  photoUrlsRef.current = photoUrls;

  const userId = session?.user.id ?? null;

  // --- auth ---
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') forgetPhotoLinks();
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // --- which map am I looking at? ---
  const reloadMap = useCallback(async () => {
    if (!userId) {
      setMap(null);
      setMaps([]);
      setMapsFor(null);
      setLoadedMapId(null);
      setError(null);
      return;
    }
    setMapLoading(true);
    try {
      const all = await api.getMyMaps(userId);
      // The one you picked last, else your partner map, else the newest.
      const currentId = localStorage.getItem('currentMapId');
      const m = all.find((x) => x.id === currentId) ?? all.find((x) => x.kind === 'partner') ?? all[0] ?? null;
      const [mem, links] = m ? await Promise.all([api.getMembers(m.id), api.getLinkedMaps(m)]) : [[], []];
      const everyone = m && m.kind === 'group' && links.length ? await api.getPeople([m.id, ...links.map((l) => l.id)]) : mem;
      setMaps(all);
      setMap(m);
      setMembers(mem);
      setLinked(links);
      setPeople(everyone);
      setMapsFor(userId);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMapLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    reloadMap();
  }, [reloadMap]);

  const switchMap = useCallback(
    async (id: string) => {
      localStorage.setItem('currentMapId', id);
      if (id === mapIdRef.current) return;
      setRestaurants([]);
      setLoadedMapId(null);
      await reloadMap();
    },
    [reloadMap],
  );

  // --- restaurants ---
  const mapId = map?.id ?? null;
  const mapIdRef = useRef(mapId);
  mapIdRef.current = mapId;
  // Only the partner maps shown on a combined map add places.
  const sources = useMemo(() => (map?.kind === 'group' ? linked : []), [map?.kind, linked]);
  const sourceKey = sources.map((m) => m.id).join(',');
  const refresh = useCallback(async () => {
    if (!map) return;
    try {
      const list = await api.listRestaurants(map, sources);
      if (mapIdRef.current !== map.id) return; // switched maps while this was loading
      setRestaurants(list);
      setLoadedMapId(map.id);
      setError(null);
      const missing = list.flatMap((r) => r.photos.flatMap((p) => photoFiles(p.storage_path))).filter((p) => !photoUrlsRef.current[p]);
      if (missing.length) {
        // The places are already on screen, so a problem here only means photos show up later.
        const links = await photoLinks(missing).catch(() => ({}));
        setPhotoUrls((prev) => ({ ...prev, ...links }));
      }
    } catch (e) {
      if (mapIdRef.current === map.id) setError((e as Error).message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapId, sourceKey]);

  const retry = useCallback(async () => {
    setError(null);
    await reloadMap();
    await refresh();
  }, [reloadMap, refresh]);

  const renewed = useRef(new Set<string>());
  const renewPhoto = useCallback((path: string) => {
    if (renewed.current.has(path)) return;
    renewed.current.add(path);
    photoLinks([path], true).then((links) => setPhotoUrls((prev) => ({ ...prev, ...links }))).catch(() => {});
  }, []);

  useEffect(() => {
    if (!mapId) {
      setRestaurants([]);
      return;
    }
    refresh();
    // Live updates: refetch (debounced) whenever either of us changes something.
    let timer: number | undefined;
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => refresh(), 400);
    };
    let channel = supabase.channel(`map-${mapId}`);
    for (const id of [mapId, ...(sourceKey ? sourceKey.split(',') : [])]) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: 'restaurants', filter: `map_id=eq.${id}` }, bump);
    }
    channel = channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visits' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ratings' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dishes' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'photos' }, bump)
      .subscribe();
    const onFocus = () => document.visibilityState === 'visible' && bump();
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('online', bump);
    return () => {
      window.clearTimeout(timer);
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('online', bump);
    };
  }, [mapId, sourceKey, refresh]);

  // A partner map was shared into (or taken off) a combined map → reload which places show.
  useEffect(() => {
    if (!mapId) return;
    const channel = supabase
      .channel(`links-${mapId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'map_links' }, () => reloadMap())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [mapId, reloadMap]);

  // --- shared price ranges ---
  const priceBreaks: PriceBreaks = map && isValidPriceBreaks(map.price_breaks) ? map.price_breaks : DEFAULT_PRICE_BREAKS;
  const saveTimer = useRef<number | undefined>(undefined);
  const setPriceBreaks = useCallback(
    (b: PriceBreaks) => {
      if (!mapId) return;
      setMap((m) => (m ? { ...m, price_breaks: b } : m));
      // Wait until you stop typing, then save for both of you.
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        api.updatePriceBreaks(mapId, b).catch((e) => setError(`Couldn't save price ranges: ${(e as Error).message}`));
      }, 700);
    },
    [mapId],
  );

  // Your partner changed the map (name or price ranges) → pick it up right away.
  useEffect(() => {
    if (!mapId) return;
    const channel = supabase
      .channel(`map-row-${mapId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'maps', filter: `id=eq.${mapId}` }, (payload) => {
        const row = payload.new as Partial<FoodMap>;
        setMap((m) => (m && m.id === row.id ? { ...m, name: row.name ?? m.name, price_breaks: row.price_breaks ?? m.price_breaks } : m));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [mapId]);

  // One-time: ranges saved on this phone before they were shared → move them onto the map.
  useEffect(() => {
    if (!map) return;
    const raw = localStorage.getItem('priceBreaks');
    if (!raw) return;
    localStorage.removeItem('priceBreaks');
    try {
      const local = JSON.parse(raw);
      const isDefault = map.price_breaks?.every((n, i) => n === DEFAULT_PRICE_BREAKS[i]);
      if (isValidPriceBreaks(local) && isDefault && local.some((n: number, i: number) => n !== DEFAULT_PRICE_BREAKS[i])) setPriceBreaks(local);
    } catch { /* ignore */ }
  }, [map, setPriceBreaks]);

  const value = useMemo<AppData>(() => {
    const me = members.find((m) => m.id === userId) ?? null;
    const partner = members.find((m) => m.id !== userId) ?? null;
    return {
      session,
      userId,
      authLoading,
      recovering,
      endRecovery: () => setRecovering(false),
      map,
      maps,
      switchMap,
      linked,
      mapLoading,
      members,
      me,
      partner,
      restaurants,
      loadState: map && loadedMapId === map.id ? 'ready' : error ? 'failed' : 'loading',
      mapsState: userId && mapsFor === userId ? 'ready' : error ? 'failed' : 'loading',
      error,
      retry,
      photoUrls,
      renewPhoto,
      refresh,
      reloadMap,
      nameOf: (id) => (id === userId ? 'You' : people.find((m) => m.id === id)?.display_name || members.find((m) => m.id === id)?.display_name || 'Someone'),
      priceBreaks,
      setPriceBreaks,
    };
  }, [session, userId, authLoading, recovering, map, maps, switchMap, linked, mapLoading, members, people, restaurants, loadedMapId, mapsFor, error, retry, photoUrls, renewPhoto, refresh, reloadMap, priceBreaks, setPriceBreaks]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAppData must be inside AppDataProvider');
  return v;
}

export function useRestaurant(id: string | undefined) {
  const { restaurants } = useAppData();
  return (id && (restaurants.find((r) => r.id === id) ?? restaurants.find((r) => r.rowIds.includes(id)))) || null;
}

/** Returns a function that turns a price level into "$$ ($10–20)" using your shared price ranges. */
export function useFormatPrice() {
  const { priceBreaks } = useAppData();
  return (p: number | null | undefined) => (p == null ? '' : priceLabel(p, priceBreaks));
}
