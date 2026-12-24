import type { Restaurant } from '../types';
import { PRICE_LABELS } from './format';

export interface Filters {
  minRating: number; // 0 = any
  cuisine: string; // '' = any
  price: number | null;
  favoritesOnly: boolean;
  status: 'all' | 'visited' | 'want_to_try';
  addedBy: 'all' | 'me' | 'partner';
}

export const EMPTY_FILTERS: Filters = { minRating: 0, cuisine: '', price: null, favoritesOnly: false, status: 'all', addedBy: 'all' };

/** Every filter that's on: what to call it, and the change that turns it off. */
export function activeFilters(f: Filters, partnerName: string): { key: string; label: string; off: Partial<Filters> }[] {
  const out: { key: string; label: string; off: Partial<Filters> }[] = [];
  if (f.favoritesOnly) out.push({ key: 'favorites', label: 'Favorites', off: { favoritesOnly: false } });
  if (f.status !== 'all') out.push({ key: 'status', label: f.status === 'visited' ? 'Been there' : 'Want to try', off: { status: 'all' } });
  if (f.minRating > 0) out.push({ key: 'rating', label: `Rated ${f.minRating}+`, off: { minRating: 0 } });
  if (f.cuisine) out.push({ key: 'cuisine', label: f.cuisine, off: { cuisine: '' } });
  if (f.price != null) out.push({ key: 'price', label: PRICE_LABELS[f.price], off: { price: null } });
  if (f.addedBy !== 'all') out.push({ key: 'added', label: `Added by ${f.addedBy === 'me' ? 'me' : partnerName}`, off: { addedBy: 'all' } });
  return out;
}

export function applyFilters(list: Restaurant[], f: Filters, userId: string | null): Restaurant[] {
  return list.filter((r) => {
    if (f.minRating > 0 && (r.combinedRating ?? 0) < f.minRating) return false;
    if (f.cuisine && (r.cuisine ?? '').toLowerCase() !== f.cuisine.toLowerCase()) return false;
    if (f.price != null && r.price_level !== f.price) return false;
    if (f.favoritesOnly && !r.is_favorite) return false;
    if (f.status !== 'all' && r.status !== f.status) return false;
    if (f.addedBy === 'me' && r.created_by !== userId) return false;
    if (f.addedBy === 'partner' && r.created_by === userId) return false;
    return true;
  });
}
