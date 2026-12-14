import { PhotoPicker } from './PhotoPicker';
import { defaultRating, RatingsEditor } from './RatingFields';
import type { DishInput, RatingDrafts } from '../lib/api';
import { todayISO } from '../lib/format';

export interface VisitState {
  visit_date: string;
  ratings: RatingDrafts;
  dishes: DishInput[];
  files: File[];
}

/** A new visit: today, with your rating started. */
export const emptyVisit = (userId: string | null): VisitState => ({
  visit_date: todayISO(),
  ratings: userId ? { [userId]: defaultRating() } : {},
  dishes: [],
  files: [],
});

/** Compare forms by content (photos by name/size, since File objects differ each time). */
export function visitSnapshot(v: VisitState) {
  return JSON.stringify({ ...v, files: v.files.map((f) => `${f.name}:${f.size}`) });
}

/**
 * Date, everyone's ratings, dishes and photos.
 * With `asVisit` off (rating without a visit), only the ratings and photos are shown.
 */
export function VisitFields({ value, onChange, restaurantName = '', asVisit = true, alreadyRated }: {
  value: VisitState;
  onChange: (v: VisitState) => void;
  restaurantName?: string;
  asVisit?: boolean;
  alreadyRated?: Record<string, number>;
}) {
  const { dishes, files } = value;
  const setDish = (i: number, patch: Partial<DishInput>) => onChange({ ...value, dishes: dishes.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const keepWords = [restaurantName, ...dishes.map((d) => d.name)];

  return (
    <>
      {asVisit && (
        <label className="field">
          <span>Date of visit</span>
          <input type="date" value={value.visit_date} onChange={(e) => onChange({ ...value, visit_date: e.target.value })} required />
        </label>
      )}

      <RatingsEditor value={value.ratings} onChange={(ratings) => onChange({ ...value, ratings })} keepWords={keepWords} alreadyRated={alreadyRated} />

      {asVisit && (
        <div className="field">
          <span>Dishes</span>
          {dishes.map((d, i) => (
            <div key={i} className="dish-row">
              <input placeholder="Dish name" value={d.name} onChange={(e) => setDish(i, { name: e.target.value })} aria-label="Dish name" />
              <select value={d.rating ?? ''} onChange={(e) => setDish(i, { rating: e.target.value ? Number(e.target.value) : null })} aria-label="Dish rating">
                <option value="">–/10</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}/10</option>)}
              </select>
              <button type="button" className={`chip ${d.would_order_again ? 'on' : ''}`} aria-pressed={!!d.would_order_again} onClick={() => setDish(i, { would_order_again: !d.would_order_again })} title="Would order again">
                🔁
              </button>
              <button type="button" className="icon-btn small" aria-label="Remove dish" onClick={() => onChange({ ...value, dishes: dishes.filter((_, j) => j !== i) })}>×</button>
            </div>
          ))}
          <button type="button" className="link-btn" onClick={() => onChange({ ...value, dishes: [...dishes, { name: '', rating: null, would_order_again: null }] })}>+ Add a dish</button>
          {dishes.length > 0 && <span className="muted small">🔁 = would order again</span>}
        </div>
      )}

      <div className="field">
        <span>Photos</span>
        <PhotoPicker files={files} onChange={(f) => onChange({ ...value, files: f })} />
      </div>
    </>
  );
}
