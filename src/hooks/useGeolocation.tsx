import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

interface Geo {
  position: { lat: number; lng: number } | null;
  denied: boolean;
  /** Start using the phone's location. The first time, this is what makes the phone ask for permission. */
  request: () => void;
}

const Ctx = createContext<Geo>({ position: null, denied: false, request: () => {} });

/** Watches the phone's location once for the whole app, starting when a screen that needs it asks. */
export function GeolocationProvider({ children }: { children: ReactNode }) {
  const [wanted, setWanted] = useState(false);
  const [geo, setGeo] = useState<Omit<Geo, 'request'>>({ position: null, denied: false });
  const request = useCallback(() => setWanted(true), []);

  useEffect(() => {
    if (!wanted) return;
    if (!('geolocation' in navigator)) {
      setGeo({ position: null, denied: true });
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => setGeo({ position: { lat: p.coords.latitude, lng: p.coords.longitude }, denied: false }),
      (err) => setGeo((g) => ({ ...g, denied: err.code === err.PERMISSION_DENIED })),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [wanted]);

  const value = useMemo(() => ({ ...geo, request }), [geo, request]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useGeolocation = () => useContext(Ctx);
