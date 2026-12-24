import { Bookmark, Globe, Heart, Link2, Map as MapIcon, MapPin, Navigation, Phone, Plus, Repeat, Share, Star, StickyNote, Utensils } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AdvancedMarker, ColorScheme, Map } from '@vis.gl/react-google-maps';
import { Header } from '../components/Header';
import { PhotoImg } from '../components/PhotoImg';
import { RatingBadge, SubRatingDisplay } from '../components/Rating';
import { RatingsRow } from '../components/RatingsRow';
import { DeletePlaceLink } from '../components/DeletePlace';
import { ErrorNote, PlaceMissing } from '../components/LoadState';
import { useFormatPrice, useAppData, useRestaurant } from '../hooks/useAppData';
import { useSettings } from '../hooks/useSettings';
import * as api from '../lib/api';
import { leavePlace } from '../lib/history';
import { config } from '../lib/config';
import { cuisineEmoji } from '../lib/cuisine';
import { directionsUrl, formatDate, formatRating } from '../lib/format';
import type { Photo, Rating, Visit } from '../types';

export function RestaurantDetail() {
  const { id } = useParams();
  const r = useRestaurant(id);
  const { nameOf, refresh } = useAppData();
  const { isDark } = useSettings();
  const formatPrice = useFormatPrice();
  const navigate = useNavigate();

  if (!r) return <PlaceMissing title="Restaurant" />;

  // Timeline: visits and ratings-without-a-visit, newest first.
  const timeline = [
    ...r.visits.map((v) => ({ kind: 'visit' as const, date: v.visit_date, at: v.created_at, v })),
    ...r.ratings.filter((x) => !x.visit_id).map((x) => ({ kind: 'rating' as const, date: x.date, at: x.created_at, x })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));

  const toggleFavorite = async () => {
    await api.updateRestaurant(r.id, { is_favorite: !r.is_favorite });
    refresh();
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
        right={r.linkedFrom ? undefined :
          <button className="icon-btn" aria-label="Favorite" aria-pressed={r.is_favorite} onClick={toggleFavorite}>
            <Heart size={26} className={r.is_favorite ? 'fav-heart' : ''} />
          </button>
        }
      />
      <div className="content detail">
        <ErrorNote />
        {r.photos.length > 0 ? (
          <div className="carousel" role="region" aria-label="Photos" tabIndex={0}>
            {r.photos.map((p) => <PhotoImg key={p.id} photo={p} className="carousel-img" alt={r.name} />)}
          </div>
        ) : (
          <div className="detail-hero" aria-hidden>{cuisineEmoji(r.cuisine)}</div>
        )}

        <div className="detail-title">
          <div>
            <h1>{r.name}</h1>
            <div className="muted">{[r.cuisine, formatPrice(r.price_level), [r.city, r.region].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</div>
            {r.status === 'want_to_try' && <span className="pill want"><Bookmark size={13} /> Want to try</span>}
          </div>
        </div>

        {r.tags.length > 0 && <div className="tags">{r.tags.map((t) => <span key={t} className="pill">{t}</span>)}</div>}
        {r.notes && <p className="place-notes"><StickyNote size={16} className="inline-icon" aria-hidden /> {r.notes}</p>}
        {r.linkedFrom && (
          <p className="linked-note"><Link2 size={16} className="inline-icon" aria-hidden /> From <b>{r.linkedFrom.name}</b>. Its details, visits and ratings can only be changed there. Ratings and visits added here stay on this map.</p>
        )}

        {r.status === 'visited' && (
          <RatingsRow r={r} />
        )}
        {r.ratings.length > 1 && (
          <p className="muted small center">
            All-time average {formatRating(r.averageRating)} from {r.ratings.length} ratings · {r.visits.length} visit{r.visits.length === 1 ? '' : 's'}
          </p>
        )}

        <div className="action-grid">
          <Link className="action" to={`/restaurant/${r.id}/visit`}><Plus size={22} />Add visit</Link>
          <a className="action" href={directionsUrl(r, 'google')} target="_blank" rel="noreferrer"><Navigation size={22} />Google Maps</a>
          <a className="action" href={directionsUrl(r, 'apple')} target="_blank" rel="noreferrer"><MapIcon size={22} />Apple Maps</a>
          {r.phone && <a className="action" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}><Phone size={22} />Call</a>}
          {r.website && <a className="action" href={r.website} target="_blank" rel="noreferrer"><Globe size={22} />Website</a>}
          <button className="action" onClick={share}><Share size={22} />Share</button>
        </div>

        {r.address && <p className="address"><MapPin size={16} className="inline-icon" aria-hidden /> {r.address}</p>}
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

        <h2 className="section-title">Visits & ratings</h2>
        {timeline.length === 0 && <p className="muted">No visits yet. Tap “Add visit” after you eat here.</p>}
        <ol className="timeline">
          {timeline.map((t) =>
            t.kind === 'visit' ? (
              <VisitCard key={t.v.id} v={t.v} restaurantId={r.id} photos={r.photos.filter((p) => p.visit_id === t.v.id)} />
            ) : (
              <li key={t.x.id} className="card visit rating-only">
                <div className="visit-head">
                  <div className="grow">
                    <b className="with-icon"><Star size={16} aria-hidden /> Rating</b>
                    <div className="muted small">{formatDate(t.x.date)} · not a visit</div>
                  </div>
                  {!t.x.readOnly && <Link className="link-btn" to={`/restaurant/${r.id}/rating/${t.x.id}`}>Edit</Link>}
                </div>
                <PersonRating x={t.x} photos={r.photos.filter((p) => !p.visit_id && p.uploaded_by === t.x.user_id && p.restaurant_id === t.x.restaurant_id)} />
              </li>
            ),
          )}
        </ol>

        <p className="muted small center">Added by {nameOf(r.created_by)} on {formatDate(r.created_at)}</p>
        {!r.linkedFrom && (
          <div className="form-actions">
            <Link className="btn secondary block" to={`/restaurant/${r.id}/edit`}>Edit details</Link>
          </div>
        )}
        <DeletePlaceLink r={r} onDeleted={() => leavePlace(navigate, r.id)} />
      </div>
    </div>
  );
}

function PersonRating({ x, photos = [] }: { x: Rating; photos?: Photo[] }) {
  const { nameOf } = useAppData();
  return (
    <div className="person-rating">
      <div className="person-rating-head">
        <RatingBadge value={x.overall_rating} />
        <b>{nameOf(x.user_id)}</b>
      </div>
      <SubRatingDisplay label="Food" value={x.food_rating} />
      <SubRatingDisplay label="Service" value={x.service_rating} />
      <SubRatingDisplay label="Atmosphere" value={x.atmosphere_rating} />
      <SubRatingDisplay label="Value" value={x.value_rating} />
      {x.notes && <p className="notes">{x.notes}</p>}
      {photos.length > 0 && <div className="thumbs">{photos.map((p) => <PhotoImg key={p.id} photo={p} className="thumb-img" small />)}</div>}
    </div>
  );
}

function VisitCard({ v, restaurantId, photos }: { v: Visit; restaurantId: string; photos: Photo[] }) {
  const { userId } = useAppData();
  const iRated = v.ratings.some((x) => x.user_id === userId);
  const otherPhotos = photos.filter((p) => !v.ratings.some((x) => x.user_id === p.uploaded_by));
  return (
    <li className="card visit">
      <div className="visit-head">
        <div className="grow">
          <b className="with-icon"><Utensils size={16} aria-hidden /> Visit · {formatDate(v.visit_date)}</b>
        </div>
        {v.readOnly ? <span className="muted small with-icon"><Link2 size={14} aria-hidden /> Partner map</span> : <Link className="link-btn" to={`/restaurant/${restaurantId}/visit/${v.id}`}>Edit</Link>}
      </div>
      {/* Each person's photos go under their own rating; photos from someone who didn't rate go at the bottom. */}
      {v.ratings.map((x) => <PersonRating key={x.id} x={x} photos={photos.filter((p) => p.uploaded_by === x.user_id)} />)}
      {!iRated && !v.readOnly && (
        <Link className="btn secondary block join-btn" to={`/restaurant/${restaurantId}/visit/${v.id}?join=1`}><Plus size={18} /> Add your rating & notes</Link>
      )}
      {v.dishes.length > 0 && (
        <ul className="dishes">
          {v.dishes.map((d) => (
            <li key={d.id}>
              <span>{d.name}</span>
              <span className="muted">{d.rating != null ? `${formatRating(d.rating)}/10` : ''} {d.would_order_again && <Repeat size={14} role="img" aria-label="Would order again" />}</span>
            </li>
          ))}
        </ul>
      )}
      {otherPhotos.length > 0 && (
        <div className="thumbs">{otherPhotos.map((p) => <PhotoImg key={p.id} photo={p} className="thumb-img" small />)}</div>
      )}
    </li>
  );
}
