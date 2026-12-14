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

/** One star, filled 0, half or all the way. */
function Star({ fill }: { fill: number }) {
  return (
    <span className="star" aria-hidden>
      <span className="star-bg">★</span>
      <span className="star-fg" style={{ width: `${fill * 100}%` }}>★</span>
    </span>
  );
}

const starFill = (value: number | null, n: number) => (value == null ? 0 : Math.max(0, Math.min(1, value - (n - 1))));

/** Optional 1–5 sub-rating in half stars: tap the left half of a star for .5, the right half for a whole star. Tap your pick again to clear. */
export function HalfStarPicker({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  const pick = (v: number) => onChange(value === v ? null : v);
  return (
    <div className="half-stars" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className="star-slot">
          <Star fill={starFill(value, n)} />
          <button type="button" role="radio" aria-checked={value === n - 0.5} aria-label={`${n - 0.5} of 5`} className="half left" onClick={() => pick(n - 0.5)} />
          <button type="button" role="radio" aria-checked={value === n} aria-label={`${n} of 5`} className="half right" onClick={() => pick(n)} />
        </span>
      ))}
    </div>
  );
}

export function SubRatingDisplay({ label, value }: { label: string; value: number | null }) {
  if (value == null) return null;
  return (
    <div className="sub-rating display">
      <span>{label}</span>
      <span className="stars" aria-label={`${value} of 5`}>
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} fill={starFill(value, n)} />)}
      </span>
    </div>
  );
}
