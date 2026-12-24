import { Bookmark } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useFormatPrice, useAppData } from '../hooks/useAppData';
import { useGeolocation } from '../hooks/useGeolocation';
import { useSettings } from '../hooks/useSettings';
import { directionsUrl, distanceKm, formatDate, formatDistance, isIOS } from '../lib/format';
import { cuisineEmoji } from '../lib/cuisine';
import { PhotoImg } from './PhotoImg';
import { RatingsRow } from './RatingsRow';
import { DeletePlaceLink } from './DeletePlace';
import { PlaceName } from './PlaceRow';
import type { Restaurant } from '../types';

/** What you see after tapping a pin: laid out like the restaurant page (photos on top, then everyone's scores). */
export function RestaurantPreview({ r }: { r: Restaurant }) {
  const navigate = useNavigate();
  const { nameOf } = useAppData();
  const { position } = useGeolocation();
  const { units } = useSettings();
  const formatPrice = useFormatPrice();
  // Want to try: your notes about the place. Been there: the latest thing someone wrote in a rating.
  const latestNote = (r.status === 'want_to_try' ? r.notes : r.ratings.find((x) => x.notes?.trim())?.notes ?? r.notes) || null;

  return (
    <div className="preview">
      {r.photos.length > 0 ? (
        <div className="carousel preview-carousel" role="region" aria-label="Photos" tabIndex={0}>
          {r.photos.map((p) => <PhotoImg key={p.id} photo={p} className="carousel-img" alt={r.name} />)}
        </div>
      ) : (
        <div className="detail-hero preview-hero" aria-hidden>{cuisineEmoji(r.cuisine)}</div>
      )}

      <h2 className="preview-title"><PlaceName r={r} /></h2>
      <div className="muted">
        {[r.cuisine, formatPrice(r.price_level), position && formatDistance(distanceKm(position, r), units)].filter(Boolean).join(' · ')}
      </div>
      {r.status === 'want_to_try' ? (
        <span className="pill want"><Bookmark size={13} /> Want to try</span>
      ) : (
        <div className="muted small">Last visit {formatDate(r.lastVisitDate) || '–'} · added by {nameOf(r.created_by)}</div>
      )}

      {r.status === 'visited' && <RatingsRow r={r} />}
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
      <DeletePlaceLink r={r} />
    </div>
  );
}
