import { Bookmark, Heart } from 'lucide-react';
import { PhotoImg } from './PhotoImg';
import { cuisineEmoji } from '../lib/cuisine';
import { formatDate, PRICE_LABELS } from '../lib/format';
import type { Restaurant } from '../types';

/** A place's photo, or an emoji for its kind of food. */
export function PlaceThumb({ r }: { r: Restaurant }) {
  return r.photos[0]
    ? <PhotoImg photo={r.photos[0]} className="list-thumb" small />
    : <span className="list-thumb emoji" aria-hidden>{cuisineEmoji(r.cuisine)}</span>;
}

/** Name with a heart if it's a favorite. */
export function PlaceName({ r }: { r: Restaurant }) {
  return (
    <>
      {r.is_favorite && <Heart className="fav-heart" size={15} role="img" aria-label="Favorite" />}
      {r.name}
    </>
  );
}

/** The photo, name and details shared by every list of places. */
export function PlaceRow({ r, extra }: { r: Restaurant; extra?: string | null | false }) {
  const n = r.visits.length;
  return (
    <>
      <PlaceThumb r={r} />
      <div className="list-main">
        <div className="list-title"><PlaceName r={r} /></div>
        <div className="muted small one-line">
          {[r.cuisine, r.price_level != null && PRICE_LABELS[r.price_level], r.city, extra].filter(Boolean).join(' · ')}
        </div>
        <div className="muted small one-line">
          {r.status === 'want_to_try'
            ? <span className="want-text"><Bookmark size={13} aria-hidden /> Want to try</span>
            : n === 0 ? 'No visits logged' : `${n} visit${n === 1 ? '' : 's'} · last ${formatDate(r.lastVisitDate)}`}
        </div>
      </div>
    </>
  );
}
