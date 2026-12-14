import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import * as api from '../lib/api';
import { DEFAULT_PRICE_BREAKS, isValidPriceBreaks, priceLabel, type PriceBreaks } from '../lib/format';
import type { FoodMap, Profile, Restaurant } from '../types';

interface AppData {
  session: Session | null;
  userId: string | null;
  authLoading: boolean;
  recovering: boolean;
  endRecovery: () => void;
  map: FoodMap | null;
  mapLoading: boolean;
  members: Profile[];
  me: Profile | null;
  partner: Profile | null;
  restaurants: Restaurant[];
  dataLoading: boolean;
  error: string | null;
  photoUrls: Record<string, string>;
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
  const [mapLoading, setMapLoading] = useState(false);
  const [members, setMembers] = useState<Profile[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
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
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // --- which shared map am I in? ---
  const reloadMap = useCallback(async () => {
    if (!userId) {
      setMap(null);
      return;
    }
    setMapLoading(true);
    try {
      const m = await api.getMyMap(userId);
      setMap(m);
      setMembers(m ? await api.getMembers(m.id) : []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMapLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    reloadMap();
  }, [reloadMap]);

  // --- restaurants ---
  const mapId = map?.id ?? null;
  const refresh = useCallback(async () => {
    if (!mapId) return;
    setDataLoading(true);
    try {
      const list = await api.listRestaurants(mapId);
      setRestaurants(list);
      setError(null);
      const missing = list.flatMap((r) => r.photos.map((p) => p.storage_path)).filter((p) => !photoUrlsRef.current[p]);
      if (missing.length) {
        const signed = await api.signPhotoUrls(missing);
        setPhotoUrls((prev) => ({ ...prev, ...signed }));
      }
    } catch (e) {
      setError(navigator.onLine ? (e as Error).message : "You're offline. Showing what was saved last time.");
    } finally {
      setDataLoading(false);
    }
  }, [mapId]);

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
    const channel = supabase
      .channel(`map-${mapId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurants', filter: `map_id=eq.${mapId}` }, bump)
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
  }, [mapId, refresh]);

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
      mapLoading,
      members,
      me,
      partner,
      restaurants,
      dataLoading,
      error,
      photoUrls,
      refresh,
      reloadMap,
      nameOf: (id) => (id === userId ? 'You' : members.find((m) => m.id === id)?.display_name || 'Partner'),
      priceBreaks,
      setPriceBreaks,
    };
  }, [session, userId, authLoading, recovering, map, mapLoading, members, restaurants, dataLoading, error, photoUrls, refresh, reloadMap, priceBreaks, setPriceBreaks]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAppData must be inside AppDataProvider');
  return v;
}

export function useRestaurant(id: string | undefined) {
  const { restaurants } = useAppData();
  return restaurants.find((r) => r.id === id) ?? null;
}

/** Returns a function that turns a price level into "$$ ($10–20)" using your shared price ranges. */
export function useFormatPrice() {
  const { priceBreaks } = useAppData();
  return (p: number | null | undefined) => (p == null ? '' : priceLabel(p, priceBreaks));
}
