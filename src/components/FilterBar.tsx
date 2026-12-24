import { useMemo, useState, type ReactNode } from 'react';
import { Bookmark, Heart, SlidersHorizontal, Star, X } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { MapSwitcher } from './MapSwitcher';
import { useFilters } from '../hooks/useFilters';
import { useAppData } from '../hooks/useAppData';
import { activeFilters, applyFilters, EMPTY_FILTERS, type Filters } from '../lib/filters';
import { PRICE_LABELS, priceLabel } from '../lib/format';

/** Extra choices a screen adds to the Filters pop-up (Rankings: whose scores, and where). */
export interface ExtraFilters {
  fields: ReactNode;
  active: { key: string; label: string; clear: () => void }[];
  reset: () => void;
}

/**
 * Filter chips, plus a line naming every filter that's on, each with its own ✕.
 * Pass shown/total if the screen narrows the list in other ways too (search, city…).
 */
export function FilterBar({ shown, total, extra }: { shown?: number; total?: number; extra?: ExtraFilters }) {
  const { filters, setFilters } = useFilters();
  const { restaurants, partner, userId, priceBreaks, loadState } = useAppData();
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });
  const active = [
    ...(extra?.active ?? []),
    ...activeFilters(filters, partner?.display_name || 'your partner').map((f) => ({ ...f, clear: () => set(f.off) })),
  ];
  const n = active.length;
  const reset = () => {
    setFilters(EMPTY_FILTERS);
    extra?.reset();
  };
  const cuisines = useMemo(() => [...new Set(restaurants.map((r) => r.cuisine).filter(Boolean) as string[])].sort(), [restaurants]);
  const count = shown ?? applyFilters(restaurants, filters, userId).length;

  return (
    <>
      <div className="chips" role="toolbar" aria-label="Filters">
        <MapSwitcher />
        <button className={`chip ${n ? 'on' : ''}`} onClick={() => setOpen(true)}><SlidersHorizontal size={16} /> Filters{n ? ` (${n})` : ''}</button>
        <button className={`chip ${filters.favoritesOnly ? 'on' : ''}`} aria-pressed={filters.favoritesOnly} onClick={() => set({ favoritesOnly: !filters.favoritesOnly })}><Heart size={16} /> Favorites</button>
        <button className={`chip ${filters.status === 'want_to_try' ? 'on' : ''}`} aria-pressed={filters.status === 'want_to_try'} onClick={() => set({ status: filters.status === 'want_to_try' ? 'all' : 'want_to_try' })}><Bookmark size={16} /> Want to try</button>
        <button className={`chip ${filters.minRating === 8 ? 'on' : ''}`} aria-pressed={filters.minRating === 8} onClick={() => set({ minRating: filters.minRating === 8 ? 0 : 8 })}><Star size={16} /> 8+</button>
      </div>
      {n > 0 && loadState === 'ready' && (
        <div className="applied">
          <span className="applied-count" role="status">Showing <b>{count} of {total ?? restaurants.length}</b></span>
          {active.map((f) => (
            <button key={f.key} className="applied-chip" onClick={f.clear} aria-label={`Remove filter: ${f.label}`}>{f.label} <X size={14} /></button>
          ))}
          {n > 1 && <button className="applied-clear" onClick={reset}>Clear all</button>}
        </div>
      )}
      <BottomSheet open={open} onClose={() => setOpen(false)} label="Filters">
        <h2>Filters</h2>
        <div className="form filter-form">
          {extra?.fields}
          <label className="field">
            <span>Minimum rating</span>
            <select value={filters.minRating} onChange={(e) => set({ minRating: Number(e.target.value) })}>
              <option value={0}>Any</option>
              {[5, 6, 7, 8, 9].map((v) => <option key={v} value={v}>{v}+</option>)}
            </select>
          </label>
          <label className="field">
            <span>Cuisine</span>
            <select value={filters.cuisine} onChange={(e) => set({ cuisine: e.target.value })}>
              <option value="">Any</option>
              {cuisines.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Price</span>
            <select value={filters.price ?? ''} onChange={(e) => set({ price: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">Any</option>
              {PRICE_LABELS.map((p, i) => <option key={p} value={i}>{priceLabel(i, priceBreaks)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Status</span>
            <select value={filters.status} onChange={(e) => set({ status: e.target.value as Filters['status'] })}>
              <option value="all">Everything</option>
              <option value="visited">Been there</option>
              <option value="want_to_try">Want to try</option>
            </select>
          </label>
          <label className="field">
            <span>Added by</span>
            <select value={filters.addedBy} onChange={(e) => set({ addedBy: e.target.value as Filters['addedBy'] })}>
              <option value="all">Both of us</option>
              <option value="me">Me</option>
              <option value="partner">{partner?.display_name || 'Partner'}</option>
            </select>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={filters.favoritesOnly} onChange={(e) => set({ favoritesOnly: e.target.checked })} />
            <span>Favorites only</span>
          </label>
        </div>
        <div className="filter-actions">
          <button className="btn secondary" onClick={reset} disabled={!n}>Reset</button>
          <button className="btn grow" onClick={() => setOpen(false)}>{count === 0 ? 'No places match' : `Show ${count} place${count === 1 ? '' : 's'}`}</button>
        </div>
      </BottomSheet>
    </>
  );
}
