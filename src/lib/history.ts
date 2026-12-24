import type { NavigateFunction } from 'react-router-dom';

/**
 * Remembers which screen each step of the browser history was, so that after saving or deleting
 * we can step *back* to a screen you already had open instead of stacking a second copy of it
 * (which made Back need two taps).
 */
const KEY = 'nav-paths';
let paths: Record<number, string> = {};
try {
  paths = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
} catch { /* start empty */ }

/** Where we are in the history (react-router keeps this number on every step). */
const currentIndex = (): number | null => (typeof window.history.state?.idx === 'number' ? window.history.state.idx : null);

/** Call on every screen change. */
export function recordPath(pathname: string) {
  const i = currentIndex();
  if (i == null) return;
  paths[i] = pathname;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(paths));
  } catch { /* private mode: still works until the app is closed */ }
}

/** Back one step, or to the map if this is the first screen (e.g. opened from a link). */
export function goBack(navigate: NavigateFunction) {
  if ((currentIndex() ?? 0) > 0) navigate(-1);
  else navigate('/', { replace: true });
}

/** Done with a form: return to the screen it was opened from if that's one of `targets`, else replace the form with the first one. */
export function finishTo(navigate: NavigateFunction, ...targets: string[]) {
  const i = currentIndex();
  if (i != null) {
    // Skip steps that belong to this same screen (an open pop-up adds one).
    let j = i - 1;
    while (j >= 0 && paths[j] === paths[i]) j--;
    if (j >= 0 && targets.includes(paths[j])) return navigate(j - i);
  }
  navigate(targets[0], { replace: true });
}

/** This place is gone: return to the last screen that wasn't about it (Rankings, the map…). */
export function leavePlace(navigate: NavigateFunction, restaurantId: string) {
  const i = currentIndex();
  if (i != null) {
    let j = i - 1;
    while (j >= 0 && paths[j]?.startsWith(`/restaurant/${restaurantId}`)) j--;
    if (j >= 0 && paths[j]) return navigate(j - i);
  }
  navigate('/', { replace: true });
}
