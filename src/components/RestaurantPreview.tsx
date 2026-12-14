import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useFormatPrice, useAppData } from '../hooks/useAppData';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSettings } from '../hooks/useSettings';
import { directionsUrl, distanceKm, formatDate, formatDistance, isIOS } from '../lib/format';
import { cuisineEmoji } from '../lib/cuisine';
import { PhotoImg } from './PhotoImg';
import { RatingBadge } from './Rating';
import { QuickRating } from './QuickRating';
import type { Restaurant } from '../types';

/** What you see after tapping a pin. */
export function RestaurantPreview({ r }: { r: Restaurant }) {
  const navigate = useNavigate();
  const { nameOf, userId, partner } = useAppData();
  const { position } = useGeolocation();
  const { units } = useSettings();
  const formatPrice = useFormatPrice();
  const [rating, setRating] = useState(false);
  useEffect(() => setRating(false), [r.id]);
  const noteVisit = r.visits.find((v) => v.notes?.trim());
  const myRating = userId ? r.ratingByUser[userId] : undefined;
  const herRating = partner ? r.ratingByUser[partner.id] : undefined;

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
        {r.status === 'visited' && (
          <button className="rating-tap" onClick={() => setRating((o) => !o)} aria-expanded={rating} aria-label="Change your rating">
            <RatingBadge value={r.combinedRating} size="lg" label="Combined rating" />
          </button>
        )}
      </div>
      {r.status === 'visited' && (myRating != null || herRating != null) && (
        <div className="preview-ratings">
          <button className="rating-link" onClick={() => setRating((o) => !o)} aria-label="Change your rating">You: <b>{myRating ?? '–'}</b> <span className="edit-hint" aria-hidden>✎</span></button>
          {partner && <span>{partner.display_name}: <b>{herRating ?? '–'}</b></span>}
        </div>
      )}
      {r.status === 'visited' && rating && <QuickRating key={r.id} r={r} onClose={() => setRating(false)} />}
      {noteVisit && <p className="preview-notes">“{noteVisit.notes!.length > 160 ? noteVisit.notes!.slice(0, 160) + '…' : noteVisit.notes}”</p>}
      <div className="row gap wrap">
        <button className="btn" onClick={() => navigate(`/restaurant/${r.id}`)}>View details</button>
        <button className="btn secondary" onClick={() => navigate(`/restaurant/${r.id}/edit`)}>Edit</button>
        <a className="btn secondary" href={directionsUrl(r, isIOS() ? 'apple' : 'google')} target="_blank" rel="noreferrer">Directions</a>
      </div>
    </div>
  );
}
