import { useMemo, useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSettings } from '../hooks/useSettings';
import { useFormatPrice } from '../hooks/useAppData';
import { distanceKm, formatDistance } from '../lib/format';
import { RatingBadge } from './Rating';
import type { Restaurant } from '../types';

const MIN_OPTIONS = [
  { min: 0, label: 'Any rating' },
  { min: 7, label: '7+' },
  { min: 8, label: '8+' },
];

/** Places you've rated, closest to you first. Tap one to jump to it on the map. */
export function NearestRated({ onPick }: { onPick: (r: Restaurant) => void }) {
  const { restaurants } = useAppData();
  const { position, denied } = useGeolocation();
  const { units } = useSettings();
  const formatPrice = useFormatPrice();
  const [min, setMin] = useState(0);

  const rated = useMemo(() => restaurants.filter((r) => r.status === 'visited' && r.combinedRating != null), [restaurants]);
  const list = useMemo(() => {
    if (!position) return [];
    return rated
      .filter((r) => (r.combinedRating ?? 0) >= min)
      .map((r) => ({ r, km: distanceKm(position, r) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 15);
  }, [rated, position, min]);

  return (
    <div className="nearest">
      <h2>🏆 Nearest rated places</h2>
      <div className="segmented small" role="radiogroup" aria-label="Minimum rating">
        {MIN_OPTIONS.map((o) => (
          <button key={o.min} type="button" role="radio" aria-checked={min === o.min} className={min === o.min ? 'on' : ''} onClick={() => setMin(o.min)}>
            {o.label}
          </button>
        ))}
      </div>

      {!position && denied && <p className="muted">Location is off for this app. Turn it on in your phone settings to see what's closest.</p>}
      {!position && !denied && <p className="muted">Finding where you are…</p>}
      {position && rated.length === 0 && <p className="muted">You haven't rated any places yet. Rate a few and they'll show up here.</p>}
      {position && rated.length > 0 && list.length === 0 && <p className="muted">No places rated {min}+ yet. Try “Any rating”.</p>}

      <div className="list">
        {list.map(({ r, km }, i) => (
          <button key={r.id} className="list-item" onClick={() => onPick(r)}>
            <RatingBadge value={r.combinedRating} label="Combined rating" />
            <div className="list-main">
              <div className="list-title">{r.is_favorite && '❤️ '}{r.name}</div>
              <div className="muted small">{[r.cuisine, formatPrice(r.price_level), r.city].filter(Boolean).join(' · ')}</div>
            </div>
            <div className="list-side">
              <span className="nearest-dist">{formatDistance(km, units)}</span>
              {i === 0 && <span className="pill">Closest</span>}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
