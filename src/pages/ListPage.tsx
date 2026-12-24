import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { Header } from '../components/Header';
import { FilterBar } from '../components/FilterBar';
import { PhotoImg } from '../components/PhotoImg';
import { RatingBadge } from '../components/Rating';
import { DeletePlaceSheet, HoldableLink, canDeletePlace } from '../components/DeletePlace';
import { useFormatPrice, useAppData } from '../hooks/useAppData';
import { useFilters } from '../hooks/useFilters';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSettings } from '../hooks/useSettings';
import { applyFilters } from '../lib/filters';
import { cuisineEmoji } from '../lib/cuisine';
import { distanceKm, formatDate, formatDistance } from '../lib/format';
import { placesToRate } from '../lib/toRate';
import type { Restaurant } from '../types';

type Sort = 'rating' | 'recent' | 'visits' | 'distance' | 'name';
type Scope = 'all' | 'city' | 'region' | 'country' | 'cuisine';
type Who = 'combined' | 'me' | 'partner';

interface View { mode: 'rankings' | 'all' | 'torate'; query: string; sort: Sort; scope: Scope; scopeValue: string; who: Who }
const DEFAULT_VIEW: View = { mode: 'rankings', query: '', sort: 'rating', scope: 'all', scopeValue: '', who: 'combined' };
// How you left Rankings, so Back from a place brings back the same tab, search and sort.
let lastView: { mapId: string | null; view: View } | null = null;

export function ListPage() {
  const { map, restaurants, userId, partner, members, nameOf } = useAppData();
  const cameBack = useNavigationType() === 'POP';
  const [start] = useState<View>(() => (cameBack && lastView && lastView.mapId === (map?.id ?? null) ? lastView.view : DEFAULT_VIEW));
  const { filters } = useFilters();
  const { position } = useGeolocation();
  const { units } = useSettings();
  const formatPrice = useFormatPrice();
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

  // Everything on this tab (after search and city), before the filter chips hide any.
  const all = useMemo(() => {
    let xs = restaurants;
    const q = query.trim().toLowerCase();
    if (q) xs = xs.filter((r) => [r.name, r.city, r.cuisine, r.address, r.notes, ...r.tags, ...r.ratings.map((x) => x.notes ?? '')].some((s) => s?.toLowerCase().includes(q)));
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
  }, [restaurants, userId, query, mode, sort, scope, scopeValue, who, position, partner]);
  const list = useMemo(() => applyFilters(all, filters, userId), [all, filters, userId]);

  const toRate = useMemo(() => placesToRate(restaurants, members, userId), [restaurants, members, userId]);
  const raters = [...new Set(toRate.map((x) => nameOf(x.theirs.user_id)))].join(' & ');

  const title = mode === 'rankings'
    ? `${who === 'combined' ? 'Our' : who === 'me' ? 'My' : `${partner?.display_name ?? 'Partner'}'s`} top ${filters.cuisine || (scope === 'cuisine' && scopeValue) || 'spots'}${scope !== 'all' && scope !== 'cuisine' && scopeValue ? ` in ${scopeValue}` : ''}`
    : `${list.length} place${list.length === 1 ? '' : 's'}`;

  return (
    <div className="page with-tabs">
      <Header title="Rankings" back={false} />
      <div className="content">
        <div className="segmented">
          <button className={mode === 'rankings' ? 'on' : ''} onClick={() => setMode('rankings')}>🏆 Top</button>
          <button className={mode === 'all' ? 'on' : ''} onClick={() => setMode('all')}>📋 All places</button>
          <button className={mode === 'torate' ? 'on' : ''} onClick={() => setMode('torate')} aria-label={`To rate: ${toRate.length}`}>
            📝 To rate{toRate.length > 0 && <span className="count-badge">{toRate.length}</span>}
          </button>
        </div>
        {mode === 'torate' && (
          <>
            <h2 className="section-title">Been there, not rated by you</h2>
            <p className="muted small">Places {raters || 'your partner'} rated that you haven't yet. Your rating gets added to their visit.</p>
            {toRate.length === 0 && <p className="muted">🎉 You're all caught up.</p>}
            <ol className="list">
              {toRate.map(({ r, theirs, to }) => (
                <li key={r.id}>
                  <div className="list-item to-rate-item">
                    <Link to={`/restaurant/${r.id}`} className="to-rate-link">
                      {r.photos[0] ? <PhotoImg photo={r.photos[0]} className="list-thumb" /> : <span className="list-thumb emoji" aria-hidden>{cuisineEmoji(r.cuisine)}</span>}
                      <div className="list-main">
                        <div className="list-title">{r.name}</div>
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
          <span aria-hidden>🔍</span>
          <input type="search" placeholder="Search our places, notes, tags…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search saved places" />
        </div>
        <FilterBar shown={list.length} total={all.length} />

        {mode === 'rankings' ? (
          <div className="row gap wrap controls">
            <select value={who} onChange={(e) => setWho(e.target.value as Who)} aria-label="Whose ranking">
              <option value="combined">Combined</option>
              <option value="me">Mine</option>
              {partner && <option value="partner">{partner.display_name}'s</option>}
            </select>
            <select value={scope} onChange={(e) => { setScope(e.target.value as Scope); setScopeValue(''); }} aria-label="Rank within">
              <option value="all">Everywhere</option>
              <option value="city">By city</option>
              <option value="region">By state / region</option>
              <option value="country">By country</option>
              <option value="cuisine">By cuisine</option>
            </select>
            {scope !== 'all' && (
              <select value={scopeValue} onChange={(e) => setScopeValue(e.target.value)} aria-label="Choose">
                <option value="">Choose…</option>
                {scopeOptions.map((o) => <option key={o}>{o}</option>)}
              </select>
            )}
          </div>
        ) : (
          <div className="row gap controls">
            <label className="muted small" htmlFor="sort">Sort</label>
            <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="rating">Highest rated</option>
              <option value="recent">Most recent</option>
              <option value="visits">Most visited</option>
              <option value="distance" disabled={!position}>Closest to me</option>
              <option value="name">A–Z</option>
            </select>
          </div>
        )}

        <h2 className="section-title">{title}</h2>
        {list.length === 0 && (
          <p className="muted">{restaurants.length === 0 ? 'No restaurants yet. Add your first one from the map!' : 'Nothing matches. Try different filters.'}</p>
        )}
        <ol className="list">
          {list.map((r, i) => (
            <li key={r.id}>
              <HoldableLink to={`/restaurant/${r.id}`} className="list-item" onHold={canDeletePlace(r, userId) ? () => { setDeleting(r); setAskDelete(true); } : undefined}>
                {mode === 'rankings' && <span className={`rank rank-${i + 1}`}>#{i + 1}</span>}
                {r.photos[0] ? <PhotoImg photo={r.photos[0]} className="list-thumb" /> : <span className="list-thumb emoji" aria-hidden>{cuisineEmoji(r.cuisine)}</span>}
                <div className="list-main">
                  <div className="list-title">{r.is_favorite && '❤️ '}{r.name}</div>
                  <div className="muted small">
                    {[r.cuisine, formatPrice(r.price_level), r.city, position && sort === 'distance' && formatDistance(distanceKm(position, r), units)].filter(Boolean).join(' · ')}
                  </div>
                  <div className="muted small">
                    {r.status === 'want_to_try' ? '🔖 Want to try' : `${r.visits.length} visit${r.visits.length === 1 ? '' : 's'} · last ${formatDate(r.lastVisitDate)}`}
                  </div>
                </div>
                {r.status === 'visited' && <RatingBadge value={mode === 'rankings' ? scoreOf(r) : r.combinedRating} />}
              </HoldableLink>
            </li>
          ))}
        </ol>
        {list.some((r) => canDeletePlace(r, userId)) && <p className="muted small hold-tip">Added the wrong place? Hold it down to delete it.</p>}
        <DeletePlaceSheet r={deleting} open={askDelete} onClose={() => setAskDelete(false)} />
        </>)}
      </div>
    </div>
  );
}
