import type { Restaurant } from '../types';

/**
 * Where tapping someone's score goes (same from the map and the restaurant page): their latest visit,
 * or their rating without a visit, or a new visit with their rating started if they haven't rated it here.
 */
export function ratingEditorPath(r: Restaurant, uid: string) {
  const x = r.latestByUser[uid];
  if (x && !x.readOnly) return x.visit_id ? `/restaurant/${r.id}/visit/${x.visit_id}?who=${uid}` : `/restaurant/${r.id}/rating/${x.id}`;
  return `/restaurant/${r.id}/visit?who=${uid}`;
}
