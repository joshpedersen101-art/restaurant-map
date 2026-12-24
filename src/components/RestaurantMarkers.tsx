import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdvancedMarker, CollisionBehavior, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { MarkerClusterer, type Renderer } from '@googlemaps/markerclusterer';
import { Bookmark, Heart, Utensils } from 'lucide-react';
import { formatRating, ratingTone } from '../lib/format';
import { namesThatFit } from '../lib/pinLabels';
import type { Restaurant } from '../types';

type MarkerEl = google.maps.marker.AdvancedMarkerElement;

/** All saved restaurants as pins, grouped into numbered bubbles when zoomed out. */
export function RestaurantMarkers({ restaurants, selectedId, onSelect }: { restaurants: Restaurant[]; selectedId: string | null; onSelect: (r: Restaurant) => void }) {
  const map = useMap();
  const markerLib = useMapsLibrary('marker');
  const [markers, setMarkers] = useState<Record<string, MarkerEl>>({});

  const [named, setNamed] = useState<Set<string>>(new Set());
  const bubbles = useRef<MarkerEl[]>([]);

  const clusterer = useMemo(() => {
    if (!map || !markerLib) return null;
    const renderer: Renderer = {
      render: ({ count, position }) => {
        const el = document.createElement('div');
        el.className = 'cluster';
        el.textContent = String(count);
        const size = Math.min(64, 34 + Math.log2(count) * 6);
        el.style.width = el.style.height = `${size}px`;
        const bubble = new markerLib.AdvancedMarkerElement({ position, content: el, zIndex: 1000 + count });
        bubbles.current.push(bubble);
        return bubble;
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

  // After pins are grouped (on load, and each time you zoom), work out which of the ones still showing have room for a name.
  useEffect(() => {
    if (!clusterer || !map) return;
    let timer = 0;
    const update = () => {
      window.clearTimeout(timer);
      // The grouping library removes its old bubbles a moment later, so wait for that.
      timer = window.setTimeout(() => {
        bubbles.current = bubbles.current.filter((b) => b.map);
        const showing = restaurants.filter((r) => markers[r.id]?.map).map((r) => ({ id: r.id, name: r.name, lat: r.lat, lng: r.lng, score: r.status === 'want_to_try' ? null : r.combinedRating }));
        const next = namesThatFit(showing, bubbles.current.map((b) => new google.maps.LatLng(b.position!).toJSON()), map.getZoom() ?? 0);
        setNamed((prev) => (prev.size === next.size && [...next].every((id) => prev.has(id)) ? prev : next));
      }, 60);
    };
    update();
    const l = google.maps.event.addListener(clusterer, 'clusteringend', update);
    return () => { window.clearTimeout(timer); l.remove(); };
  }, [clusterer, map, markers, restaurants]);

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
        <Pin key={r.id} r={r} selected={r.id === selectedId} named={named.has(r.id)} setMarkerRef={setMarkerRef} onSelect={onSelect} />
      ))}
    </>
  );
}

const Pin = memo(function Pin({ r, selected, named, setMarkerRef, onSelect }: { r: Restaurant; selected: boolean; named: boolean; setMarkerRef: (m: MarkerEl | null, id: string) => void; onSelect: (r: Restaurant) => void }) {
  const ref = useCallback((m: MarkerEl | null) => setMarkerRef(m, r.id), [setMarkerRef, r.id]);
  const want = r.status === 'want_to_try';
  const score = !want && r.combinedRating != null ? formatRating(r.combinedRating) : null;
  const title = `${r.name}${want ? ', want to try' : score ? `, rated ${score}` : ''}${r.is_favorite ? ', favorite' : ''}`;
  return (
    <AdvancedMarker ref={ref} position={{ lat: r.lat, lng: r.lng }} onClick={() => onSelect(r)} title={title} zIndex={selected ? 999 : undefined} collisionBehavior={CollisionBehavior.REQUIRED_AND_HIDES_OPTIONAL}>
      <PinShape name={named || selected ? r.name : null} tone={want ? 'want' : ratingTone(r.combinedRating)} score={score} favorite={r.is_favorite} selected={selected} />
    </AdvancedMarker>
  );
});

/** What a pin looks like: its score, colored by the score, with the name below when there's room. Favorites get a heart on the corner. */
export function PinShape({ name, tone, score, favorite, selected }: { name: string | null; tone: string; score: string | null; favorite: boolean; selected: boolean }) {
  return (
    <div className="pin-wrap">
      <div className={`pin pin-${tone} ${selected ? 'selected' : ''}`}>
        {tone === 'want' ? <Bookmark size={15} strokeWidth={2.75} aria-hidden /> : score ?? <Utensils size={15} strokeWidth={2.5} aria-hidden />}
        {favorite && <span className="pin-heart"><Heart size={11} aria-hidden /></span>}
      </div>
      {name && <span className="pin-name" aria-hidden>{name}</span>}
    </div>
  );
}
