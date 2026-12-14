import { useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import { fixGrammar, type GrammarChange } from '../lib/grammar';
import { formatRating } from '../lib/format';
import type { RatingDrafts, RatingInput } from '../lib/api';
import { RatingSlider, SubRating } from './Rating';

export const defaultRating = (): RatingInput => ({
  overall_rating: 7,
  food_rating: null,
  service_rating: null,
  atmosphere_rating: null,
  value_rating: null,
  notes: '',
});

/** Notes box with the ✨ grammar & spelling fixer. */
export function NotesField({ value, onChange, keepWords = [], label = 'Notes', placeholder }: {
  value: string;
  onChange: (v: string) => void;
  keepWords?: string[];
  label?: string;
  placeholder?: string;
}) {
  const [checking, setChecking] = useState(false);
  const [suggestion, setSuggestion] = useState<{ fixed: string; changes: GrammarChange[] } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const check = async () => {
    if (!value.trim()) return;
    setChecking(true);
    setMsg(null);
    setSuggestion(null);
    try {
      const result = await fixGrammar(value, keepWords);
      if (result.changes.length === 0) setMsg('✅ Looks good, nothing to fix.');
      else setSuggestion(result);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <label className="field">
        <span>{label}</span>
        <textarea rows={3} placeholder={placeholder} value={value} onChange={(e) => { onChange(e.target.value); setSuggestion(null); setMsg(null); }} />
      </label>
      {value.trim().length > 0 && !suggestion && (
        <div className="grammar-row">
          <button type="button" className="btn secondary small" onClick={check} disabled={checking}>
            {checking ? 'Checking…' : '✨ Fix grammar & spelling'}
          </button>
          {msg && <span className="muted small">{msg}</span>}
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
            <button type="button" className="btn small" onClick={() => { onChange(suggestion.fixed); setSuggestion(null); setMsg('✅ Fixed!'); }}>Use fixed text</button>
            <button type="button" className="btn secondary small" onClick={() => setSuggestion(null)}>Keep mine</button>
          </div>
        </div>
      )}
    </>
  );
}

/** One person's rating: overall slider, optional food/service/atmosphere/value, and notes. */
function RatingBlock({ value, onChange, label, isMe, onRemove, keepWords }: {
  value: RatingInput;
  onChange: (v: RatingInput) => void;
  label: string;
  isMe: boolean;
  onRemove: () => void;
  keepWords: string[];
}) {
  const set = (patch: Partial<RatingInput>) => onChange({ ...value, ...patch });
  const hasSub = [value.food_rating, value.service_rating, value.atmosphere_rating, value.value_rating].some((x) => x != null);
  const [showSub, setShowSub] = useState(hasSub);

  return (
    <div className={`rating-block ${isMe ? 'mine' : ''}`}>
      <div className="rating-block-head">
        <b>{label}</b>
        <button type="button" className="link-btn small" onClick={onRemove}>Remove</button>
      </div>
      <RatingSlider value={value.overall_rating} onChange={(v) => set({ overall_rating: v })} label="Overall" />
      {showSub ? (
        <div className="card">
          <SubRating label="Food" value={value.food_rating} onChange={(v) => set({ food_rating: v })} />
          <SubRating label="Service" value={value.service_rating} onChange={(v) => set({ service_rating: v })} />
          <SubRating label="Atmosphere" value={value.atmosphere_rating} onChange={(v) => set({ atmosphere_rating: v })} />
          <SubRating label="Value" value={value.value_rating} onChange={(v) => set({ value_rating: v })} />
        </div>
      ) : (
        <button type="button" className="link-btn" onClick={() => setShowSub(true)}>+ Rate food, service, atmosphere & value</button>
      )}
      <NotesField
        value={value.notes ?? ''}
        onChange={(notes) => set({ notes })}
        keepWords={keepWords}
        label={isMe ? 'Your notes' : 'Their notes'}
        placeholder={isMe ? 'What you ordered, what to get next time…' : 'What they thought…'}
      />
    </div>
  );
}

/** A rating for each person on the map: yours open by default, everyone else's one tap away. */
export function RatingsEditor({ value, onChange, keepWords = [], alreadyRated = {} }: {
  value: RatingDrafts;
  onChange: (v: RatingDrafts) => void;
  keepWords?: string[];
  /** People who already rated the visit this will be added to (shown, not editable here). */
  alreadyRated?: Record<string, number>;
}) {
  const { members, userId, nameOf } = useAppData();
  const people = [...members].sort((a, b) => (a.id === userId ? -1 : b.id === userId ? 1 : 0));
  const set = (uid: string, d: RatingInput | null) => onChange({ ...value, [uid]: d });

  return (
    <div className="ratings-editor">
      {people.map((p) => {
        const isMe = p.id === userId;
        const name = isMe ? 'Your' : `${nameOf(p.id)}'s`;
        const d = value[p.id];
        if (!d && p.id in alreadyRated) {
          return <div key={p.id} className="already-rated">✓ {isMe ? 'You' : nameOf(p.id)} already rated it {formatRating(alreadyRated[p.id])}</div>;
        }
        return d ? (
          <RatingBlock key={p.id} value={d} onChange={(v) => set(p.id, v)} label={`${name} rating`} isMe={isMe} onRemove={() => set(p.id, null)} keepWords={keepWords} />
        ) : (
          <button key={p.id} type="button" className="add-rating" onClick={() => set(p.id, defaultRating())}>
            ➕ Add {isMe ? 'your' : `${nameOf(p.id)}'s`} rating
          </button>
        );
      })}
      {people.length < 2 && <p className="muted small">Once someone joins your map with the invite code, you can add their rating here too.</p>}
    </div>
  );
}
