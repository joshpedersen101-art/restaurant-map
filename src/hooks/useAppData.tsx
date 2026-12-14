import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import * as api from '../lib/api';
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
  const refresh = useCallback(async () => {
    if (!map) return;
    setDataLoading(true);
    try {
      const list = await api.listRestaurants(map.id);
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
  }, [map]);

  useEffect(() => {
    if (!map) {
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
      .channel(`map-${map.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurants', filter: `map_id=eq.${map.id}` }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visits' }, bump)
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
  }, [map, refresh]);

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
    };
  }, [session, userId, authLoading, recovering, map, mapLoading, members, restaurants, dataLoading, error, photoUrls, refresh, reloadMap]);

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
