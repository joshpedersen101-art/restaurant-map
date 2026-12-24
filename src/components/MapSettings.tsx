import { useEffect, useState } from 'react';
import { Mail, Plus, User } from 'lucide-react';
import { useAppData } from '../hooks/useAppData';
import * as api from '../lib/api';
import { MapIcon } from './MapSwitcher';

/**
 * Settings for the map you're on.
 * Partner map: just you and your partner, plus sharing it into bigger combined maps.
 * Combined map: anyone with the code, plus the partner maps shown on it.
 */
export function MapSettings({ flash }: { flash: (msg: string) => void }) {
  const { map, maps, linked, members, reloadMap, switchMap, nameOf, userId } = useAppData();
  const [mapName, setMapName] = useState(map?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setMapName(map?.name ?? ''), [map?.name]);
  if (!map) return null;

  const isGroup = map.kind === 'group';
  const others = members.filter((m) => m.id !== userId);
  const linkedIds = new Set(linked.map((l) => l.id));
  // Maps you could link: on a partner map, your combined maps; on a combined map, your partner maps.
  const linkable = maps.filter((m) => m.id !== map.id && m.kind === (isGroup ? 'partner' : 'group') && !linkedIds.has(m.id));

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await reloadMap();
      if (done) flash(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const inviteLink = `${location.origin}${location.pathname}#/join/${map.invite_code}`;
  const shareInvite = async () => {
    const text = isGroup
      ? `Join our combined Food Map! Open this link and sign in to see everyone's restaurants. Invite code: ${map.invite_code}`
      : `Join our Food Map! Open this link, sign in, and you'll see all our restaurants. Invite code: ${map.invite_code}`;
    if (navigator.share) await navigator.share({ title: map.name, text, url: inviteLink }).catch(() => {});
    else {
      await navigator.clipboard.writeText(`${text}\n${inviteLink}`);
      flash('Invite copied!');
    }
  };

  const createCombined = () => {
    const name = prompt('Name for the combined map', 'Combined Food Map');
    if (name == null) return;
    run(async () => {
      const g = await api.createMap(name.trim() || 'Combined Food Map', 'group');
      await api.linkMap(g.id, map.id);
    }, 'Combined map created');
  };

  const unlink = (groupId: string, sourceId: string, label: string) => {
    if (!confirm(`Stop showing ${label}? Its places disappear from the combined map. Nothing is deleted from ${isGroup ? 'that partner map' : 'this map'}.`)) return;
    run(() => api.unlinkMap(groupId, sourceId), 'Stopped sharing');
  };

  const inviteBlock = (
    <>
      <div className="invite">
        <span className="muted small">Invite code</span>
        <code className="invite-code">{map.invite_code}</code>
      </div>
      <button className="btn block" onClick={shareInvite}><Mail size={18} /> Send invite link</button>
    </>
  );

  return (
    <section className="card map-settings">
      <h2 className="with-icon"><MapIcon kind={map.kind} size={20} /> {isGroup ? 'Combined map' : 'Partner map'}</h2>
      <p className="muted small">
        {isGroup
          ? `For everyone: ${members.length} ${members.length === 1 ? 'person' : 'people'}. Partner maps shown here are view only.`
          : others.length === 0
            ? 'Just for you and your partner. Invite them below.'
            : others.length === 1
              ? `Just for you and ${others[0].display_name}.`
              : 'Partner maps are for two people. Start a combined map below to share with more people.'}
      </p>

      <label className="field">
        <span>Map name</span>
        <div className="row gap">
          <input className="grow" value={mapName} onChange={(e) => setMapName(e.target.value)} />
          <button className="btn" disabled={!mapName.trim() || mapName === map.name} onClick={() => run(() => api.renameMap(map.id, mapName.trim()), 'Saved')}>Save</button>
        </div>
      </label>
      <div className="field">
        <span>Members</span>
        <ul className="plain">{members.map((m) => <li key={m.id} className="with-icon"><User size={16} aria-hidden /> {nameOf(m.id) === 'You' ? `${m.display_name} (you)` : m.display_name}</li>)}</ul>
      </div>

      {isGroup ? (
        <>
          <p className="muted small">Anyone with this code can join the combined map:</p>
          {inviteBlock}
        </>
      ) : members.length < 2 ? (
        <>
          <p className="muted small">Invite your partner so you share one map:</p>
          {inviteBlock}
        </>
      ) : null}

      <div className="share-box">
        {isGroup ? (
          <>
            <h3>Partner maps shown here</h3>
            <p className="muted small">Their places, ratings, notes and photos show up here live. Nobody can change them from this map. Ratings people add here stay on this map.</p>
            {linked.length === 0 && <p className="muted small">None yet.</p>}
          </>
        ) : (
          <>
            <h3>Share with a bigger group</h3>
            <p className="muted small">
              Show this map on a combined map with friends or family. Everything you add here shows up there right away. Nothing anyone does on the combined map changes this map.
            </p>
          </>
        )}
        <ul className="plain link-list">
          {linked.map((l) => (
            <li key={l.id} className="link-item">
              <MapIcon kind={isGroup ? 'partner' : 'group'} />
              <span className="grow"><b>{l.name}</b>{!isGroup && <span className="muted small"> · sharing live</span>}</span>
              {!isGroup && <button className="link-btn small" onClick={() => switchMap(l.id)}>Open</button>}
              <button className="link-btn small danger-text" disabled={busy} onClick={() => (isGroup ? unlink(map.id, l.id, l.name) : unlink(l.id, map.id, `this map on ${l.name}`))}>
                {isGroup ? 'Remove' : 'Stop sharing'}
              </button>
            </li>
          ))}
        </ul>
        {linkable.map((m) => (
          <button key={m.id} className="btn secondary block" disabled={busy} onClick={() => run(() => (isGroup ? api.linkMap(map.id, m.id) : api.linkMap(m.id, map.id)), 'Shared')}>
            <MapIcon kind={m.kind} /> {isGroup ? `Show ${m.name} here` : `Share into ${m.name}`}
          </button>
        ))}
        {!isGroup && (
          <button className="btn secondary block" disabled={busy} onClick={createCombined}><Plus size={18} /> Create a combined map</button>
        )}
        {error && <p className="error small">{error}</p>}
      </div>
    </section>
  );
}
