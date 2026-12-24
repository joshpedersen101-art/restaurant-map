/** Turns a server or network error into something a person can act on. The original goes to the console. */
export function friendlyMessage(e: { message: string; code?: string | null; status?: number | string } | null | undefined): string {
  const raw = e?.message ?? '';
  const code = String(e?.code ?? '');
  if (typeof navigator !== 'undefined' && !navigator.onLine) return "You're offline. Check your connection and try again.";
  if (/failed to fetch|load failed|networkerror|network request failed|fetch failed|timeout|timed out/i.test(raw)) return "Couldn't reach the server. Check your connection and try again.";
  if (code === 'P0001') return raw; // our own messages, written for people ("That invite code was not found")
  if (code === 'PGRST301' || code === 'PGRST303' || /jwt|refresh token/i.test(raw)) return 'Your sign-in expired. Log out in Settings and sign in again.';
  if (code === '42501' || /row-level security|permission denied|unauthorized/i.test(raw)) return "You don't have permission to change that.";
  if (code === '23505' || /duplicate key/i.test(raw)) return 'That was already added.';
  if (/exceeded the maximum allowed size|payload too large/i.test(raw)) return 'That photo is too big. Try a smaller one.';
  return 'Something went wrong on our end. Please try again.';
}

/** An Error with a readable message, made from a server error. */
export function toFriendly(e: { message: string; code?: string | null }): Error {
  console.error(e);
  return new Error(friendlyMessage(e));
}
