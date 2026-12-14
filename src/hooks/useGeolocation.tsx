import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

interface Geo {
  position: { lat: number; lng: number } | null;
  denied: boolean;
}

const Ctx = createContext<Geo>({ position: null, denied: false });

/** Watches the phone's location once for the whole app. */
export function GeolocationProvider({ children }: { children: ReactNode }) {
  const [geo, setGeo] = useState<Geo>({ position: null, denied: false });
  useEffect(() => {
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
  }, []);
  return <Ctx.Provider value={geo}>{children}</Ctx.Provider>;
}

export const useGeolocation = () => useContext(Ctx);
