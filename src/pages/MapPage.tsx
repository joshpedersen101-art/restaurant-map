import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronRight, LocateFixed, MapPin, MapPinned, Plus, Search, Trophy } from 'lucide-react';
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
import { ErrorNote, ListSkeleton, LoadFailed, RetryButton } from '../components/LoadState';
import { PlaceRow } from '../components/PlaceRow';
import { RatingBadge } from '../components/Rating';
import { useWideScreen } from '../hooks/useMediaQuery';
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
  const { restaurants, userId, error, loadState } = useAppData();
  const { filters } = useFilters();
  const { isDark } = useSettings();
  const { position, request } = useGeolocation();
  const wide = useWideScreen();
  // The map is the first screen that needs your location, so this is where the phone asks.
  useEffect(() => request(), [request]);
  const location = useLocation();
  // The open sheet is part of the browser history: Back closes it, and coming back from a place's page reopens it.
  const navState = location.state as { sheet?: Sheet; overlay?: number } | null;
  const sheet: Sheet = navState?.sheet ?? NO_SHEET;
  const setSheet = (next: Sheet) => navigate('/', { state: { sheet: next }, replace: sheet.kind !== 'none', preventScrollReset: true });
  const searchInput = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => applyFilters(restaurants, filters, userId), [restaurants, filters, userId]);
  const byScore = useMemo(() => [...visible].sort((a, b) => (b.combinedRating ?? -1) - (a.combinedRating ?? -1) || a.name.localeCompare(b.name)), [visible]);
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
  const gone = sheet.kind === 'restaurant' && !selected && loadState === 'ready' && !navState?.overlay && restaurants.length > 0;
  useEffect(() => {
    if (gone) close();
  }, [gone, close]);

  const search = <PlaceSearch inputRef={searchInput} onPickSaved={(r) => focusRestaurant(r, setSheet)} onPickNew={(d) => goAdd(d)} />;

  return (
    <div className="map-page">
      {wide && (
        <aside className="map-side" aria-label="Places">
          <div className="map-side-top">
            {search}
            <FilterBar />
            <ErrorNote />
          </div>
          <div className="map-side-list">
            {loadState === 'loading' && <ListSkeleton />}
            {loadState === 'failed' && <LoadFailed />}
            {loadState === 'ready' && byScore.length === 0 && (
              <p className="muted">{restaurants.length === 0 ? 'No restaurants yet. Search above, or press + on the map to add your first one.' : 'Nothing matches. Try different filters.'}</p>
            )}
            <ol className="list">
              {byScore.map((r) => (
                <li key={r.id}>
                  <button className={`list-item ${selected?.id === r.id ? 'on' : ''}`} onClick={() => focusRestaurant(r, setSheet)}>
                    <PlaceRow r={r} />
                    {r.status === 'visited' && <RatingBadge value={r.combinedRating} />}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      )}
      <div className="map-area">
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

      {!wide && (
        <div className="map-top">
          {search}
          <FilterBar />
          <ErrorNote />
          {loadState === 'loading' && <div className="toast loading-note" role="status"><span className="spinner" aria-hidden /> Loading your places…</div>}
          {loadState === 'failed' && (
            <div className="toast error error-note" role="alert">
              <span className="grow">Couldn't load your places. {error}</span>
              <RetryButton className="btn secondary small" />
            </div>
          )}
          {loadState === 'ready' && restaurants.length === 0 && (
            <div className="toast">No restaurants yet. Tap <b>+</b> to add your first one!</div>
          )}
        </div>
      )}

      <InstallPrompt />

      <button className="fab" aria-label="Add a restaurant" onClick={() => setSheet({ kind: 'add-menu' })}><Plus size={30} /></button>
      <button className="nearest-btn" onClick={() => setSheet({ kind: 'nearest' })}><Trophy size={18} /> Nearest rated</button>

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
            <Search aria-hidden /><div className="grow"><b>Search by name</b><div className="muted small">Anywhere in the world</div></div><ChevronRight size={18} className="muted" aria-hidden />
          </button>
          <button className="menu-item" onClick={() => setSheet({ kind: 'nearby' })}>
            <LocateFixed aria-hidden /><div className="grow"><b>Restaurants near me</b><div className="muted small">For when you're sitting in one right now</div></div><ChevronRight size={18} className="muted" aria-hidden />
          </button>
          <button className="menu-item" onClick={() => { goAdd(lastCamera ? { lat: lastCamera.center.lat, lng: lastCamera.center.lng } : { ...(position ?? DEFAULT_CENTER) }, true); }}>
            <MapPinned aria-hidden /><div className="grow"><b>Drop a pin at map center</b><div className="muted small">For food trucks or places Google doesn't know. Tip: long-press the map too.</div></div><ChevronRight size={18} className="muted" aria-hidden />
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
            <h2 className="with-icon"><MapPin size={20} /> Add a restaurant here?</h2>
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
  const { position, denied, request } = useGeolocation();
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
        } else {
          request();
        }
      }}
    >
      <LocateFixed size={22} />
    </button>
  );
}
