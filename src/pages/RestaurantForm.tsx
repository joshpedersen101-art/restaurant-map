import { useEffect, useRef, useState } from 'react';
import { Banknote, Bookmark, CalendarDays, ChevronDown, Heart, Link2, Utensils } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Header } from '../components/Header';
import { emptyVisit, PhotosRow, VisitFields, type VisitState } from '../components/VisitFields';
import { UnsavedChangesPrompt } from '../components/UnsavedChangesPrompt';
import { NotesField, RatingsEditor, readyRatings, suggestedOverall } from '../components/RatingFields';
import { PlaceMissing } from '../components/LoadState';
import { useAppData, useRestaurant } from '../hooks/useAppData';
import * as api from '../lib/api';
import { CUISINES } from '../lib/config';
import { formatPriceHint, levelForPrice, PRICE_LABELS, priceLabel } from '../lib/format';
import { finishTo } from '../lib/history';
import { reverseGeocode } from '../lib/places';
import type { PlaceDraft, RestaurantDraft, Status } from '../types';

/** Add a new restaurant (with your first visit) or edit an existing one's details. */
export function RestaurantForm() {
  const { id } = useParams();
  const editing = useRestaurant(id);
  const isEdit = !!id;
  const navigate = useNavigate();
  const location = useLocation();
  const { map, refresh, priceBreaks, userId, members, restaurants, nameOf } = useAppData();
  const geocoding = useMapsLibrary('geocoding');
  const state = (location.state ?? {}) as { draft?: PlaceDraft; reverse?: boolean };

  // Google's per-person price range (if it has one) sets the default $–$$$$ using your price ranges.
  const priceHint = state.draft?.price_hint ?? null;
  const [draft, setDraft] = useState<RestaurantDraft>(() => {
    const { price_hint, ...d } = state.draft ?? {};
    if (price_hint && price_hint.currency === 'USD') {
      const mid = price_hint.end != null ? (price_hint.start + price_hint.end) / 2 : price_hint.start;
      return { ...d, price_level: levelForPrice(mid, priceBreaks) };
    }
    return d;
  });
  const [status, setStatus] = useState<Status>('visited');
  const [visitState, setVisitState] = useState<VisitState>(() => emptyVisit(userId));
  const [asVisit, setAsVisit] = useState(true);
  const [tagText, setTagText] = useState('');
  // Editing: everyone's latest rating (score, stars, notes), keyed by user id; null = not rated.
  const [scores, setScores] = useState<api.RatingDrafts>({});
  // Editing: new photos to add (they go on the latest visit, if there is one).
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(!isEdit);
  const formSnapshot = () =>
    JSON.stringify({ draft, status, tagText, asVisit, scores, newPhotos: newPhotos.map((f) => `${f.name}:${f.size}`), visit: { ...visitState, files: visitState.files.map((f) => `${f.name}:${f.size}`) } });
  const [baseline, setBaseline] = useState<string | null>(null);
  const leaving = useRef(false);
  // Take the "nothing changed yet" snapshot once the form is filled in (and again after the address lookup).
  const [rebase, setRebase] = useState(!isEdit);
  useEffect(() => {
    if (rebase) {
      setBaseline(formSnapshot());
      setRebase(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rebase]);
  const dirty = baseline != null && !leaving.current && formSnapshot() !== baseline;

  // Editing: fill the form once the restaurant has loaded.
  useEffect(() => {
    if (isEdit && editing && !loaded) {
      const { visits: _v, ratings: _rt, latestByUser: _lb, photos: _p, ratingByUser: _r, combinedRating: _c, averageRating: _a, lastVisitDate: _l, rowIds: _ri, ownId: _oi, linkedFrom: _lf, id: _id, map_id: _m, created_by: _cb, created_at: _ca, updated_at: _ua, ...rest } = editing;
      setDraft(rest);
      setStatus(editing.status);
      setTagText(editing.tags.join(', '));
      setScores(Object.fromEntries(members.map((m) => {
        const x = editing.latestByUser[m.id];
        return [m.id, x ? { overall_rating: x.overall_rating, food_rating: x.food_rating, service_rating: x.service_rating, atmosphere_rating: x.atmosphere_rating, value_rating: x.value_rating, notes: x.notes ?? '' } : null];
      })));
      setLoaded(true);
      setRebase(true);
    }
  }, [isEdit, editing, loaded]);

  // Dropped pin: look up the address so rankings by city/country still work.
  useEffect(() => {
    if (!state.reverse || !geocoding || draft.lat == null || draft.lng == null) return;
    reverseGeocode(geocoding, draft.lat, draft.lng).then((g) => {
      setDraft((d) => ({ ...g, ...d, address: d.address ?? g.address }));
      if (!dirty) setRebase(true); // the address filling in by itself isn't a change you made
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geocoding]);

  if (!map) return null;
  if (!isEdit && (draft.lat == null || draft.lng == null)) {
    return (
      <div className="page">
        <Header title="Add restaurant" />
        <div className="content"><p>Pick a place from the map first.</p><button className="btn" onClick={() => navigate('/')}>Go to map</button></div>
      </div>
    );
  }
  if (isEdit && editing?.linkedFrom) {
    return (
      <div className="page">
        <Header title="Edit" />
        <div className="content"><p><Link2 size={16} className="inline-icon" aria-hidden /> {editing.name} comes from <b>{editing.linkedFrom.name}</b>, so its details can only be changed on that map.</p></div>
      </div>
    );
  }
  if (isEdit && !loaded) return <PlaceMissing title="Edit" />;

  const set = (patch: RestaurantDraft) => setDraft({ ...draft, ...patch });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name?.trim()) return setError('Please give it a name.');
    const { ratings, problem } = readyRatings(isEdit ? scores : visitState.ratings, nameOf);
    if (problem && status === 'visited') return setError(problem);
    setSaving(true);
    setError(null);
    const payload: RestaurantDraft = {
      ...draft,
      name: draft.name.trim(),
      cuisine: draft.cuisine?.trim() || null,
      tags: tagText.split(',').map((t) => t.trim()).filter(Boolean),
      notes: draft.notes?.trim() || null,
      status,
    };
    try {
      if (isEdit && id) {
        await api.updateRestaurant(id, payload);
        // Changed ratings update that person's latest rating; new ones are saved without counting a visit;
        // removed ones are deleted.
        if (editing) {
          const fresh: api.RatingDrafts = {};
          for (const [uid, d] of Object.entries(ratings)) {
            const current = editing.latestByUser[uid];
            if (current && d == null) await api.deleteRating(current.id);
            else if (current && d) {
              const next = { ...d, notes: d.notes?.trim() ? d.notes.trim() : null };
              const before = { overall_rating: current.overall_rating, food_rating: current.food_rating, service_rating: current.service_rating, atmosphere_rating: current.atmosphere_rating, value_rating: current.value_rating, notes: current.notes ?? null };
              if (JSON.stringify(next) !== JSON.stringify(before)) await api.updateRating(current.id, next);
            } else if (d) fresh[uid] = d;
          }
          await api.addRatings(id, fresh);
          if (newPhotos.length) await api.uploadPhotos(map.id, id, editing.visits.find((v) => !v.readOnly)?.id ?? null, newPhotos);
        }
        await refresh();
        leaving.current = true;
        finishTo(navigate, `/restaurant/${id}`);
      } else {
        if (payload.google_place_id) {
          // Already here (maybe from a partner map shown on this combined map)? Open it instead of adding it twice.
          const shown = restaurants.find((x) => x.google_place_id === payload.google_place_id);
          const existing = shown?.id ?? (await api.findByPlaceId(map.id, payload.google_place_id));
          if (existing) {
            leaving.current = true;
            navigate(`/restaurant/${existing}`, { replace: true });
            return;
          }
        }
        const row = await api.createRestaurant(map.id, payload);
        if (status === 'visited') {
          if (asVisit) {
            const visitId = await api.saveVisit(row.id, visitState.visit_date, ratings, visitState.dishes);
            if (visitState.files.length) await api.uploadPhotos(map.id, row.id, visitId, visitState.files);
          } else {
            await api.addRatings(row.id, ratings);
            if (visitState.files.length) await api.uploadPhotos(map.id, row.id, null, visitState.files);
          }
        }
        await refresh();
        leaving.current = true;
        navigate(`/restaurant/${row.id}`, { replace: true });
      }
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  const scored = Object.values(visitState.ratings).some((d) => d && (d.overall_rating != null || d.notes?.trim() || suggestedOverall(d) != null));
  // What's already filled in (from Google, say), so you can see it without opening More details.
  const filledIn = [draft.cuisine, draft.price_level != null && PRICE_LABELS[draft.price_level], draft.address || [draft.city, draft.region].filter(Boolean).join(', '), tagText].filter(Boolean).join(' · ');

  const favorite = (
    <label className="toggle">
      <input type="checkbox" checked={!!draft.is_favorite} onChange={(e) => set({ is_favorite: e.target.checked })} />
      <span className="with-icon"><Heart size={18} className={draft.is_favorite ? 'fav-heart' : ''} aria-hidden /> Favorite</span>
    </label>
  );

  const details = (
    <>
      <label className="field">
        <span>Address</span>
        <input value={draft.address ?? ''} onChange={(e) => set({ address: e.target.value })} placeholder="Address" />
      </label>
      <div className="row gap">
        <label className="field grow">
          <span>City</span>
          <input value={draft.city ?? ''} onChange={(e) => set({ city: e.target.value })} />
        </label>
        <label className="field grow">
          <span>State / region</span>
          <input value={draft.region ?? ''} onChange={(e) => set({ region: e.target.value })} />
        </label>
      </div>
      <label className="field">
        <span>Country</span>
        <input value={draft.country ?? ''} onChange={(e) => set({ country: e.target.value })} />
      </label>

      <div className="row gap">
        <label className="field grow">
          <span>Cuisine</span>
          <input list="cuisines" value={draft.cuisine ?? ''} onChange={(e) => set({ cuisine: e.target.value })} placeholder="e.g. Mexican" />
          <datalist id="cuisines">{CUISINES.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label className="field">
          <span>Price</span>
          <select value={draft.price_level ?? ''} onChange={(e) => set({ price_level: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">–</option>
            {PRICE_LABELS.map((p, i) => <option key={p} value={i}>{priceLabel(i, priceBreaks)}</option>)}
          </select>
        </label>
      </div>
      {priceHint && <p className="muted small price-hint"><Banknote size={15} className="inline-icon" aria-hidden /> Google Maps says {formatPriceHint(priceHint)}</p>}

      <label className="field">
        <span>Tags <span className="muted small">(separate with commas)</span></span>
        <input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="date night, spicy, kid friendly" />
      </label>
    </>
  );

  return (
    <div className="page">
      <Header title={isEdit ? 'Edit restaurant' : 'Add restaurant'} />
      <UnsavedChangesPrompt when={dirty} what={isEdit ? 'changes' : 'new restaurant'} leaving={leaving} />
      <form className="content form" onSubmit={save}>
        <div className="segmented" role="radiogroup" aria-label="Status">
          <button type="button" role="radio" aria-checked={status === 'visited'} className={status === 'visited' ? 'on' : ''} onClick={() => setStatus('visited')}><Utensils size={16} /> Been here</button>
          <button type="button" role="radio" aria-checked={status === 'want_to_try'} className={status === 'want_to_try' ? 'on' : ''} onClick={() => setStatus('want_to_try')}><Bookmark size={16} /> Want to try</button>
        </div>

        <label className="field">
          <span>Name *</span>
          <input value={draft.name ?? ''} onChange={(e) => set({ name: e.target.value })} placeholder="Restaurant name" required />
        </label>
        {isEdit && details}

        {(status === 'want_to_try' || draft.notes) && (
          <NotesField
            value={draft.notes ?? ''}
            onChange={(notes) => set({ notes })}
            keepWords={[draft.name ?? '']}
            label={status === 'want_to_try' ? 'Notes' : 'Notes about this place'}
            placeholder="Why you want to try it, who recommended it, what to order…"
          />
        )}

        {isEdit && favorite}

        {isEdit && editing && status === 'visited' && (
          <>
            <h2 className="section-title">Ratings</h2>
            <p className="muted small">Each person's latest rating. Tap a name to change their score, stars or notes.</p>
            <RatingsEditor value={scores} onChange={setScores} keepWords={[draft.name ?? '']} />
            <div className="extras">
              <PhotosRow files={newPhotos} onChange={setNewPhotos} savedPhotos={editing.photos.filter((p) => !p.readOnly)} />
            </div>
            <p className="muted small">The combined score is worked out from these. Removing a rating deletes it when you save. New photos go on the latest visit. To change dishes, edit the visit on the restaurant page.</p>
          </>
        )}

        {!isEdit && (
          <>
            {status === 'visited' && (
              <>
                <VisitFields value={visitState} onChange={setVisitState} restaurantName={draft.name ?? ''} asVisit={asVisit} />
                <div>
                  <label className="toggle">
                    <input type="checkbox" checked={asVisit} onChange={(e) => setAsVisit(e.target.checked)} />
                    <span className="with-icon"><CalendarDays size={18} aria-hidden /> Log this as a visit</span>
                  </label>
                  <p className="muted small toggle-hint">{asVisit ? 'Counts toward your visit stats. One visit can hold both of your ratings.' : 'Just rating it. This won\'t count as a visit.'}</p>
                </div>
              </>
            )}
            {favorite}
            <div className="more">
              <button type="button" className="more-btn" aria-expanded={showDetails} onClick={() => setShowDetails(!showDetails)}>
                <span className="grow">
                  <b>More details</b>
                  <span className="muted small one-line">{filledIn || 'Address, cuisine, price, tags'}</span>
                </span>
                <ChevronDown size={20} className={showDetails ? 'flip' : ''} aria-hidden />
              </button>
              {showDetails && <div className="form more-body">{details}</div>}
            </div>
          </>
        )}

        <div className="sticky-save">
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn block" disabled={saving}>{saving ? 'Saving…' : !isEdit && status === 'visited' && !scored ? 'Save without a rating' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}
