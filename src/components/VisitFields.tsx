import { useState } from 'react';
import { RatingSlider, SubRating } from './Rating';
import { PhotoPicker } from './PhotoPicker';
import type { DishInput, VisitInput } from '../lib/api';
import { fixGrammar, type GrammarChange } from '../lib/grammar';

export interface VisitState {
  visit: VisitInput;
  dishes: DishInput[];
  files: File[];
}

export function VisitFields({ value, onChange, restaurantName = '' }: { value: VisitState; onChange: (v: VisitState) => void; restaurantName?: string }) {
  const { visit, dishes, files } = value;
  const hasSub = [visit.food_rating, visit.service_rating, visit.atmosphere_rating, visit.value_rating].some((x) => x != null);
  const [showSub, setShowSub] = useState(hasSub);
  const [checking, setChecking] = useState(false);
  const [suggestion, setSuggestion] = useState<{ fixed: string; changes: GrammarChange[] } | null>(null);
  const [grammarMsg, setGrammarMsg] = useState<string | null>(null);

  const checkGrammar = async () => {
    const text = visit.notes?.trim();
    if (!text) return;
    setChecking(true);
    setGrammarMsg(null);
    setSuggestion(null);
    try {
      const result = await fixGrammar(visit.notes!, [restaurantName, ...dishes.map((d) => d.name)]);
      if (result.changes.length === 0) setGrammarMsg('✅ Looks good, nothing to fix.');
      else setSuggestion(result);
    } catch (e) {
      setGrammarMsg((e as Error).message);
    } finally {
      setChecking(false);
    }
  };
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
        <textarea rows={4} placeholder="What you ordered, what to get next time, who you went with…" value={visit.notes ?? ''} onChange={(e) => { setVisit({ notes: e.target.value }); setSuggestion(null); setGrammarMsg(null); }} />
      </label>
      {(visit.notes?.trim().length ?? 0) > 0 && !suggestion && (
        <div className="grammar-row">
          <button type="button" className="btn secondary small" onClick={checkGrammar} disabled={checking}>
            {checking ? 'Checking…' : '✨ Fix grammar & spelling'}
          </button>
          {grammarMsg && <span className="muted small">{grammarMsg}</span>}
        </div>
      )}
      {suggestion && (
        <div className="card grammar-card">
          <b>✨ Suggested fix ({suggestion.changes.length} change{suggestion.changes.length === 1 ? '' : 's'})</b>
          <ul className="grammar-changes">
            {suggestion.changes.map((c, i) => (
              <li key={i} title={c.why}><s>{c.from || '·'}</s> → <ins>{c.to || '(remove)'}</ins></li>
            ))}
          </ul>
          <p className="grammar-preview">{suggestion.fixed}</p>
          <div className="row gap">
            <button type="button" className="btn small" onClick={() => { setVisit({ notes: suggestion.fixed }); setSuggestion(null); setGrammarMsg('✅ Fixed!'); }}>Use fixed text</button>
            <button type="button" className="btn secondary small" onClick={() => setSuggestion(null)}>Keep mine</button>
          </div>
        </div>
      )}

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
