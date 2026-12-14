import { useEffect, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { DETAIL_FIELDS, nearbyFood, placeToDraft } from '../lib/places';
import { distanceKm, formatDistance } from '../lib/format';
import { useAppData } from '../hooks/useAppData';
import { useSettings } from '../hooks/useSettings';
import type { Restaurant, RestaurantDraft } from '../types';

/** "Where am I eating right now?" — food places closest to you. */
export function NearbyList({ center, onPickSaved, onPickNew }: { center: { lat: number; lng: number }; onPickSaved: (r: Restaurant) => void; onPickNew: (d: RestaurantDraft) => void }) {
  const places = useMapsLibrary('places');
  const { restaurants } = useAppData();
  const { units } = useSettings();
  const [results, setResults] = useState<google.maps.places.Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!places) return;
    nearbyFood(places, center)
      .then(setResults)
      .catch((e) => {
        console.error(e);
        setError('Could not load nearby places.');
      });
    // Only search once per opening, not on every small GPS change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places]);

  const pick = async (p: google.maps.places.Place) => {
    const existing = restaurants.find((r) => r.google_place_id === p.id);
    if (existing) return onPickSaved(existing);
    setBusy(p.id);
    try {
      await p.fetchFields({ fields: DETAIL_FIELDS });
      onPickNew(placeToDraft(p));
    } catch (e) {
      console.error(e);
      setError('Could not load that place.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <h2>Restaurants near you</h2>
      {error && <p className="error">{error}</p>}
      {!results && !error && <p className="muted">Looking around…</p>}
      {results?.length === 0 && <p className="muted">No restaurants found nearby.</p>}
      <div className="list">
        {results?.map((p) => {
          const saved = restaurants.some((r) => r.google_place_id === p.id);
          const loc = p.location ? { lat: p.location.lat(), lng: p.location.lng() } : null;
          return (
            <button key={p.id} className="list-item" onClick={() => pick(p)} disabled={busy === p.id}>
              <div className="list-main">
                <div className="list-title">{p.displayName}</div>
                <div className="muted small">{p.formattedAddress}</div>
              </div>
              <div className="list-side">
                {loc && <span className="muted small">{formatDistance(distanceKm(center, loc), units)}</span>}
                {saved ? <span className="pill">Saved</span> : <span className="pill add">{busy === p.id ? '…' : '+ Add'}</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
