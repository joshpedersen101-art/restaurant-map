import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Header } from '../components/Header';
import { VisitFields, type VisitState } from '../components/VisitFields';
import { useAppData, useRestaurant } from '../hooks/useAppData';
import * as api from '../lib/api';
import { emptyVisit } from './RestaurantForm';

/** Add a new visit (your own rating) or edit one of yours. */
export function VisitForm() {
  const { id, visitId } = useParams();
  const r = useRestaurant(id);
  const { map, refresh, userId } = useAppData();
  const navigate = useNavigate();
  const [state, setState] = useState<VisitState>(emptyVisit);
  const [loaded, setLoaded] = useState(!visitId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const existing = r?.visits.find((v) => v.id === visitId);

  useEffect(() => {
    if (existing && !loaded) {
      const { visit_date, overall_rating, food_rating, service_rating, atmosphere_rating, value_rating, notes, dishes } = existing;
      setState({
        visit: { visit_date, overall_rating, food_rating, service_rating, atmosphere_rating, value_rating, notes },
        dishes: dishes.map(({ name, rating, would_order_again }) => ({ name, rating, would_order_again })),
        files: [],
      });
      setLoaded(true);
    }
  }, [existing, loaded]);

  if (!r || !map) return <div className="page"><Header title="Visit" /><div className="content muted">Loading…</div></div>;
  if (existing && existing.user_id !== userId) return <div className="page"><Header title="Visit" /><div className="content">You can only edit your own ratings.</div></div>;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const vid = await api.saveVisit(r.id, state.visit, state.dishes, visitId);
      if (state.files.length) await api.uploadPhotos(map.id, r.id, vid, state.files);
      if (r.status === 'want_to_try') await api.updateRestaurant(r.id, { status: 'visited' });
      await refresh();
      navigate(`/restaurant/${r.id}`, { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!visitId || !confirm('Delete this visit?')) return;
    await api.deleteVisit(visitId);
    await refresh();
    navigate(`/restaurant/${r.id}`, { replace: true });
  };

  return (
    <div className="page">
      <Header title={visitId ? 'Edit visit' : `Visit · ${r.name}`} />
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
