import { formatRating, ratingTone } from '../lib/format';

export function RatingBadge({ value, size = 'md', label }: { value: number | null | undefined; size?: 'sm' | 'md' | 'lg'; label?: string }) {
  return (
    <span className={`rating-badge tone-${ratingTone(value)} size-${size}`} aria-label={`${label ?? 'Rating'} ${formatRating(value)} out of 10`}>
      {formatRating(value)}
    </span>
  );
}

/** 1–10 slider in quarter-point steps (7, 7.25, 7.5, 7.75…). */
export function RatingSlider({ value, onChange, label = 'Overall rating' }: { value: number; onChange: (v: number) => void; label?: string }) {
  return (
    <div className="rating-slider">
      <div className="rating-slider-top">
        <span className="label">{label}</span>
        <RatingBadge value={value} size="lg" />
      </div>
      <input type="range" min={1} max={10} step={0.25} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
      <div className="rating-scale" aria-hidden>
        <span>1 · Never again</span>
        <span>10 · Perfect</span>
      </div>
    </div>
  );
}

/** Optional 1–5 sub-rating (tap the same dot again to clear). */
export function SubRating({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="sub-rating">
      <span>{label}</span>
      <div role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${label} ${n} of 5`}
            className={`dot ${value != null && n <= value ? 'on' : ''}`}
            onClick={() => onChange(value === n ? null : n)}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  );
}

export function SubRatingDisplay({ label, value }: { label: string; value: number | null }) {
  if (value == null) return null;
  return (
    <div className="sub-rating display">
      <span>{label}</span>
      <span className="stars" aria-label={`${value} of 5`}>{'★'.repeat(value)}<span className="dim">{'★'.repeat(5 - value)}</span></span>
    </div>
  );
}
