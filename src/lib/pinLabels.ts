/** Below this zoom the map shows scores only. */
export const NAME_ZOOM = 13;

const NAME_FONT = '700 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
export const NAME_MAX = 124; // px; longer names are cut with "…" (keep in step with .pin-name in styles.css)

type LatLng = { lat: number; lng: number };
type Box = { l: number; r: number; t: number; b: number };
export type LabelPlace = LatLng & { id: string; name: string; score: number | null };

/** Where a spot lands in pixels at this zoom (the same projection Google Maps uses). */
function toPixels({ lat, lng }: LatLng, zoom: number) {
  const size = 256 * 2 ** zoom;
  const s = Math.min(0.9999, Math.max(-0.9999, Math.sin((lat * Math.PI) / 180)));
  return { x: size * (0.5 + lng / 360), y: size * (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) };
}

let ctx: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string): number {
  if (ctx === undefined) {
    ctx = document.createElement('canvas').getContext('2d');
    if (ctx) ctx.font = NAME_FONT;
  }
  return Math.min(NAME_MAX, ctx ? ctx.measureText(text).width : text.length * 7);
}

const overlaps = (a: Box, b: Box) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/**
 * Which pins have room to show their name. The best-rated place picks first; a name that would cover
 * another pin, a numbered bubble or a name already placed is left off.
 */
export function namesThatFit(places: LabelPlace[], bubbles: LatLng[], zoom: number, measure = textWidth): Set<string> {
  const out = new Set<string>();
  if (zoom < NAME_ZOOM) return out;
  const spots = places.map((p) => ({ p, ...toPixels(p, zoom) }));
  const pins: (Box & { id?: string })[] = spots.map(({ p, x, y }) => ({ id: p.id, l: x - 23, r: x + 23, t: y - 42, b: y }));
  for (const b of bubbles) {
    const { x, y } = toPixels(b, zoom);
    pins.push({ l: x - 26, r: x + 26, t: y - 52, b: y });
  }
  const placed: Box[] = [];
  spots.sort((a, b) => (b.p.score ?? -1) - (a.p.score ?? -1) || a.p.name.localeCompare(b.p.name));
  for (const { p, x, y } of spots) {
    const half = measure(p.name) / 2 + 3;
    const box = { l: x - half, r: x + half, t: y + 1, b: y + 19 };
    if (pins.some((q) => q.id !== p.id && overlaps(box, q)) || placed.some((q) => overlaps(box, q))) continue;
    placed.push(box);
    out.add(p.id);
  }
  return out;
}
