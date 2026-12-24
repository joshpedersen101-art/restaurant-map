import { createHashRouter, Navigate, Route, RouterProvider, Routes, ScrollRestoration, useLocation } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { config, missingConfig } from './lib/config';
import { AppDataProvider, useAppData } from './hooks/useAppData';
import { SettingsProvider } from './hooks/useSettings';
import { GeolocationProvider } from './hooks/useGeolocation';
import { FiltersProvider } from './hooks/useFilters';
import { TabBar } from './components/TabBar';
import { LoadFailed } from './components/LoadState';
import { useWideScreen } from './hooks/useMediaQuery';
import { MapPage } from './pages/MapPage';
import { ListPage } from './pages/ListPage';
import { StatsPage } from './pages/StatsPage';
import { SettingsPage } from './pages/SettingsPage';
import { RestaurantDetail } from './pages/RestaurantDetail';
import { RestaurantForm } from './pages/RestaurantForm';
import { VisitForm } from './pages/VisitForm';
import { RatingForm } from './pages/RatingForm';
import { LoginPage, NewPasswordPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { SetupPage } from './pages/SetupPage';
import * as api from './lib/api';
import { supabase } from './lib/supabase';
import { recordPath } from './lib/history';
import { useEffect, useLayoutEffect, useState } from 'react';

// One catch-all route; <Gate> decides what to show. (A "data router" is needed for the
// "Discard changes?" prompt, which pauses navigation until you answer.)
const router = createHashRouter([{ path: '*', element: <Gate /> }]);

export default function App() {
  if (missingConfig.length) return <SetupPage />;
  return (
    <SettingsProvider>
      <APIProvider apiKey={config.googleMapsKey!}>
        <AppDataProvider>
          <GeolocationProvider>
            <FiltersProvider>
              <RouterProvider router={router} />
            </FiltersProvider>
          </GeolocationProvider>
        </AppDataProvider>
      </APIProvider>
    </SettingsProvider>
  );
}

function Splash() {
  return (
    <main className="center-screen">
      <img src="icons/icon-192.png" alt="Loading" className="app-logo pulse" />
    </main>
  );
}

/** Your list of maps didn't load. Without this it would look like you'd never made one. */
function MapsFailed() {
  return (
    <main className="center-screen">
      <div>
        <LoadFailed what="your map" />
        <button className="link-btn center-btn" onClick={() => supabase.auth.signOut()}>Log out</button>
      </div>
    </main>
  );
}

/** Decides what to show: login → create/join a map → the app. */
function Gate() {
  const { session, authLoading, map, mapsState, recovering, endRecovery } = useAppData();
  const wide = useWideScreen();
  const location = useLocation();
  useLayoutEffect(() => recordPath(location.pathname), [location]);
  const joinCode = location.pathname.match(/^\/join\/([A-Za-z0-9]+)/)?.[1];

  if (authLoading) return <Splash />;
  if (!session) return <LoginPage />;
  if (recovering) return <NewPasswordPage onDone={endRecovery} />;
  if (!map && mapsState === 'loading') return <Splash />;
  if (!map && mapsState === 'failed') return <MapsFailed />;
  if (!map) return <OnboardingPage initialCode={joinCode} />;
  if (joinCode && joinCode.toUpperCase() !== map.invite_code) return <JoinOther code={joinCode} />;

  const showTabs = ['/', '/list', '/stats', '/settings'].includes(location.pathname);
  return (
    <div className={`app ${wide ? 'wide' : ''}`}>
      {/* On a computer the menu stays on the left on every screen. */}
      {wide && <TabBar />}
      <main className="main">
      <Routes>
        <Route path="/" element={<MapPage />} />
        <Route path="/list" element={<ListPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/add" element={<RestaurantForm />} />
        <Route path="/restaurant/:id" element={<RestaurantDetail />} />
        <Route path="/restaurant/:id/edit" element={<RestaurantForm />} />
        <Route path="/restaurant/:id/visit" element={<VisitForm />} />
        <Route path="/restaurant/:id/visit/:visitId" element={<VisitForm />} />
        <Route path="/restaurant/:id/rating/:ratingId" element={<RatingForm />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </main>
      {!wide && showTabs && <TabBar />}
      {/* New screens open at the top; going back returns to where you had scrolled. */}
      <ScrollRestoration />
    </div>
  );
}

/** Opened an invite link while already in a different map. */
function JoinOther({ code }: { code: string }) {
  const { map, switchMap } = useAppData();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [code]);
  return (
    <main className="center-screen">
      <div className="login">
        <span className="icon-circle" aria-hidden><Mail size={30} /></span>
        <h1>Join this map?</h1>
        <p className="muted">You're currently on “{map?.name}”. Joining adds this map and opens it. Your other maps stay saved, and you can switch between them from the map screen or Settings.</p>
        <button className="btn block" onClick={async () => {
          try {
            const joined = await api.joinMap(code);
            location.hash = '#/';
            await switchMap(joined.id);
          } catch (e) {
            setError((e as Error).message);
          }
        }}>Join</button>
        <button className="btn secondary block" onClick={() => (location.hash = '#/')}>Not now</button>
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  );
}
