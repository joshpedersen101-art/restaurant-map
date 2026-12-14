import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AdvancedMarker, ColorScheme, Map } from '@vis.gl/react-google-maps';
import { Header } from '../components/Header';
import { PhotoImg } from '../components/PhotoImg';
import { RatingBadge, SubRatingDisplay } from '../components/Rating';
import { QuickRating } from '../components/QuickRating';
import { useFormatPrice, useAppData, useRestaurant } from '../hooks/useAppData';
import { useSettings } from '../hooks/useSettings';
import * as api from '../lib/api';
import { config } from '../lib/config';
import { cuisineEmoji } from '../lib/cuisine';
import { directionsUrl, formatDate, formatRating } from '../lib/format';
import type { Visit } from '../types';

export function RestaurantDetail() {
  const { id } = useParams();
  const r = useRestaurant(id);
  const { userId, partner, nameOf, refresh, dataLoading } = useAppData();
  const { isDark } = useSettings();
  const formatPrice = useFormatPrice();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(false);

  if (!r) {
    return (
      <div className="page">
        <Header title="Restaurant" />
        <div className="content muted">{dataLoading ? 'Loading…' : 'This restaurant was deleted.'}</div>
      </div>
    );
  }

  const mine = userId ? r.ratingByUser[userId] : undefined;
  const hers = partner ? r.ratingByUser[partner.id] : undefined;

  const toggleFavorite = async () => {
    await api.updateRestaurant(r.id, { is_favorite: !r.is_favorite });
    refresh();
  };

  const remove = async () => {
    if (!confirm(`Delete ${r.name} and all its visits and photos? This can't be undone.`)) return;
    setBusy(true);
    try {
      await api.deleteRestaurant(r);
      await refresh();
      navigate('/', { replace: true });
    } catch (e) {
      alert((e as Error).message);
      setBusy(false);
    }
  };

  const share = async () => {
    const text = `${r.name}${r.combinedRating != null ? ` — we rate it ${formatRating(r.combinedRating)}/10` : ''}\n${directionsUrl(r, 'google')}`;
    if (navigator.share) await navigator.share({ title: r.name, text }).catch(() => {});
    else {
      await navigator.clipboard.writeText(text);
      alert('Copied to clipboard');
    }
  };

  return (
    <div className="page">
      <Header
        title=""
        right={
          <button className="icon-btn" aria-label={r.is_favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={toggleFavorite}>
            {r.is_favorite ? '❤️' : '🤍'}
          </button>
        }
      />
      <div className="content detail">
        {r.photos.length > 0 ? (
          <div className="carousel" aria-label="Photos">
            {r.photos.map((p) => <PhotoImg key={p.id} photo={p} className="carousel-img" alt={r.name} />)}
          </div>
        ) : (
          <div className="detail-hero" aria-hidden>{cuisineEmoji(r.cuisine)}</div>
        )}

        <div className="detail-title">
          <div>
            <h1>{r.name}</h1>
            <div className="muted">{[r.cuisine, formatPrice(r.price_level), [r.city, r.region].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</div>
            {r.status === 'want_to_try' && <span className="pill want">🔖 Want to try</span>}
          </div>
        </div>

        {r.tags.length > 0 && <div className="tags">{r.tags.map((t) => <span key={t} className="pill">{t}</span>)}</div>}

        {r.status === 'visited' && (
          <div className="ratings-row">
            <button className="rating-cell tappable" onClick={() => setRating((o) => !o)} aria-expanded={rating} aria-label="Change your rating">
              <RatingBadge value={mine} size="lg" label="Your rating" /><span>You <span className="edit-hint" aria-hidden>✎</span></span>
            </button>
            {partner && <div className="rating-cell"><RatingBadge value={hers} size="lg" label={`${partner.display_name}'s rating`} /><span>{partner.display_name}</span></div>}
            <button className="rating-cell tappable" onClick={() => setRating((o) => !o)} aria-expanded={rating} aria-label="Change your rating">
              <RatingBadge value={r.combinedRating} size="lg" label="Combined rating" /><span>Combined</span>
            </button>
          </div>
        )}
        {r.status === 'visited' && rating && <QuickRating r={r} onClose={() => setRating(false)} />}
        {r.visits.length > 1 && <p className="muted small center">All-time average {formatRating(r.averageRating)} over {r.visits.length} visits</p>}

        <div className="action-grid">
          <Link className="action" to={`/restaurant/${r.id}/visit`}><span>➕</span>Add visit</Link>
          <a className="action" href={directionsUrl(r, 'google')} target="_blank" rel="noreferrer"><span>🧭</span>Google Maps</a>
          <a className="action" href={directionsUrl(r, 'apple')} target="_blank" rel="noreferrer"><span>🍎</span>Apple Maps</a>
          {r.phone && <a className="action" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}><span>📞</span>Call</a>}
          {r.website && <a className="action" href={r.website} target="_blank" rel="noreferrer"><span>🌐</span>Website</a>}
          <button className="action" onClick={share}><span>📤</span>Share</button>
        </div>

        {r.address && <p className="address">📍 {r.address}</p>}
        <div className="mini-map">
          <Map
            id="mini"
            key={`${r.id}-${isDark}`}
            mapId={config.googleMapId}
            defaultCenter={{ lat: r.lat, lng: r.lng }}
            defaultZoom={15}
            gestureHandling="none"
            disableDefaultUI
            clickableIcons={false}
            colorScheme={isDark ? ColorScheme.DARK : ColorScheme.LIGHT}
          >
            <AdvancedMarker position={{ lat: r.lat, lng: r.lng }} />
          </Map>
        </div>

        <h2 className="section-title">Visits</h2>
        {r.visits.length === 0 && <p className="muted">No visits yet. Tap “Add visit” after you eat here.</p>}
        <ol className="timeline">
          {r.visits.map((v) => <VisitCard key={v.id} v={v} who={nameOf(v.user_id)} canEdit={v.user_id === userId} restaurantId={r.id} photos={r.photos.filter((p) => p.visit_id === v.id)} />)}
        </ol>

        <p className="muted small center">Added by {nameOf(r.created_by)} on {formatDate(r.created_at)}</p>
        <div className="form-actions">
          <Link className="btn secondary block" to={`/restaurant/${r.id}/edit`}>Edit details</Link>
          <button className="btn danger block" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete restaurant'}</button>
        </div>
      </div>
    </div>
  );
}

function VisitCard({ v, who, canEdit, restaurantId, photos }: { v: Visit; who: string; canEdit: boolean; restaurantId: string; photos: import('../types').Photo[] }) {
  return (
    <li className="card visit">
      <div className="visit-head">
        <RatingBadge value={v.overall_rating} />
        <div className="grow">
          <b>{who}</b>
          <div className="muted small">{formatDate(v.visit_date)}</div>
        </div>
        {canEdit && <Link className="link-btn" to={`/restaurant/${restaurantId}/visit/${v.id}`}>Edit</Link>}
      </div>
      <SubRatingDisplay label="Food" value={v.food_rating} />
      <SubRatingDisplay label="Service" value={v.service_rating} />
      <SubRatingDisplay label="Atmosphere" value={v.atmosphere_rating} />
      <SubRatingDisplay label="Value" value={v.value_rating} />
      {v.notes && <p className="notes">{v.notes}</p>}
      {v.dishes.length > 0 && (
        <ul className="dishes">
          {v.dishes.map((d) => (
            <li key={d.id}>
              <span>{d.name}</span>
              <span className="muted">{d.rating != null ? `${formatRating(d.rating)}/10` : ''} {d.would_order_again ? '🔁' : ''}</span>
            </li>
          ))}
        </ul>
      )}
      {photos.length > 0 && (
        <div className="thumbs">{photos.map((p) => <PhotoImg key={p.id} photo={p} className="thumb-img" />)}</div>
      )}
    </li>
  );
}
