import type { Restaurant } from '../types';

export interface Filters {
  minRating: number; // 0 = any
  cuisine: string; // '' = any
  price: number | null;
  favoritesOnly: boolean;
  status: 'all' | 'visited' | 'want_to_try';
  addedBy: 'all' | 'me' | 'partner';
}

export const EMPTY_FILTERS: Filters = { minRating: 0, cuisine: '', price: null, favoritesOnly: false, status: 'all', addedBy: 'all' };

export function countActive(f: Filters): number {
  return [f.minRating > 0, !!f.cuisine, f.price != null, f.favoritesOnly, f.status !== 'all', f.addedBy !== 'all'].filter(Boolean).length;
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
