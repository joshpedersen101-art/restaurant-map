import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AdvancedMarker, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { MarkerClusterer, type Renderer } from '@googlemaps/markerclusterer';
import { ratingTone } from '../lib/format';
import { cuisineEmoji } from '../lib/cuisine';
import type { Restaurant } from '../types';

type MarkerEl = google.maps.marker.AdvancedMarkerElement;

/** All saved restaurants as pins, grouped into numbered bubbles when zoomed out. */
export function RestaurantMarkers({ restaurants, selectedId, onSelect }: { restaurants: Restaurant[]; selectedId: string | null; onSelect: (r: Restaurant) => void }) {
  const map = useMap();
  const markerLib = useMapsLibrary('marker');
  const [markers, setMarkers] = useState<Record<string, MarkerEl>>({});

  const clusterer = useMemo(() => {
    if (!map || !markerLib) return null;
    const renderer: Renderer = {
      render: ({ count, position }) => {
        const el = document.createElement('div');
        el.className = 'cluster';
        el.textContent = String(count);
        const size = Math.min(64, 34 + Math.log2(count) * 6);
        el.style.width = el.style.height = `${size}px`;
        return new markerLib.AdvancedMarkerElement({ position, content: el, zIndex: 1000 + count });
      },
    };
    return new MarkerClusterer({ map, renderer });
  }, [map, markerLib]);

  useEffect(() => {
    if (!clusterer) return;
    clusterer.clearMarkers();
    clusterer.addMarkers(Object.values(markers));
  }, [clusterer, markers]);

  useEffect(() => () => clusterer?.setMap(null), [clusterer]);

  const setMarkerRef = useCallback((marker: MarkerEl | null, id: string) => {
    setMarkers((prev) => {
      if ((marker && prev[id] === marker) || (!marker && !prev[id])) return prev;
      if (marker) return { ...prev, [id]: marker };
      const { [id]: _removed, ...rest } = prev;
      return rest;
    });
  }, []);

  return (
    <>
      {restaurants.map((r) => (
        <Pin key={r.id} r={r} selected={r.id === selectedId} setMarkerRef={setMarkerRef} onSelect={onSelect} />
      ))}
    </>
  );
}

const Pin = memo(function Pin({ r, selected, setMarkerRef, onSelect }: { r: Restaurant; selected: boolean; setMarkerRef: (m: MarkerEl | null, id: string) => void; onSelect: (r: Restaurant) => void }) {
  const ref = useCallback((m: MarkerEl | null) => setMarkerRef(m, r.id), [setMarkerRef, r.id]);
  const tone = r.status === 'want_to_try' ? 'want' : r.is_favorite ? 'fav' : ratingTone(r.combinedRating);
  return (
    <AdvancedMarker ref={ref} position={{ lat: r.lat, lng: r.lng }} onClick={() => onSelect(r)} title={r.name} zIndex={selected ? 999 : undefined}>
      <div className={`pin pin-${tone} ${selected ? 'selected' : ''}`}>
        <span className="pin-emoji">{cuisineEmoji(r.cuisine)}</span>
      </div>
    </AdvancedMarker>
  );
});
