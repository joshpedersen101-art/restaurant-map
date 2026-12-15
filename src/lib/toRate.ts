import type { Profile, Rating, Restaurant } from '../types';

export interface ToRate {
  r: Restaurant;
  /** The other person's latest rating that you haven't matched yet. */
  theirs: Rating;
  /** Where "Rate it" goes: their visit (to add yours to it), or a new visit. */
  to: string;
}

/**
 * Places someone else on this map has rated (been there) that you haven't rated yet, newest first.
 * Rating it adds yours to their visit, so the two of you share one visit.
 */
export function placesToRate(restaurants: Restaurant[], members: Profile[], userId: string | null): ToRate[] {
  if (!userId) return [];
  const others = new Set(members.map((m) => m.id).filter((id) => id !== userId));
  const out: ToRate[] = [];
  for (const r of restaurants) {
    if (r.status !== 'visited' || r.latestByUser[userId]) continue;
    const theirs = r.ratings.find((x) => others.has(x.user_id)); // ratings are newest first
    if (!theirs) continue;
    const visit = theirs.visit_id ? r.visits.find((v) => v.id === theirs.visit_id && !v.readOnly) : null;
    out.push({ r, theirs, to: visit ? `/restaurant/${r.id}/visit/${visit.id}?join=1` : `/restaurant/${r.id}/visit` });
  }
  return out.sort((a, b) => b.theirs.date.localeCompare(a.theirs.date));
}
