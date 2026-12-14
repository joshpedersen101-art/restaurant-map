import type { Profile, Restaurant } from '../types';

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => new Date().toISOString().slice(0, 10);

export function exportJSON(restaurants: Restaurant[], members: Profile[]) {
  // Ratings are listed inside each visit, plus the ones that weren't part of a visit.
  const data = restaurants.map(({ ratingByUser: _a, combinedRating: _b, averageRating: _c, lastVisitDate: _d, latestByUser: _e, ratings, ...r }) => ({
    ...r,
    ratings_without_visit: ratings.filter((x) => !x.visit_id),
  }));
  download(`food-map-${stamp()}.json`, JSON.stringify({ exported_at: new Date().toISOString(), members, restaurants: data }, null, 2), 'application/json');
}

const dishList = (dishes: Restaurant['visits'][number]['dishes']) =>
  dishes.map((d) => `${d.name}${d.rating != null ? ` (${d.rating}/10)` : ''}`).join('; ');

export function exportCSV(restaurants: Restaurant[], nameOf: (id: string) => string) {
  const cols = ['restaurant', 'status', 'cuisine', 'price', 'address', 'city', 'region', 'country', 'lat', 'lng', 'favorite', 'tags', 'place_notes', 'date', 'counted_as_visit', 'person', 'rating', 'food', 'service', 'atmosphere', 'value', 'notes', 'dishes'];
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows: unknown[][] = [];
  for (const r of restaurants) {
    const base = [r.name, r.status, r.cuisine, r.price_level, r.address, r.city, r.region, r.country, r.lat, r.lng, r.is_favorite, r.tags.join('; '), r.notes];
    if (!r.ratings.length && !r.visits.length) rows.push([...base, '', '', '', '', '', '', '', '', '', '']);
    // One row per rating; a visit nobody rated still gets a row for its dishes.
    for (const v of r.visits.filter((v) => v.ratings.length === 0)) {
      rows.push([...base, v.visit_date, 'yes', '', '', '', '', '', '', '', dishList(v.dishes)]);
    }
    for (const x of r.ratings) {
      const v = x.visit_id ? r.visits.find((v) => v.id === x.visit_id) : undefined;
      rows.push([...base, x.date, v ? 'yes' : 'no', nameOf(x.user_id), x.overall_rating, x.food_rating, x.service_rating, x.atmosphere_rating, x.value_rating, x.notes,
        v ? dishList(v.dishes) : '']);
    }
  }
  download(`food-map-${stamp()}.csv`, [cols, ...rows].map((r) => r.map(esc).join(',')).join('\n'), 'text/csv');
}
