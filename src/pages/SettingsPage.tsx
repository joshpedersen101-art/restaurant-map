import { useEffect, useState } from 'react';
import { Header } from '../components/Header';
import { isStandalone } from '../components/InstallBanner';
import { useAppData } from '../hooks/useAppData';
import { useSettings, type Theme } from '../hooks/useSettings';
import * as api from '../lib/api';
import { exportCSV, exportJSON } from '../lib/export';
import { isIOS } from '../lib/format';
import { supabase } from '../lib/supabase';

export function SettingsPage() {
  const { session, map, me, members, restaurants, reloadMap, nameOf } = useAppData();
  const { units, setUnits, theme, setTheme } = useSettings();
  const [name, setName] = useState(me?.display_name ?? '');
  const [mapName, setMapName] = useState(map?.name ?? '');
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => setName(me?.display_name ?? ''), [me?.display_name]);
  useEffect(() => setMapName(map?.name ?? ''), [map?.name]);

  const flash = (msg: string) => {
    setSaved(msg);
    setTimeout(() => setSaved(null), 2000);
  };

  const inviteLink = map ? `${location.origin}${location.pathname}#/join/${map.invite_code}` : '';
  const shareInvite = async () => {
    const text = `Join our Food Map! Open this link, sign in, and you'll see all our restaurants. Invite code: ${map?.invite_code}`;
    if (navigator.share) await navigator.share({ title: 'Our Food Map', text, url: inviteLink }).catch(() => {});
    else {
      await navigator.clipboard.writeText(`${text}\n${inviteLink}`);
      flash('Invite copied!');
    }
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

        {map && (
          <section className="card">
            <h2>Our shared map</h2>
            <label className="field">
              <span>Map name</span>
              <div className="row gap">
                <input className="grow" value={mapName} onChange={(e) => setMapName(e.target.value)} />
                <button className="btn" disabled={!mapName.trim() || mapName === map.name} onClick={async () => { await api.renameMap(map.id, mapName.trim()); await reloadMap(); flash('Saved'); }}>Save</button>
              </div>
            </label>
            <div className="field">
              <span>Members</span>
              <ul className="plain">{members.map((m) => <li key={m.id}>👤 {nameOf(m.id) === 'You' ? `${m.display_name} (you)` : m.display_name}</li>)}</ul>
            </div>
            {members.length < 2 && <p className="muted small">Invite your partner so you share one map:</p>}
            <div className="invite">
              <span className="muted small">Invite code</span>
              <code className="invite-code">{map.invite_code}</code>
            </div>
            <button className="btn block" onClick={shareInvite}>📨 Send invite link</button>
          </section>
        )}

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
            {isIOS() ? (
              <ol className="steps">
                <li>Open this page in <b>Safari</b> (not Chrome or Instagram's browser).</li>
                <li>Tap the <b>Share</b> button (square with an arrow ⬆️) at the bottom.</li>
                <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
                <li>Open <b>Food Map</b> from your home screen and sign in again there.</li>
              </ol>
            ) : (
              <ol className="steps">
                <li>Open this page in <b>Chrome</b>.</li>
                <li>Tap <b>⋮</b> (top right), then <b>Install app</b> or <b>Add to Home screen</b>.</li>
                <li>Open <b>Food Map</b> from your home screen.</li>
              </ol>
            )}
          </section>
        )}

        <button className="btn danger block" onClick={() => supabase.auth.signOut()}>Log out</button>
        <p className="muted small center">Our Food Map · v{__APP_VERSION__}</p>
      </div>
    </div>
  );
}
