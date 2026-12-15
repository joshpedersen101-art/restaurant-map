import { useNavigate } from 'react-router-dom';
import { useFormatPrice, useAppData } from '../hooks/useAppData';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSettings } from '../hooks/useSettings';
import { directionsUrl, distanceKm, formatDate, formatDistance, formatRating, isIOS } from '../lib/format';
import { cuisineEmoji } from '../lib/cuisine';
import { PhotoImg } from './PhotoImg';
import { RatingBadge } from './Rating';
import type { Restaurant } from '../types';

/** What you see after tapping a pin. */
export function RestaurantPreview({ r }: { r: Restaurant }) {
  const navigate = useNavigate();
  const { nameOf, userId, members } = useAppData();
  const { position } = useGeolocation();
  const { units } = useSettings();
  const formatPrice = useFormatPrice();
  // Want to try: your notes about the place. Been there: the latest thing someone wrote in a rating.
  const latestNote = (r.status === 'want_to_try' ? r.notes : r.ratings.find((x) => x.notes?.trim())?.notes ?? r.notes) || null;
  const people = [...members].sort((a, b) => (a.id === userId ? -1 : b.id === userId ? 1 : 0));
  // Tap a score → the full editor for it (score, stars, notes, photos): their latest visit, or their rating
  // without a visit, or a new visit with their rating started if they haven't rated it here yet.
  const editRating = (uid: string) => {
    const x = r.latestByUser[uid];
    if (x && !x.readOnly) navigate(x.visit_id ? `/restaurant/${r.id}/visit/${x.visit_id}?who=${uid}` : `/restaurant/${r.id}/rating/${x.id}`);
    else navigate(`/restaurant/${r.id}/visit?who=${uid}`);
  };

  return (
    <div className="preview">
      <div className="preview-top">
        {r.photos[0] ? <PhotoImg photo={r.photos[0]} className="preview-photo" alt={r.name} /> : <div className="preview-photo emoji">{cuisineEmoji(r.cuisine)}</div>}
        <div className="preview-info">
          <h2>{r.is_favorite && '❤️ '}{r.name}</h2>
          <div className="muted">
            {[r.cuisine, formatPrice(r.price_level), position && formatDistance(distanceKm(position, r), units)].filter(Boolean).join(' · ')}
          </div>
          {r.status === 'want_to_try' ? (
            <span className="pill want">🔖 Want to try</span>
          ) : (
            <div className="muted small">Last visit {formatDate(r.lastVisitDate) || '–'} · added by {nameOf(r.created_by)}</div>
          )}
        </div>
        {r.status === 'visited' && <RatingBadge value={r.combinedRating} size="lg" label="Combined rating" />}
      </div>
      {r.status === 'visited' && (
        <div className="preview-ratings">
          {people.map((p) => (
            <button key={p.id} className="rating-link" onClick={() => editRating(p.id)} aria-label={`Edit ${nameOf(p.id)}'s rating`}>
              {nameOf(p.id)}: <b>{formatRating(r.ratingByUser[p.id])}</b> <span className="edit-hint" aria-hidden>✎</span>
            </button>
          ))}
        </div>
      )}
      {latestNote && <p className="preview-notes">“{latestNote.length > 160 ? latestNote.slice(0, 160) + '…' : latestNote}”</p>}
      <div className="row gap wrap">
        <button className="btn" onClick={() => navigate(`/restaurant/${r.id}`)}>View details</button>
        {r.linkedFrom ? (
          <button className="btn secondary" onClick={() => navigate(`/restaurant/${r.id}/visit`)}>Add visit</button>
        ) : (
          <button className="btn secondary" onClick={() => navigate(`/restaurant/${r.id}/edit`)}>Edit</button>
        )}
        <a className="btn secondary" href={directionsUrl(r, isIOS() ? 'apple' : 'google')} target="_blank" rel="noreferrer">Directions</a>
      </div>
    </div>
  );
}
