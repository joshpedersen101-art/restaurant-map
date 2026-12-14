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
  const data = restaurants.map(({ ratingByUser: _a, combinedRating: _b, averageRating: _c, lastVisitDate: _d, ...r }) => r);
  download(`food-map-${stamp()}.json`, JSON.stringify({ exported_at: new Date().toISOString(), members, restaurants: data }, null, 2), 'application/json');
}

export function exportCSV(restaurants: Restaurant[], nameOf: (id: string) => string) {
  const cols = ['restaurant', 'status', 'cuisine', 'price', 'address', 'city', 'region', 'country', 'lat', 'lng', 'favorite', 'tags', 'visit_date', 'person', 'rating', 'food', 'service', 'atmosphere', 'value', 'notes', 'dishes'];
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows: unknown[][] = [];
  for (const r of restaurants) {
    const base = [r.name, r.status, r.cuisine, r.price_level, r.address, r.city, r.region, r.country, r.lat, r.lng, r.is_favorite, r.tags.join('; ')];
    if (!r.visits.length) rows.push([...base, '', '', '', '', '', '', '', '', '']);
    for (const v of r.visits) {
      rows.push([...base, v.visit_date, nameOf(v.user_id), v.overall_rating, v.food_rating, v.service_rating, v.atmosphere_rating, v.value_rating, v.notes,
        v.dishes.map((d) => `${d.name}${d.rating != null ? ` (${d.rating}/10)` : ''}`).join('; ')]);
    }
  }
  download(`food-map-${stamp()}.csv`, [cols, ...rows].map((r) => r.map(esc).join(',')).join('\n'), 'text/csv');
}
