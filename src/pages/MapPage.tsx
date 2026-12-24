import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AdvancedMarker, ColorScheme, Map, useMap, useMapsLibrary, type MapCameraChangedEvent, type MapMouseEvent } from '@vis.gl/react-google-maps';
import { config, DEFAULT_CENTER } from '../lib/config';
import { applyFilters } from '../lib/filters';
import { goBack } from '../lib/history';
import { DETAIL_FIELDS, placeToDraft } from '../lib/places';
import { useAppData } from '../hooks/useAppData';
import { useFilters } from '../hooks/useFilters';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSettings } from '../hooks/useSettings';
import { RestaurantMarkers } from '../components/RestaurantMarkers';
import { PlaceSearch } from '../components/PlaceSearch';
import { FilterBar } from '../components/FilterBar';
import { BottomSheet } from '../components/BottomSheet';
import { RestaurantPreview } from '../components/RestaurantPreview';
import { NearbyList } from '../components/NearbyList';
import { InstallPrompt } from '../components/InstallPrompt';
import { ThemeToggle } from '../components/ThemeToggle';
import { NearestRated } from '../components/NearestRated';
import type { Restaurant, RestaurantDraft } from '../types';

// Remember where the map was when you switch tabs and come back.
let lastCamera: { center: google.maps.LatLngLiteral; zoom: number } | null = null;

type Sheet =
  | { kind: 'none' }
  | { kind: 'restaurant'; id: string }
  | { kind: 'add-menu' }
  | { kind: 'nearby' }
  | { kind: 'nearest' }
  | { kind: 'pin'; lat: number; lng: number }
  | { kind: 'google-place'; draft: RestaurantDraft };

const NO_SHEET: Sheet = { kind: 'none' };

export function MapPage() {
  const navigate = useNavigate();
  const { restaurants, userId, error, dataLoading } = useAppData();
  const { filters } = useFilters();
  const { isDark } = useSettings();
  const { position } = useGeolocation();
  const location = useLocation();
  // The open sheet is part of the browser history: Back closes it, and coming back from a place's page reopens it.
  const navState = location.state as { sheet?: Sheet; overlay?: number } | null;
  const sheet: Sheet = navState?.sheet ?? NO_SHEET;
  const setSheet = (next: Sheet) => navigate('/', { state: { sheet: next }, replace: sheet.kind !== 'none', preventScrollReset: true });
  const searchInput = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => applyFilters(restaurants, filters, userId), [restaurants, filters, userId]);
  const selected = sheet.kind === 'restaurant' ? restaurants.find((r) => r.id === sheet.id) ?? null : null;
  const closedKey = useRef<string | null>(null);
  useEffect(() => { closedKey.current = null; }, [location.key]);
  const close = useCallback(() => {
    if (closedKey.current === location.key) return; // a second tap while it's closing
    closedKey.current = location.key;
    goBack(navigate);
  }, [navigate, location.key]);
  // Takes the open sheet's place in the history, so Back from the form goes to the map.
  const goAdd = (draft: RestaurantDraft, reverse = false) => navigate('/add', { state: { draft, reverse }, replace: sheet.kind !== 'none' });

  // The place in the open pop-up was deleted → close it.
  const gone = sheet.kind === 'restaurant' && !selected && !dataLoading && !navState?.overlay && restaurants.length > 0;
  useEffect(() => {
    if (gone) close();
  }, [gone, close]);

  return (
    <div className="map-page">
      <Map
        key={isDark ? 'dark' : 'light'}
        mapId={config.googleMapId}
        defaultCenter={lastCamera?.center ?? position ?? DEFAULT_CENTER}
        defaultZoom={lastCamera?.zoom ?? (position ? 14 : 11)}
        gestureHandling="greedy"
        disableDefaultUI
        colorScheme={isDark ? ColorScheme.DARK : ColorScheme.LIGHT}
        onCameraChanged={(e: MapCameraChangedEvent) => (lastCamera = { center: e.detail.center, zoom: e.detail.zoom })}
        onContextmenu={(e: MapMouseEvent) => e.detail.latLng && setSheet({ kind: 'pin', ...e.detail.latLng })}
        reuseMaps
        className="map"
      >
        <RestaurantMarkers restaurants={visible} selectedId={selected?.id ?? null} onSelect={(r) => setSheet({ kind: 'restaurant', id: r.id })} />
        {position && (
          <AdvancedMarker position={position} zIndex={2000} title="You are here">
            <div className="me-dot" />
          </AdvancedMarker>
        )}
        <MapEffects onPoiClick={(draft) => {
          const saved = restaurants.find((r) => r.google_place_id === draft.google_place_id);
          setSheet(saved ? { kind: 'restaurant', id: saved.id } : { kind: 'google-place', draft });
        }} />
      </Map>
      <ThemeToggle className="on-map" />
      <RecenterButton />

      <div className="map-top">
        <PlaceSearch inputRef={searchInput} onPickSaved={(r) => focusRestaurant(r, setSheet)} onPickNew={(d) => goAdd(d)} />
        <FilterBar />
        {error && <div className="toast error">{error}</div>}
        {!dataLoading && restaurants.length === 0 && !error && (
          <div className="toast">No restaurants yet. Tap <b>+</b> to add your first one!</div>
        )}
      </div>

      <InstallPrompt />

      <button className="fab" aria-label="Add a restaurant" onClick={() => setSheet({ kind: 'add-menu' })}>+</button>
      <button className="nearest-btn" onClick={() => setSheet({ kind: 'nearest' })}>🏆 Nearest rated</button>

      <BottomSheet open={sheet.kind === 'nearest'} onClose={close} label="Nearest rated places" ownsBack>
        {sheet.kind === 'nearest' && <NearestRated onPick={(r) => focusRestaurant(r, setSheet)} />}
      </BottomSheet>

      <BottomSheet open={!!selected} onClose={close} label="Restaurant" ownsBack>
        {selected && <RestaurantPreview r={selected} />}
      </BottomSheet>

      <BottomSheet open={sheet.kind === 'add-menu'} onClose={close} label="Add a restaurant" ownsBack>
        <h2>Add a restaurant</h2>
        <div className="menu">
          <button className="menu-item" onClick={() => { close(); setTimeout(() => searchInput.current?.focus(), 50); }}>
            <span aria-hidden>🔍</span><div><b>Search by name</b><div className="muted small">Anywhere in the world</div></div>
          </button>
          <button className="menu-item" onClick={() => setSheet({ kind: 'nearby' })}>
            <span aria-hidden>📍</span><div><b>Restaurants near me</b><div className="muted small">For when you're sitting in one right now</div></div>
          </button>
          <button className="menu-item" onClick={() => { goAdd(lastCamera ? { lat: lastCamera.center.lat, lng: lastCamera.center.lng } : { ...(position ?? DEFAULT_CENTER) }, true); }}>
            <span aria-hidden>📌</span><div><b>Drop a pin at map center</b><div className="muted small">For food trucks or places Google doesn't know. Tip: long-press the map too.</div></div>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={sheet.kind === 'nearby'} onClose={close} label="Nearby restaurants" ownsBack>
        {sheet.kind === 'nearby' && (
          <NearbyList
            center={position ?? lastCamera?.center ?? DEFAULT_CENTER}
            onPickSaved={(r) => focusRestaurant(r, setSheet)}
            onPickNew={(d) => goAdd(d)}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet.kind === 'pin'} onClose={close} label="Add a restaurant here" ownsBack>
        {sheet.kind === 'pin' && (
          <>
            <h2>📌 Add a restaurant here?</h2>
            <p className="muted">{sheet.lat.toFixed(5)}, {sheet.lng.toFixed(5)}</p>
            <div className="row gap">
              <button className="btn" onClick={() => { goAdd({ lat: sheet.lat, lng: sheet.lng }, true); }}>Add here</button>
              <button className="btn secondary" onClick={close}>Cancel</button>
            </div>
          </>
        )}
      </BottomSheet>

      <BottomSheet open={sheet.kind === 'google-place'} onClose={close} label="Add this place" ownsBack>
        {sheet.kind === 'google-place' && (
          <>
            <h2>{sheet.draft.name}</h2>
            <p className="muted">{sheet.draft.address}</p>
            <div className="row gap">
              <button className="btn" onClick={() => { goAdd(sheet.draft); }}>+ Add to our map</button>
              <button className="btn secondary" onClick={close}>Cancel</button>
            </div>
          </>
        )}
      </BottomSheet>
    </div>
  );
}

let pendingFocus: Restaurant | null = null;
function focusRestaurant(r: Restaurant, setSheet: (s: Sheet) => void) {
  pendingFocus = r;
  setSheet({ kind: 'restaurant', id: r.id });
  window.dispatchEvent(new Event('focus-restaurant'));
}

/** Pans to searched places, centers on you the first time GPS arrives, and handles taps on Google's own place icons. */
function MapEffects({ onPoiClick }: { onPoiClick: (d: RestaurantDraft) => void }) {
  const map = useMap();
  const places = useMapsLibrary('places');
  const { position } = useGeolocation();
  const centeredOnce = useRef(!!lastCamera);
  const poiCb = useRef(onPoiClick);
  poiCb.current = onPoiClick;

  useEffect(() => {
    if (!map || !position || centeredOnce.current) return;
    centeredOnce.current = true;
    map.panTo(position);
    map.setZoom(14);
  }, [map, position]);

  useEffect(() => {
    if (!map) return;
    const fn = () => {
      if (!pendingFocus) return;
      map.panTo({ lat: pendingFocus.lat, lng: pendingFocus.lng });
      if ((map.getZoom() ?? 0) < 15) map.setZoom(15);
      pendingFocus = null;
    };
    window.addEventListener('focus-restaurant', fn);
    return () => window.removeEventListener('focus-restaurant', fn);
  }, [map]);

  // Tap a restaurant icon that's part of Google's map → offer to add it.
  useEffect(() => {
    if (!map || !places) return;
    const l = map.addListener('click', async (e: google.maps.IconMouseEvent) => {
      if (!e.placeId) return;
      e.stop();
      try {
        const place = new places.Place({ id: e.placeId });
        await place.fetchFields({ fields: DETAIL_FIELDS });
        poiCb.current(placeToDraft(place));
      } catch (err) {
        console.error(err);
      }
    });
    return () => l.remove();
  }, [map, places]);

  return null;
}

function RecenterButton() {
  const map = useMap();
  const { position, denied } = useGeolocation();
  return (
    <button
      className="recenter"
      aria-label="Center on my location"
      onClick={() => {
        if (position && map) {
          map.panTo(position);
          map.setZoom(15);
        } else if (denied) {
          alert('Location is turned off for this app. Turn it on in your phone settings to see where you are.');
        }
      }}
    >
      ◎
    </button>
  );
}
