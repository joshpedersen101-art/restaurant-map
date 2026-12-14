import { useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import * as api from '../lib/api';
import { formatDate } from '../lib/format';
import { RatingSlider } from './Rating';
import { defaultRating } from './RatingFields';
import type { Restaurant } from '../types';

/**
 * Inline slider to change someone's score without opening a form.
 * Updates their latest rating; if they haven't rated it yet, saves a rating that doesn't count as a visit.
 */
export function QuickRating({ r, forUser, onClose }: { r: Restaurant; forUser: string; onClose: () => void }) {
  const { userId, refresh, nameOf, map } = useAppData();
  // A rating from a partner map shown on this combined map can't be changed here: a new one is saved on this map instead.
  const latest = r.latestByUser[forUser] ?? null;
  const current = latest && !latest.readOnly ? latest : null;
  const [value, setValue] = useState(latest?.overall_rating ?? 7);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMe = forUser === userId;
  const whose = isMe ? 'Your' : `${nameOf(forUser)}'s`;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      if (current) await api.updateRating(current.id, { overall_rating: value });
      else await api.addRatings(await api.ensureOwnRow(map!.id, r), { [forUser]: { ...defaultRating(), overall_rating: value, notes: null } });
      await refresh();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <div className="quick-rating">
      <RatingSlider value={value} onChange={setValue} label={`${whose} rating`} />
      <p className="muted small">
        {current
          ? current.visit_id ? `Changes the rating from the visit on ${formatDate(current.date)}.` : `Changes the rating from ${formatDate(current.date)}.`
          : latest && r.linkedFrom
            ? `Saves a rating on this map only. ${r.linkedFrom.name} isn't changed.`
            : 'Saves a rating without counting a visit.'}
      </p>
      {error && <p className="small error-text">{error}</p>}
      <div className="row gap">
        <button className="btn" onClick={save} disabled={saving || (current != null && value === current.overall_rating)}>{saving ? 'Saving…' : 'Save rating'}</button>
        <button className="btn secondary" onClick={onClose} disabled={saving}>Cancel</button>
      </div>
    </div>
  );
}
