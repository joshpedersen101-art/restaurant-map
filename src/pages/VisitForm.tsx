import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Link2, UsersRound } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Header } from '../components/Header';
import { PlaceMissing } from '../components/LoadState';
import { defaultRating, readyRatings } from '../components/RatingFields';
import { emptyVisit, VisitFields, visitSnapshot, type VisitState } from '../components/VisitFields';
import { useAppData, useRestaurant } from '../hooks/useAppData';
import * as api from '../lib/api';
import { formatDate } from '../lib/format';
import { finishTo } from '../lib/history';
import { UnsavedChangesPrompt } from '../components/UnsavedChangesPrompt';
import type { Visit } from '../types';

/**
 * Add a visit (one meal out, with everyone's ratings) or edit one. Anyone on the map can edit any visit.
 * ?join=1 opens an existing visit with your rating started, so you can add yours to a meal someone else logged.
 */
export function VisitForm() {
  const { id, visitId } = useParams();
  const [params] = useSearchParams();
  const joining = params.get('join') === '1';
  // ?who=<user id>: open on that person's rating (you tapped their score on the map).
  const who = params.get('who');
  const r = useRestaurant(id);
  const { map, refresh, userId, nameOf } = useAppData();
  const navigate = useNavigate();
  // A new visit starts with your rating, or with just theirs if you tapped someone else's score.
  const startVisit = (): VisitState => (who && who !== userId ? { ...emptyVisit(userId), ratings: { [who]: defaultRating() } } : emptyVisit(userId));
  const [state, setState] = useState<VisitState>(startVisit);
  const [loaded, setLoaded] = useState(!visitId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const existing = r?.visits.find((v) => v.id === visitId);
  const [baseline, setBaseline] = useState<string | null>(() => (visitId ? null : visitSnapshot(startVisit())));
  const leaving = useRef(false);
  const original = useRef<VisitState | null>(null); // what the visit looked like when you opened it
  const dirty = baseline != null && !leaving.current && visitSnapshot(state) !== baseline;

  useEffect(() => {
    if (existing && !loaded) {
      const ratings: api.RatingDrafts = {};
      for (const x of existing.ratings) {
        const { overall_rating, food_rating, service_rating, atmosphere_rating, value_rating, notes } = x;
        ratings[x.user_id] = { overall_rating, food_rating, service_rating, atmosphere_rating, value_rating, notes: notes ?? '' };
      }
      const loadedState: VisitState = {
        visit_date: existing.visit_date,
        ratings,
        dishes: existing.dishes.map(({ name, rating, would_order_again }) => ({ name, rating, would_order_again })),
        files: [],
      };
      setBaseline(visitSnapshot(loadedState));
      original.current = { ...loadedState, ratings: { ...loadedState.ratings } };
      // Joining: start your rating right away.
      if (joining && userId && !ratings[userId]) loadedState.ratings = { ...ratings, [userId]: defaultRating() };
      // Tapped someone's score who isn't on this visit yet: start theirs.
      else if (who && !ratings[who]) loadedState.ratings = { ...ratings, [who]: defaultRating() };
      setState(loadedState);
      setLoaded(true);
    }
  }, [existing, loaded, joining, userId, who]);

  if (!r || !map) return <PlaceMissing title="Visit" />;
  if (existing?.readOnly) {
    return (
      <div className="page">
        <Header title="Visit" />
        <div className="content"><p><Link2 size={16} className="inline-icon" aria-hidden /> This visit is on <b>{r.linkedFrom?.name ?? 'a partner map'}</b>, so it can only be changed there. You can add your own visit or rating on this map instead.</p></div>
      </div>
    );
  }
  if (visitId && !existing && loaded) return <div className="page"><Header title="Visit" /><div className="content">This visit was deleted.</div></div>;

  const whoWasThere = (v: Visit) => {
    const names = [...new Set((v.ratings.length ? v.ratings.map((x) => x.user_id) : [v.user_id]).filter((u) => u !== userId))].map((u) => nameOf(u));
    return names.length ? names.join(' & ') : 'You';
  };
  // New visit on a date that already has one → it's the same meal, so add to that visit instead of making a second.
  // (Visits from a partner map shown on this combined map are view only, so they're left out.)
  const ownVisits = r.visits.filter((v) => !v.readOnly);
  const sameDay = !visitId ? ownVisits.find((v) => v.visit_date === state.visit_date) ?? null : null;
  // A recent visit you haven't rated yet (someone else logged it) → offer its date in one tap.
  const unrated = !visitId && userId ? ownVisits.find((v) => !v.ratings.some((x) => x.user_id === userId)) ?? null : null;
  const alreadyRatedSameDay = !!(sameDay && userId && sameDay.ratings.some((x) => x.user_id === userId) && state.ratings[userId]?.overall_rating != null);

  const ready = readyRatings(state.ratings, nameOf);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ready.problem) return setError(ready.problem);
    if (joining && userId && !ready.ratings[userId]) return setError('Pick your score first.');
    const { ratings } = ready;
    setSaving(true);
    setError(null);
    try {
      let vid: string;
      // This map's own row for the place (made now if the place comes from a partner map shown here).
      const rid = existing?.restaurant_id ?? sameDay?.restaurant_id ?? (await api.ensureOwnRow(map.id, r));
      if (sameDay) {
        await api.joinVisit(rid, sameDay.id, sameDay.visit_date, ratings, state.dishes);
        vid = sameDay.id;
      } else if (visitId && original.current) {
        await api.updateVisitChanges(rid, visitId, original.current, { ...state, ratings });
        vid = visitId;
      } else {
        vid = await api.saveVisit(rid, state.visit_date, ratings, state.dishes, visitId);
      }
      if (state.files.length) await api.uploadPhotos(map.id, rid, vid, state.files);
      if (r.status === 'want_to_try' && !r.linkedFrom) await api.updateRestaurant(rid, { status: 'visited' });
      await refresh();
      leaving.current = true;
      finishTo(navigate, `/restaurant/${rid}`, `/restaurant/${r.id}`);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!visitId || !confirm('Delete this visit and the ratings in it?')) return;
    await api.deleteVisit(visitId);
    await refresh();
    leaving.current = true;
    finishTo(navigate, `/restaurant/${r.id}`);
  };

  const title = joining && existing ? `Visit · ${formatDate(existing.visit_date)}` : visitId ? 'Edit visit' : `Visit · ${r.name}`;

  return (
    <div className="page">
      <Header title={title} />
      <UnsavedChangesPrompt when={dirty} what="visit" leaving={leaving} />
      <form className="content form" onSubmit={save}>
        {joining && existing && (
          <div className="join-banner">
            <div>Adding your rating to {whoWasThere(existing)}’s visit on <b>{formatDate(existing.visit_date)}</b>.</div>
          </div>
        )}
        {unrated && !sameDay && (
          <div className="join-banner">
            <div><CalendarDays size={16} className="inline-icon" aria-hidden /> Were you at {whoWasThere(unrated)}’s visit on <b>{formatDate(unrated.visit_date)}</b>?</div>
            <button type="button" className="btn small" onClick={() => setState({ ...state, visit_date: unrated.visit_date })}>Use that date</button>
          </div>
        )}
        {sameDay && (
          <div className="join-banner same">
            <div><UsersRound size={16} className="inline-icon" aria-hidden /> {sameDay.ratings.length || sameDay.user_id !== userId ? `${whoWasThere(sameDay)} already logged this visit.` : 'There’s already a visit on this date.'}{' '}
            {alreadyRatedSameDay ? 'Saving will replace your rating on it.' : 'Your rating will be added to it, not saved as a second visit.'}</div>
          </div>
        )}
        {loaded && (
          <VisitFields
            value={state}
            onChange={setState}
            restaurantName={r.name}
            initialPerson={who ?? (joining ? userId : null)}
            savedPhotos={r.photos.filter((p) => p.visit_id === (existing?.id ?? sameDay?.id ?? '-'))}
            alreadyRated={sameDay ? Object.fromEntries(sameDay.ratings.map((x) => [x.user_id, x.overall_rating])) : undefined}
          />
        )}
        <div className="sticky-save">
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn block" disabled={saving}>{saving ? 'Saving…' : sameDay ? 'Add to that visit' : visitId || ready.any || ready.problem ? 'Save visit' : 'Save without a rating'}</button>
        </div>
        {visitId && !joining && <button type="button" className="btn danger block" onClick={remove}>Delete visit</button>}
      </form>
    </div>
  );
}
