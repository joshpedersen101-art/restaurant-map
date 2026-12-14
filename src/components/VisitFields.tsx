import { useState } from 'react';
import { RatingSlider, SubRating } from './Rating';
import { PhotoPicker } from './PhotoPicker';
import type { DishInput, VisitInput } from '../lib/api';

export interface VisitState {
  visit: VisitInput;
  dishes: DishInput[];
  files: File[];
}

export function VisitFields({ value, onChange }: { value: VisitState; onChange: (v: VisitState) => void }) {
  const { visit, dishes, files } = value;
  const hasSub = [visit.food_rating, visit.service_rating, visit.atmosphere_rating, visit.value_rating].some((x) => x != null);
  const [showSub, setShowSub] = useState(hasSub);
  const setVisit = (patch: Partial<VisitInput>) => onChange({ ...value, visit: { ...visit, ...patch } });
  const setDish = (i: number, patch: Partial<DishInput>) => onChange({ ...value, dishes: dishes.map((d, j) => (j === i ? { ...d, ...patch } : d)) });

  return (
    <>
      <label className="field">
        <span>Date of visit</span>
        <input type="date" value={visit.visit_date} onChange={(e) => setVisit({ visit_date: e.target.value })} required />
      </label>

      <RatingSlider value={visit.overall_rating} onChange={(v) => setVisit({ overall_rating: v })} label="Your rating" />

      {showSub ? (
        <div className="card">
          <SubRating label="Food" value={visit.food_rating} onChange={(v) => setVisit({ food_rating: v })} />
          <SubRating label="Service" value={visit.service_rating} onChange={(v) => setVisit({ service_rating: v })} />
          <SubRating label="Atmosphere" value={visit.atmosphere_rating} onChange={(v) => setVisit({ atmosphere_rating: v })} />
          <SubRating label="Value" value={visit.value_rating} onChange={(v) => setVisit({ value_rating: v })} />
        </div>
      ) : (
        <button type="button" className="link-btn" onClick={() => setShowSub(true)}>+ Rate food, service, atmosphere & value</button>
      )}

      <label className="field">
        <span>Notes</span>
        <textarea rows={4} placeholder="What you ordered, what to get next time, who you went with…" value={visit.notes ?? ''} onChange={(e) => setVisit({ notes: e.target.value })} />
      </label>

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

      <div className="field">
        <span>Photos</span>
        <PhotoPicker files={files} onChange={(f) => onChange({ ...value, files: f })} />
      </div>
    </>
  );
}
