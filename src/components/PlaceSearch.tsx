import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { FOOD_TYPES } from '../lib/config';
import { DETAIL_FIELDS, placeToDraft } from '../lib/places';
import { useAppData } from '../hooks/useAppData';
import { RatingBadge } from './Rating';
import type { Restaurant, RestaurantDraft } from '../types';

interface Props {
  onPickSaved: (r: Restaurant) => void;
  onPickNew: (draft: RestaurantDraft) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

/** Search box: shows our saved places first, then Google results from anywhere in the world. */
export function PlaceSearch({ onPickSaved, onPickNew, inputRef }: Props) {
  const places = useMapsLibrary('places');
  const map = useMap();
  const { restaurants } = useAppData();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<google.maps.places.PlacePrediction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const token = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const reqId = useRef(0);

  const saved = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return restaurants.filter((r) => r.name.toLowerCase().includes(q) || (r.city ?? '').toLowerCase().includes(q)).slice(0, 5);
  }, [query, restaurants]);

  useEffect(() => {
    const q = query.trim();
    if (!places || q.length < 2) {
      setSuggestions([]);
      return;
    }
    const id = ++reqId.current;
    const t = window.setTimeout(async () => {
      token.current ??= new places.AutocompleteSessionToken();
      setLoading(true);
      try {
        const bounds = map?.getBounds();
        const { suggestions: res } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: q,
          sessionToken: token.current,
          includedPrimaryTypes: FOOD_TYPES,
          ...(bounds ? { locationBias: bounds } : {}),
        });
        if (id === reqId.current) {
          setSuggestions(res.map((s) => s.placePrediction).filter((p): p is google.maps.places.PlacePrediction => !!p));
          setError(null);
        }
      } catch (e) {
        if (id === reqId.current) setError('Search is unavailable right now.');
        console.error(e);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [query, places, map]);

  const reset = () => {
    setQuery('');
    setSuggestions([]);
    setOpen(false);
    token.current = null; // a new session starts with the next search
  };

  const pickPrediction = async (p: google.maps.places.PlacePrediction) => {
    // Already saved? Open it from our database — no Google charge.
    const existing = restaurants.find((r) => r.google_place_id === p.placeId);
    if (existing) {
      reset();
      onPickSaved(existing);
      return;
    }
    setLoading(true);
    try {
      const place = p.toPlace();
      await place.fetchFields({ fields: DETAIL_FIELDS });
      reset();
      onPickNew(placeToDraft(place));
    } catch (e) {
      console.error(e);
      setError('Could not load that place. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const showList = open && query.trim().length > 0;

  return (
    <div className="search">
      <div className="search-box">
        <Search size={20} className="muted" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          placeholder="Search restaurants anywhere"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          aria-label="Search restaurants"
          autoComplete="off"
          enterKeyHint="search"
        />
        {query && (
          <button className="icon-btn small" aria-label="Clear search" onClick={reset}><X size={18} /></button>
        )}
      </div>
      {showList && (
        <div className="search-results" role="listbox">
          {saved.length > 0 && <div className="search-section">Saved by you two</div>}
          {saved.map((r) => (
            <button key={r.id} className="search-item" onClick={() => { reset(); onPickSaved(r); }}>
              <div>
                <div className="search-main">{r.name}</div>
                <div className="search-sub">{[r.city, r.country].filter(Boolean).join(', ')}</div>
              </div>
              <RatingBadge value={r.combinedRating} size="sm" />
            </button>
          ))}
          {suggestions.length > 0 && <div className="search-section">From Google</div>}
          {suggestions.map((s) => (
            <button key={s.placeId} className="search-item" onClick={() => pickPrediction(s)}>
              <div>
                <div className="search-main">{s.mainText?.text ?? s.text.text}</div>
                <div className="search-sub">{s.secondaryText?.text}</div>
              </div>
              {restaurants.some((r) => r.google_place_id === s.placeId) && <span className="pill">Saved</span>}
            </button>
          ))}
          {loading && <div className="search-empty">Searching…</div>}
          {error && <div className="search-empty error">{error}</div>}
          {!loading && !error && query.trim().length >= 2 && saved.length === 0 && suggestions.length === 0 && (
            <div className="search-empty">No matches. Long-press the map to drop a pin instead.</div>
          )}
        </div>
      )}
    </div>
  );
}
