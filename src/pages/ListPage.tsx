import { useEffect, useMemo, useState } from 'react';
import { CircleCheck, List, PencilLine, Search, Trophy, UtensilsCrossed } from 'lucide-react';
import { Link, useNavigationType } from 'react-router-dom';
import { Header } from '../components/Header';
import { FilterBar, type ExtraFilters } from '../components/FilterBar';
import { ErrorNote, ListSkeleton, LoadFailed } from '../components/LoadState';
import { PlaceName, PlaceRow, PlaceThumb } from '../components/PlaceRow';
import { RatingBadge } from '../components/Rating';
import { DeletePlaceSheet, HoldableLink, canDeletePlace } from '../components/DeletePlace';
import { useAppData } from '../hooks/useAppData';
import { useFilters } from '../hooks/useFilters';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSettings } from '../hooks/useSettings';
import { applyFilters } from '../lib/filters';
import { distanceKm, formatDate, formatDistance } from '../lib/format';
import { placesToRate } from '../lib/toRate';
import type { Restaurant } from '../types';

type Sort = 'rating' | 'recent' | 'visits' | 'distance' | 'name';
type Scope = 'all' | 'city' | 'region' | 'country';
type Who = 'combined' | 'me' | 'partner';
const SCOPE_NAMES: Record<Exclude<Scope, 'all'>, string> = { city: 'city', region: 'state / region', country: 'country' };

interface View { mode: 'rankings' | 'all' | 'torate'; query: string; sort: Sort; scope: Scope; scopeValue: string; who: Who }
const DEFAULT_VIEW: View = { mode: 'rankings', query: '', sort: 'rating', scope: 'all', scopeValue: '', who: 'combined' };
// How you left Rankings, so Back from a place brings back the same tab, search and sort.
let lastView: { mapId: string | null; view: View } | null = null;

export function ListPage() {
  const { map, restaurants, userId, partner, members, nameOf, loadState } = useAppData();
  const cameBack = useNavigationType() === 'POP';
  const [start] = useState<View>(() => (cameBack && lastView && lastView.mapId === (map?.id ?? null) ? lastView.view : DEFAULT_VIEW));
  const { filters } = useFilters();
  const { position, denied, request } = useGeolocation();
  const { units } = useSettings();
  const [mode, setMode] = useState(start.mode);
  const [query, setQuery] = useState(start.query);
  const [sort, setSort] = useState<Sort>(start.sort);
  const [scope, setScope] = useState<Scope>(start.scope);
  const [scopeValue, setScopeValue] = useState(start.scopeValue);
  const [who, setWho] = useState<Who>(start.who);
  const mapId = map?.id ?? null;
  useEffect(() => {
    lastView = { mapId, view: { mode, query, sort, scope, scopeValue, who } };
  }, [mapId, mode, query, sort, scope, scopeValue, who]);
  const [deleting, setDeleting] = useState<Restaurant | null>(null);
  const [askDelete, setAskDelete] = useState(false);

  const scoreOf = (r: Restaurant): number | null =>
    who === 'combined' ? r.combinedRating : who === 'me' ? (userId ? r.ratingByUser[userId] ?? null : null) : partner ? r.ratingByUser[partner.id] ?? null : null;

  const scopeOptions = useMemo(() => {
    if (scope === 'all') return [];
    return [...new Set(restaurants.map((r) => r[scope]).filter(Boolean) as string[])].sort();
  }, [restaurants, scope]);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return restaurants;
    return restaurants.filter((r) => [r.name, r.city, r.cuisine, r.address, r.notes, ...r.tags, ...r.ratings.map((x) => x.notes ?? '')].some((s) => s?.toLowerCase().includes(q)));
  }, [restaurants, query]);
  // Everything on this tab, before the filter chips hide any.
  const all = useMemo(() => {
    let xs = found;
    if (mode === 'rankings') {
      xs = xs.filter((r) => r.status === 'visited' && scoreOf(r) != null);
      if (scope !== 'all' && scopeValue) xs = xs.filter((r) => (r[scope] ?? '') === scopeValue);
      return [...xs].sort((a, b) => (scoreOf(b) ?? 0) - (scoreOf(a) ?? 0) || a.name.localeCompare(b.name));
    }
    const cmp: Record<Sort, (a: Restaurant, b: Restaurant) => number> = {
      rating: (a, b) => (b.combinedRating ?? -1) - (a.combinedRating ?? -1),
      recent: (a, b) => (b.lastVisitDate ?? b.created_at).localeCompare(a.lastVisitDate ?? a.created_at),
      visits: (a, b) => b.visits.length - a.visits.length,
      distance: (a, b) => (position ? distanceKm(position, a) - distanceKm(position, b) : 0),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return [...xs].sort(cmp[sort]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, userId, mode, sort, scope, scopeValue, who, position, partner]);
  const list = useMemo(() => applyFilters(all, filters, userId), [all, filters, userId]);
  const total = mode === 'rankings' ? found.filter((r) => r.status === 'visited' && r.combinedRating != null).length : found.length;

  // Whose scores and where: part of the Filters pop-up while you're on Top.
  const extra: ExtraFilters | undefined = mode !== 'rankings' ? undefined : {
    fields: (
      <>
        <label className="field">
          <span>Whose ranking</span>
          <select value={who} onChange={(e) => setWho(e.target.value as Who)}>
            <option value="combined">Combined</option>
            <option value="me">Mine</option>
            {partner && <option value="partner">{partner.display_name}'s</option>}
          </select>
        </label>
        <div className="row gap">
          <label className="field grow">
            <span>Where</span>
            <select value={scope} onChange={(e) => { setScope(e.target.value as Scope); setScopeValue(''); }}>
              <option value="all">Everywhere</option>
              <option value="city">One city</option>
              <option value="region">One state / region</option>
              <option value="country">One country</option>
            </select>
          </label>
          {scope !== 'all' && (
            <label className="field grow">
              <span>Which {SCOPE_NAMES[scope]}</span>
              <select value={scopeValue} onChange={(e) => setScopeValue(e.target.value)}>
                <option value="">Choose…</option>
                {scopeOptions.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          )}
        </div>
      </>
    ),
    active: [
      ...(who !== 'combined' ? [{ key: 'who', label: who === 'me' ? 'My ranking' : `${partner?.display_name ?? 'Partner'}'s ranking`, clear: () => setWho('combined') }] : []),
      ...(scope !== 'all' && scopeValue ? [{ key: 'where', label: scopeValue, clear: () => { setScope('all'); setScopeValue(''); } }] : []),
    ],
    reset: () => { setWho('combined'); setScope('all'); setScopeValue(''); },
  };

  const toRate = useMemo(() => placesToRate(restaurants, members, userId), [restaurants, members, userId]);
  const raters = [...new Set(toRate.map((x) => nameOf(x.theirs.user_id)))].join(' & ');

  const title = mode === 'rankings'
    ? `${who === 'combined' ? 'Our' : who === 'me' ? 'My' : `${partner?.display_name ?? 'Partner'}'s`} top ${filters.cuisine || 'spots'}${scope !== 'all' && scopeValue ? ` in ${scopeValue}` : ''}`
    : `${list.length} place${list.length === 1 ? '' : 's'}`;

  return (
    <div className="page with-tabs">
      <Header title="Rankings" back={false} />
      <div className="content">
        <div className="segmented">
          <button className={mode === 'rankings' ? 'on' : ''} aria-pressed={mode === 'rankings'} onClick={() => setMode('rankings')}><Trophy size={16} /> Top</button>
          <button className={mode === 'all' ? 'on' : ''} aria-pressed={mode === 'all'} onClick={() => setMode('all')}><List size={16} /> All places</button>
          <button className={mode === 'torate' ? 'on' : ''} aria-pressed={mode === 'torate'} onClick={() => setMode('torate')} aria-label={`To rate: ${toRate.length}`}>
            <PencilLine size={16} /> To rate{toRate.length > 0 && <span className="count-badge">{toRate.length}</span>}
          </button>
        </div>
        <ErrorNote />
        {mode === 'torate' && (
          <>
            <h2 className="section-title">Been there, not rated by you</h2>
            <p className="muted small">Places {raters || 'your partner'} rated that you haven't yet. Your rating gets added to their visit.</p>
            {loadState === 'loading' && <ListSkeleton rows={3} />}
            {loadState === 'failed' && <LoadFailed />}
            {loadState === 'ready' && toRate.length === 0 && (
              <div className="empty"><CircleCheck size={36} aria-hidden /><b>You're all caught up</b><p className="muted">Nothing left to rate right now.</p></div>
            )}
            <ol className="list">
              {toRate.map(({ r, theirs, to }) => (
                <li key={r.id}>
                  <div className="list-item to-rate-item">
                    <Link to={`/restaurant/${r.id}`} className="to-rate-link">
                      <PlaceThumb r={r} />
                      <div className="list-main">
                        <div className="list-title"><PlaceName r={r} /></div>
                        <div className="muted small">{nameOf(theirs.user_id)} rated it <b>{theirs.overall_rating}</b> · {formatDate(theirs.date)}</div>
                        {theirs.notes && <div className="muted small to-rate-note">“{theirs.notes}”</div>}
                      </div>
                    </Link>
                    <Link to={to} className="btn small">Rate it</Link>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
        {mode !== 'torate' && (<>
        <div className="search-box inline">
          <Search size={20} className="muted" aria-hidden />
          <input type="search" placeholder="Search our places, notes, tags…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search saved places" />
        </div>
        <FilterBar shown={list.length} total={total} extra={extra} />

        {loadState === 'loading' && <><h2 className="section-title">Loading your places…</h2><ListSkeleton /></>}
        {loadState === 'failed' && <LoadFailed />}
        {loadState === 'ready' && (<>
        <div className="list-head">
          <h2>{title}</h2>
          {mode === 'all' && (
            <select id="sort" aria-label="Sort by" value={sort} onChange={(e) => { const v = e.target.value as Sort; setSort(v); if (v === 'distance') request(); }}>
              <option value="rating">Highest rated</option>
              <option value="recent">Most recent</option>
              <option value="visits">Most visited</option>
              <option value="distance">Closest to me</option>
              <option value="name">A–Z</option>
            </select>
          )}
        </div>
        {mode === 'all' && sort === 'distance' && !position && (
          <p className="muted small">{denied ? "Location is off for this app, so these aren't sorted by distance. Turn it on in your phone settings." : 'Finding where you are…'}</p>
        )}
        {list.length === 0 && (restaurants.length === 0 ? (
          <div className="empty">
            <UtensilsCrossed size={36} aria-hidden />
            <b>No restaurants yet</b>
            <p className="muted">Add the first place you've eaten, or one you want to try.</p>
            <Link className="btn" to="/">Add one from the map</Link>
          </div>
        ) : (
          <p className="muted">Nothing matches. Try different filters.</p>
        ))}
        <ol className="list">
          {list.map((r, i) => (
            <li key={r.id}>
              <HoldableLink to={`/restaurant/${r.id}`} className="list-item" onHold={canDeletePlace(r, userId) ? () => { setDeleting(r); setAskDelete(true); } : undefined}>
                {mode === 'rankings' && <span className={`rank rank-${i + 1}`}>#{i + 1}</span>}
                <PlaceRow r={r} extra={mode === 'all' && sort === 'distance' && position && formatDistance(distanceKm(position, r), units)} />
                {r.status === 'visited' && <RatingBadge value={mode === 'rankings' ? scoreOf(r) : r.combinedRating} />}
              </HoldableLink>
            </li>
          ))}
        </ol>
        {list.some((r) => canDeletePlace(r, userId)) && <p className="muted small hold-tip">Added the wrong place? Hold it down to delete it.</p>}
        </>)}
        <DeletePlaceSheet r={deleting} open={askDelete} onClose={() => setAskDelete(false)} />
        </>)}
      </div>
    </div>
  );
}
