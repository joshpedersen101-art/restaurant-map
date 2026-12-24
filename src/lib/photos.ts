import { signPhotoUrls } from './api';

/**
 * Photos added from now on are saved as "<id>_l.jpg" with a small copy "<id>_s.jpg" next to them.
 * Older photos ("<id>.jpg") have no small copy, so this returns null for them.
 */
export const thumbPath = (path: string) => (path.endsWith('_l.jpg') ? path.replace(/_l\.jpg$/, '_s.jpg') : null);

/** A photo's file plus its small copy, if it has one. */
export const photoFiles = (path: string) => [path, thumbPath(path)].filter((p): p is string => !!p);

// Photo links last 7 days. Keeping them on the phone means the same link is used each time you open the app,
// so the browser shows its saved copy instead of downloading every photo again.
const KEY = 'photo-links';
const REUSE_MS = 6 * 86_400_000;
type Saved = Record<string, [url: string, savedAt: number]>;

function readSaved(): Saved {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved;
    return Object.fromEntries(Object.entries(all).filter(([, v]) => Array.isArray(v) && Date.now() - v[1] < REUSE_MS));
  } catch {
    return {};
  }
}

/** Links for these photos: saved ones where possible, new ones for the rest. `fresh` skips the saved ones. */
export async function photoLinks(paths: string[], fresh = false): Promise<Record<string, string>> {
  const saved = readSaved();
  const out: Record<string, string> = {};
  const missing: string[] = [];
  for (const p of paths) {
    if (!fresh && saved[p]) out[p] = saved[p][0];
    else missing.push(p);
  }
  if (missing.length) {
    const signed = await signPhotoUrls(missing);
    Object.assign(out, signed);
    const now = Date.now();
    for (const [p, url] of Object.entries(signed)) saved[p] = [url, now];
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch { /* storage full: links just won't be reused */ }
  }
  return out;
}

export const forgetPhotoLinks = () => localStorage.removeItem(KEY);
