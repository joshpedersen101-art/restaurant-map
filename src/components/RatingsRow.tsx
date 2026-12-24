import { Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../hooks/useAppData';
import { ratingEditorPath } from '../lib/routes';
import { RatingBadge } from './Rating';
import type { Restaurant } from '../types';

/** Everyone's score plus Combined, in a row. Tap someone's score to open the full editor for it. */
export function RatingsRow({ r }: { r: Restaurant }) {
  const navigate = useNavigate();
  const { members, userId, nameOf } = useAppData();
  const people = [...members].sort((a, b) => (a.id === userId ? -1 : b.id === userId ? 1 : 0));
  return (
    <div className="ratings-row">
      {people.map((p) => (
        <button key={p.id} className="rating-cell tappable" onClick={() => navigate(ratingEditorPath(r, p.id))} aria-label={`Edit ${nameOf(p.id)}'s rating`}>
          <RatingBadge value={r.ratingByUser[p.id]} size="lg" label={`${nameOf(p.id)}'s rating`} />
          <span className="cell-name">{nameOf(p.id)} <Pencil size={12} className="edit-hint" aria-hidden /></span>
        </button>
      ))}
      <div className="rating-cell"><RatingBadge value={r.combinedRating} size="lg" label="Combined rating" /><span>Combined</span></div>
    </div>
  );
}
