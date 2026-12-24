import { useEffect, useId, useState } from 'react';
import { Check, Lightbulb, Plus, Sparkles } from 'lucide-react';
import { useAppData } from '../hooks/useAppData';
import { fixGrammar, type GrammarChange } from '../lib/grammar';
import { formatRating, ratingTone } from '../lib/format';
import type { RatingDrafts, RatingInput } from '../lib/api';
import { HalfStarPicker, RatingBadge } from './Rating';

/** A rating that's been started. The score stays blank until someone picks one. */
export const defaultRating = (): RatingInput => ({
  overall_rating: null,
  food_rating: null,
  service_rating: null,
  atmosphere_rating: null,
  value_rating: null,
  notes: '',
});

/** Notes box with the ✨ grammar & spelling fixer. */
export function NotesField({ value, onChange, keepWords = [], label = 'Notes', placeholder, compact = false }: {
  value: string;
  onChange: (v: string) => void;
  keepWords?: string[];
  label?: string;
  placeholder?: string;
  /** Put a small "Fix grammar" button beside the label instead of a row under the box. */
  compact?: boolean;
}) {
  const inputId = useId();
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
      if (result.changes.length === 0) setMsg('Looks good, nothing to fix.');
      else setSuggestion(result);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  const textarea = (
    <textarea id={inputId} rows={3} placeholder={placeholder} value={value} onChange={(e) => { onChange(e.target.value); setSuggestion(null); setMsg(null); }} />
  );
  const canCheck = value.trim().length > 0 && !suggestion;

  return (
    <>
      {compact ? (
        <div className="field notes-compact">
          <div className="notes-head">
            <label htmlFor={inputId}>{label}</label>
            {canCheck && (
              <button type="button" className="fix-btn" onClick={check} disabled={checking}>
                {checking ? 'Checking…' : <><Sparkles size={14} /> Fix grammar</>}
              </button>
            )}
          </div>
          {textarea}
          {msg && <span className="muted small">{msg}</span>}
        </div>
      ) : (
        <label className="field">
          <span>{label}</span>
          {textarea}
        </label>
      )}
      {!compact && canCheck && (
        <div className="grammar-row">
          <button type="button" className="btn secondary small" onClick={check} disabled={checking}>
            {checking ? 'Checking…' : <><Sparkles size={16} /> Fix grammar & spelling</>}
          </button>
          {msg && <span className="muted small">{msg}</span>}
        </div>
      )}
      {suggestion && (
        <div className="card grammar-card">
          <b className="with-icon"><Sparkles size={16} aria-hidden /> Suggested fix ({suggestion.changes.length} change{suggestion.changes.length === 1 ? '' : 's'})</b>
          <ul className="grammar-changes">
            {suggestion.changes.map((c, i) => (
              <li key={i} title={c.why}><s>{c.from || '·'}</s> → <ins>{c.to || '(remove)'}</ins></li>
            ))}
          </ul>
          <p className="grammar-preview">{suggestion.fixed}</p>
          <div className="row gap">
            <button type="button" className="btn small" onClick={() => { onChange(suggestion.fixed); setSuggestion(null); setMsg('Fixed!'); }}>Use fixed text</button>
            <button type="button" className="btn secondary small" onClick={() => setSuggestion(null)}>Keep mine</button>
          </div>
        </div>
      )}
    </>
  );
}

/** A word for the score, so the number means something at a glance. */
export function ratingWord(v: number) {
  if (v >= 9.5) return 'Perfect';
  if (v >= 8.5) return 'Amazing';
  if (v >= 7.5) return 'Great';
  if (v >= 6.5) return 'Good';
  if (v >= 5) return 'Okay';
  if (v >= 3) return 'Not great';
  return 'Never again';
}

const SUBS = [
  { key: 'food_rating', label: 'Food' },
  { key: 'service_rating', label: 'Service' },
  { key: 'atmosphere_rating', label: 'Vibe', full: 'Atmosphere' },
  { key: 'value_rating', label: 'Value' },
] as const;
type SubKey = (typeof SUBS)[number]['key'];

/** How much each star rating counts toward the suggested overall score: food and value matter most. */
export const SUB_WEIGHTS: Record<SubKey, number> = { food_rating: 0.35, value_rating: 0.35, service_rating: 0.15, atmosphere_rating: 0.15 };

/**
 * A 1–10 overall score suggested by the stars (1★ → 1, 5★ → 10), weighted by SUB_WEIGHTS over
 * whichever categories were rated, rounded to the nearest quarter. Null when no stars are set.
 */
export function suggestedOverall(r: RatingInput): number | null {
  let total = 0;
  let weight = 0;
  for (const { key } of SUBS) {
    const v = r[key];
    if (v == null) continue;
    total += SUB_WEIGHTS[key] * (1 + ((v - 1) * 9) / 4);
    weight += SUB_WEIGHTS[key];
  }
  if (!weight) return null;
  return Math.min(10, Math.max(1, Math.round((total / weight) * 4) / 4));
}

/**
 * Get ratings ready to save: ones nobody filled in are dropped, and a rating with stars or notes
 * but no overall score gives a `problem` to show instead of saving a made-up score.
 */
export function readyRatings(ratings: RatingDrafts, who: (uid: string) => string): { ratings: RatingDrafts; problem: string | null; any: boolean } {
  const out: RatingDrafts = {};
  let problem: string | null = null;
  for (const [uid, d] of Object.entries(ratings)) {
    out[uid] = d;
    if (!d || d.overall_rating != null) continue;
    out[uid] = null;
    const suggestion = suggestedOverall(d);
    if (suggestion == null && !d.notes?.trim()) continue;
    const name = who(uid);
    problem ??= `${name === 'You' ? 'Your rating' : `${name}'s rating`} needs an overall score.${suggestion != null ? ` The stars suggest ${formatRating(suggestion)}.` : ' Slide to pick one.'}`;
  }
  return { ratings: out, problem, any: Object.values(out).some(Boolean) };
}

/** The selected person's rating: big score, slider, food/service/vibe/value chips, notes. */
export function RatingPanel({ value, onChange, name, isMe, onRemove, keepWords, removeLabel }: {
  value: RatingInput;
  onChange: (v: RatingInput) => void;
  name: string;
  isMe: boolean;
  onRemove: () => void;
  keepWords: string[];
  removeLabel?: string;
}) {
  const set = (patch: Partial<RatingInput>) => onChange({ ...value, ...patch });
  const [openSub, setOpenSub] = useState<SubKey | null>(null);
  const open = SUBS.find((x) => x.key === openSub);
  const suggestion = suggestedOverall(value);
  const score = value.overall_rating;
  const tone = ratingTone(score);

  return (
    <div className={`rating-panel ${isMe ? 'mine' : ''}`}>
      <div className="big-score">
        <span className={`big-score-num ${score == null ? 'blank' : ''}`}>{formatRating(score)}</span>
        <span className={`big-score-word word-${tone}`}>{score == null ? 'Slide to pick a score' : ratingWord(score)}</span>
      </div>
      <div className="score-slider">
        <span aria-hidden>1</span>
        <input
          type="range"
          min={1}
          max={10}
          step={0.25}
          value={score ?? 5.5}
          className={score == null ? 'blank' : ''}
          onChange={(e) => set({ overall_rating: Number(e.target.value) })}
          // Tapping right where the blank slider already sits doesn't count as a change, so pick that score here.
          onPointerUp={(e) => { if (score == null) set({ overall_rating: Number(e.currentTarget.value) }); }}
          aria-label={isMe ? 'Your score' : `${name}'s score`}
          aria-valuetext={score == null ? 'No score yet' : `${formatRating(score)} out of 10`}
        />
        <span aria-hidden>10</span>
      </div>

      <div className="sub-chips">
        {SUBS.map((x) => {
          const v = value[x.key];
          return (
            <button
              key={x.key}
              type="button"
              className={`sub-chip ${openSub === x.key ? 'open' : ''} ${v != null ? 'set' : ''}`}
              aria-expanded={openSub === x.key}
              aria-label={`${'full' in x ? x.full : x.label}: ${v != null ? `${v} of 5` : 'not rated'}`}
              onClick={() => setOpenSub(openSub === x.key ? null : x.key)}
            >
              <span className="sub-chip-label">{x.label}</span>
              <span className="sub-chip-val">{v != null ? `${v}/5` : '–'}</span>
            </button>
          );
        })}
      </div>
      {open && (
        <div className="sub-picker">
          <div className="sub-picker-head">
            <b>{'full' in open ? open.full : open.label}</b>
            <span className="muted small">{value[open.key] != null ? `${value[open.key]} of 5` : 'Tap a star · left half = ½'}</span>
            <button type="button" className="link-btn small" onClick={() => setOpenSub(null)}>Done</button>
          </div>
          <HalfStarPicker label={'full' in open ? open.full : open.label} value={value[open.key]} onChange={(v) => set({ [open.key]: v } as Partial<RatingInput>)} />
        </div>
      )}

      {suggestion != null && (
        <div className={`suggest-row ${suggestion === score ? 'match' : ''}`}>
          <div className="suggest-text">
            <span className="with-icon">{suggestion === score ? <><Check size={16} aria-hidden /> Your score matches your stars</> : <><Lightbulb size={16} aria-hidden /> <span>Your stars suggest <b>{formatRating(suggestion)}</b></span></>}</span>
            <span className="muted small">Food &amp; value count most</span>
          </div>
          {suggestion !== score && (
            <button type="button" className="btn small" onClick={() => set({ overall_rating: suggestion })}>Use {formatRating(suggestion)}</button>
          )}
        </div>
      )}

      <NotesField
        compact
        value={value.notes ?? ''}
        onChange={(notes) => set({ notes })}
        keepWords={keepWords}
        label={isMe ? 'Your notes' : `${name}'s notes`}
        placeholder={isMe ? 'What you ordered, what to get next time…' : 'What they thought…'}
      />
      {(removeLabel || value.overall_rating != null || suggestedOverall(value) != null || value.notes?.trim()) && (
        <button type="button" className="link-btn small remove-rating" onClick={onRemove}>
          {removeLabel ?? `Remove ${isMe ? 'your' : `${name}'s`} rating`}
        </button>
      )}
    </div>
  );
}

/**
 * Everyone's ratings, one person at a time: a row of names on top (with their score),
 * tap one to rate as them, or "+ Name" to start their rating.
 */
export function RatingsEditor({ value, onChange, keepWords = [], alreadyRated = {}, initialPerson }: {
  value: RatingDrafts;
  /** Open on this person's rating (e.g. you tapped their score on the map). */
  initialPerson?: string | null;
  onChange: (v: RatingDrafts) => void;
  keepWords?: string[];
  /** People who already rated the visit this will be added to (shown, not editable here). */
  alreadyRated?: Record<string, number>;
}) {
  const { members, userId, nameOf } = useAppData();
  const people = [...members].sort((a, b) => (a.id === userId ? -1 : b.id === userId ? 1 : 0));
  const set = (uid: string, d: RatingInput | null) => onChange({ ...value, [uid]: d });
  const label = (uid: string) => (uid === userId ? 'You' : nameOf(uid));

  const firstWithDraft = () => people.find((p) => value[p.id])?.id ?? null;
  const [selected, setSelected] = useState<string | null>(() =>
    initialPerson && value[initialPerson] ? initialPerson : userId && value[userId] ? userId : firstWithDraft(),
  );
  // Keep the selection on someone who has a rating (e.g. after a remove, or once the visit loads).
  const selectedId = selected && (value[selected] || selected in alreadyRated) ? selected : firstWithDraft();
  useEffect(() => {
    if (selectedId !== selected) setSelected(selectedId);
  }, [selectedId, selected]);

  const draft = selectedId ? value[selectedId] : null;

  return (
    <div className="ratings-editor">
      <div className="person-tabs" role="tablist" aria-label="Whose rating">
        {people.map((p) => {
          const d = value[p.id];
          const prior = !d && p.id in alreadyRated ? alreadyRated[p.id] : null;
          if (d || prior != null) {
            const score = d ? d.overall_rating : prior;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={selectedId === p.id}
                className={`person-tab ${selectedId === p.id ? 'on' : ''} ${prior != null ? 'done' : ''}`}
                onClick={() => setSelected(p.id)}
              >
                <span className="person-tab-name">{prior != null && <Check size={15} aria-label="Already rated" />}{label(p.id)}</span>
                <RatingBadge value={score} size="sm" />
              </button>
            );
          }
          return (
            <button key={p.id} type="button" className="person-tab add" onClick={() => { set(p.id, defaultRating()); setSelected(p.id); }} aria-label={`Add ${p.id === userId ? 'your' : `${nameOf(p.id)}'s`} rating`}>
              <span className="person-tab-name"><Plus size={16} aria-hidden />{label(p.id)}</span>
            </button>
          );
        })}
      </div>

      {draft && selectedId ? (
        <RatingPanel
          key={selectedId}
          value={draft}
          onChange={(v) => set(selectedId, v)}
          name={nameOf(selectedId)}
          isMe={selectedId === userId}
          onRemove={() => set(selectedId, null)}
          keepWords={keepWords}
        />
      ) : selectedId && selectedId in alreadyRated ? (
        <div className="already-rated with-icon"><Check size={16} aria-hidden /> {selectedId === userId ? 'You' : nameOf(selectedId)} already rated this visit {formatRating(alreadyRated[selectedId])}.</div>
      ) : (
        <div className="rating-empty muted">Tap a name above to add a rating.</div>
      )}
      {people.length < 2 && <p className="muted small">Once someone joins your map with the invite code, you can add their rating here too.</p>}
    </div>
  );
}
