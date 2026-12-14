import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Header } from '../components/Header';
import { emptyVisit, VisitFields, visitSnapshot, type VisitState } from '../components/VisitFields';
import { useAppData, useRestaurant } from '../hooks/useAppData';
import * as api from '../lib/api';
import { UnsavedChangesPrompt } from '../components/UnsavedChangesPrompt';

/** Add a visit (one meal out, with everyone's ratings) or edit one. Anyone on the map can edit any visit. */
export function VisitForm() {
  const { id, visitId } = useParams();
  const r = useRestaurant(id);
  const { map, refresh, userId } = useAppData();
  const navigate = useNavigate();
  const [state, setState] = useState<VisitState>(() => emptyVisit(userId));
  const [loaded, setLoaded] = useState(!visitId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const existing = r?.visits.find((v) => v.id === visitId);
  const [baseline, setBaseline] = useState<string | null>(() => (visitId ? null : visitSnapshot(emptyVisit(userId))));
  const leaving = useRef(false);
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
      setState(loadedState);
      setBaseline(visitSnapshot(loadedState));
      setLoaded(true);
    }
  }, [existing, loaded]);

  if (!r || !map) return <div className="page"><Header title="Visit" /><div className="content muted">Loading…</div></div>;
  if (visitId && !existing && loaded) return <div className="page"><Header title="Visit" /><div className="content">This visit was deleted.</div></div>;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const vid = await api.saveVisit(r.id, state.visit_date, state.ratings, state.dishes, visitId);
      if (state.files.length) await api.uploadPhotos(map.id, r.id, vid, state.files);
      if (r.status === 'want_to_try') await api.updateRestaurant(r.id, { status: 'visited' });
      await refresh();
      leaving.current = true;
      navigate(`/restaurant/${r.id}`, { replace: true });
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
    navigate(`/restaurant/${r.id}`, { replace: true });
  };

  return (
    <div className="page">
      <Header title={visitId ? 'Edit visit' : `Visit · ${r.name}`} />
      <UnsavedChangesPrompt when={dirty} what="visit" />
      <form className="content form" onSubmit={save}>
        {loaded && <VisitFields value={state} onChange={setState} restaurantName={r.name} />}
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button className="btn block" disabled={saving}>{saving ? 'Saving…' : 'Save visit'}</button>
          {visitId && <button type="button" className="btn danger block" onClick={remove}>Delete visit</button>}
        </div>
      </form>
    </div>
  );
}
