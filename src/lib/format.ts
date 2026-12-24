export type Units = 'mi' | 'km';

export function formatRating(r: number | null | undefined): string {
  if (r == null) return '–';
  // 8 → "8", 7.5 → "7.5", 7.25 → "7.25"
  return String(Math.round(Number(r) * 100) / 100);
}

/** Color for a 1–10 rating: under 5 red, 5–7.4 yellow, 7.5–8.9 green, 9 and up deep green. */
export function ratingTone(r: number | null | undefined): 'low' | 'mid' | 'high' | 'top' | 'none' {
  if (r == null) return 'none';
  if (r < 5) return 'low';
  if (r < 7.5) return 'mid';
  if (r < 9) return 'high';
  return 'top';
}

export const PRICE_LABELS = ['Free', '$', '$$', '$$$', '$$$$'];

/** Per-person cutoffs between $, $$, $$$ and $$$$ (in dollars). */
export type PriceBreaks = [number, number, number];
export const DEFAULT_PRICE_BREAKS: PriceBreaks = [10, 20, 40];

export const isValidPriceBreaks = (b: unknown): b is PriceBreaks =>
  Array.isArray(b) && b.length === 3 && b.every((n) => Number.isInteger(n) && n > 0) && b[0] < b[1] && b[1] < b[2];

/** "under $10", "$10–20", "$20–40", "$40+" */
export function priceRange(p: number, [a, b, c]: PriceBreaks): string {
  return ['free', `under $${a}`, `$${a}–${b}`, `$${b}–${c}`, `$${c}+`][p] ?? '';
}

/**
 * Which of your price levels a per-person price falls in (using the middle of Google's range).
 * $ = under the first cutoff, $$ = up to the second, $$$ = up to the third, $$$$ = above.
 */
export function levelForPrice(perPerson: number, [a, b, c]: PriceBreaks): number {
  if (perPerson < a) return 1;
  if (perPerson <= b) return 2;
  if (perPerson <= c) return 3;
  return 4;
}

/** "$10–20 per person" from Google's range. */
export function formatPriceHint(h: { start: number; end: number | null; currency: string }): string {
  const sym = h.currency === 'USD' ? '$' : `${h.currency} `;
  const n = (x: number) => String(Math.round(x));
  return h.end != null ? `${sym}${n(h.start)}–${n(h.end)} per person` : `${sym}${n(h.start)}+ per person`;
}

/** "$$ ($10–20)" */
export function priceLabel(p: number, breaks: PriceBreaks): string {
  return p === 0 ? 'Free' : `${PRICE_LABELS[p]} (${priceRange(p, breaks)})`;
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return '';
  // Dates are stored as YYYY-MM-DD; parse as a local date so it doesn't shift a day.
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Distance between two points in km (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number, units: Units): string {
  const v = units === 'mi' ? km * 0.621371 : km;
  const label = units === 'mi' ? 'mi' : 'km';
  if (v < 0.1) return units === 'mi' ? `${Math.round(km * 3280.84)} ft` : `${Math.round(km * 1000)} m`;
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${label}`;
}

export function directionsUrl(r: { lat: number; lng: number; name: string; google_place_id: string | null }, app: 'google' | 'apple') {
  if (app === 'apple') return `https://maps.apple.com/?daddr=${r.lat},${r.lng}&q=${encodeURIComponent(r.name)}`;
  const base = `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`;
  return r.google_place_id ? `${base}&destination_place_id=${encodeURIComponent(r.google_place_id)}` : base;
}

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
