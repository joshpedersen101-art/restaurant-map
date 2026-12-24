import { useMemo, useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { MapSwitcher } from './MapSwitcher';
import { useFilters } from '../hooks/useFilters';
import { useAppData } from '../hooks/useAppData';
import { applyFilters, countActive, EMPTY_FILTERS, type Filters } from '../lib/filters';
import { PRICE_LABELS, priceLabel } from '../lib/format';

/**
 * Filter chips, plus a "Showing 1 of 9 · Clear filters" line whenever a filter is hiding something.
 * Pass shown/total if the screen narrows the list in other ways too (search, city…).
 */
export function FilterBar({ shown, total }: { shown?: number; total?: number }) {
  const { filters, setFilters } = useFilters();
  const { restaurants, partner, userId } = useAppData();
  const { priceBreaks } = useAppData();
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });
  const n = countActive(filters);
  const cuisines = useMemo(() => [...new Set(restaurants.map((r) => r.cuisine).filter(Boolean) as string[])].sort(), [restaurants]);

  return (
    <>
      <div className="chips" role="toolbar" aria-label="Filters">
        <MapSwitcher />
        <button className={`chip ${n ? 'on' : ''}`} onClick={() => setOpen(true)}>⚙️ Filters{n ? ` (${n})` : ''}</button>
        <button className={`chip ${filters.favoritesOnly ? 'on' : ''}`} aria-pressed={filters.favoritesOnly} onClick={() => set({ favoritesOnly: !filters.favoritesOnly })}>❤️ Favorites</button>
        <button className={`chip ${filters.status === 'want_to_try' ? 'on' : ''}`} aria-pressed={filters.status === 'want_to_try'} onClick={() => set({ status: filters.status === 'want_to_try' ? 'all' : 'want_to_try' })}>🔖 Want to try</button>
        <button className={`chip ${filters.minRating === 8 ? 'on' : ''}`} aria-pressed={filters.minRating === 8} onClick={() => set({ minRating: filters.minRating === 8 ? 0 : 8 })}>⭐ 8+</button>
      </div>
      {n > 0 && restaurants.length > 0 && (
        <div className="filter-note" role="status">
          <span>Filtered: showing <b>{shown ?? applyFilters(restaurants, filters, userId).length} of {total ?? restaurants.length}</b></span>
          <button className="filter-clear" onClick={() => setFilters(EMPTY_FILTERS)}>Clear</button>
        </div>
      )}
      <BottomSheet open={open} onClose={() => setOpen(false)} label="Filters">
        <h2>Filters</h2>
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
        <div className="row gap end">
          <button className="btn secondary" onClick={() => setFilters(EMPTY_FILTERS)}>Reset</button>
          <button className="btn" onClick={() => setOpen(false)}>Done</button>
        </div>
      </BottomSheet>
    </>
  );
}
