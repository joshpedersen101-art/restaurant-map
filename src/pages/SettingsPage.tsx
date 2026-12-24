import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { Header } from '../components/Header';
import { InstallPrompt } from '../components/InstallPrompt';
import { isStandalone } from '../lib/install';
import { useAppData } from '../hooks/useAppData';
import { PriceRangeSettings } from '../components/PriceRangeSettings';
import { MapSettings } from '../components/MapSettings';
import { MapIcon } from '../components/MapSwitcher';
import { useSettings, type Theme } from '../hooks/useSettings';
import * as api from '../lib/api';
import { exportCSV, exportJSON } from '../lib/export';
import { supabase } from '../lib/supabase';

export function SettingsPage() {
  const { session, me, members, restaurants, reloadMap, nameOf } = useAppData();
  const { units, setUnits, theme, setTheme } = useSettings();
  const [name, setName] = useState(me?.display_name ?? '');
  const [saved, setSaved] = useState<string | null>(null);
  const [showInstall, setShowInstall] = useState(false);

  useEffect(() => setName(me?.display_name ?? ''), [me?.display_name]);

  const flash = (msg: string) => {
    setSaved(msg);
    setTimeout(() => setSaved(null), 2000);
  };

  return (
    <div className="page with-tabs">
      <Header title="Settings" back={false} />
      <div className="content form">
        {saved && <div className="toast">{saved}</div>}

        <section className="card">
          <h2>You</h2>
          <p className="muted small">Signed in as {session?.user.email}</p>
          <label className="field">
            <span>Your name (shown to your partner)</span>
            <div className="row gap">
              <input className="grow" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn" disabled={!name.trim() || name === me?.display_name} onClick={async () => { await api.updateDisplayName(me!.id, name.trim()); await reloadMap(); flash('Saved'); }}>Save</button>
            </div>
          </label>
        </section>

        <MapsList />
        <MapSettings flash={flash} />

        <section className="card">
          <h2>Preferences</h2>
          <label className="field">
            <span>Distance units</span>
            <select value={units} onChange={(e) => setUnits(e.target.value as 'mi' | 'km')}>
              <option value="mi">Miles</option>
              <option value="km">Kilometers</option>
            </select>
          </label>
          <label className="field">
            <span>Appearance</span>
            <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
              <option value="system">Match phone</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </section>

        <PriceRangeSettings />

        <section className="card">
          <h2>Backup</h2>
          <p className="muted small">Download all {restaurants.length} restaurants, visits and notes.</p>
          <div className="row gap">
            <button className="btn secondary" onClick={() => exportJSON(restaurants, members)}>Export JSON</button>
            <button className="btn secondary" onClick={() => exportCSV(restaurants, nameOf)}>Export spreadsheet (CSV)</button>
          </div>
        </section>

        {!isStandalone() && (
          <section className="card">
            <h2>Install on your phone</h2>
            <p className="muted small">Put Food Map on your home screen so it opens like a normal app.</p>
            <button className="btn block" onClick={() => setShowInstall(true)}><Smartphone size={18} /> Add to home screen</button>
          </section>
        )}
        <InstallPrompt open={showInstall} onClose={() => setShowInstall(false)} />

        <button className="btn danger block" onClick={() => supabase.auth.signOut()}>Log out</button>
        <p className="muted small center">Our Food Map · v{__APP_VERSION__}</p>
      </div>
    </div>
  );
}

/** All your maps, with the open one marked; tap one to switch. Shown once you're on more than one. */
function MapsList() {
  const { map, maps, switchMap } = useAppData();
  if (!map || maps.length < 2) return null;
  return (
    <section className="card">
      <h2>Your maps</h2>
      <div className="map-list">
        {maps.map((m) => (
          <button key={m.id} className={`map-option ${m.id === map.id ? 'on' : ''}`} aria-current={m.id === map.id} onClick={() => switchMap(m.id)}>
            <MapIcon kind={m.kind} size={22} />
            <span className="grow">
              <b>{m.name}</b>
              <span className="muted small">{m.kind === 'group' ? 'Combined map' : 'Partner map'}</span>
            </span>
            {m.id === map.id ? <span className="pill">Open</span> : <span className="muted small">Switch</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
