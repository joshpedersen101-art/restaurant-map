import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../hooks/useAppData';
import * as api from '../lib/api';
import { formatDate } from '../lib/format';
import { RatingSlider } from './Rating';
import type { Restaurant } from '../types';

/** Your most recent visit here, which is what "your rating" comes from. */
export function myLatestVisit(r: Restaurant, userId: string | null) {
  return userId ? r.visits.find((v) => v.user_id === userId) ?? null : null;
}

/** Inline slider to change your rating without opening the full visit form. */
export function QuickRating({ r, onClose }: { r: Restaurant; onClose: () => void }) {
  const navigate = useNavigate();
  const { userId, refresh } = useAppData();
  const visit = myLatestVisit(r, userId);
  const [value, setValue] = useState(visit?.overall_rating ?? 7);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!visit) {
    return (
      <div className="quick-rating">
        <p className="muted small">You haven't rated {r.name} yet. Add a visit to give it a rating.</p>
        <div className="row gap">
          <button className="btn" onClick={() => navigate(`/restaurant/${r.id}/visit`)}>➕ Add visit</button>
          <button className="btn secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    );
  }

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.updateVisitRating(visit.id, value);
      await refresh();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <div className="quick-rating">
      <RatingSlider value={value} onChange={setValue} label="Your rating" />
      <p className="muted small">Changes your rating from your visit on {formatDate(visit.visit_date)}.</p>
      {error && <p className="small error-text">{error}</p>}
      <div className="row gap">
        <button className="btn" onClick={save} disabled={saving || value === visit.overall_rating}>{saving ? 'Saving…' : 'Save rating'}</button>
        <button className="btn secondary" onClick={onClose} disabled={saving}>Cancel</button>
      </div>
    </div>
  );
}
