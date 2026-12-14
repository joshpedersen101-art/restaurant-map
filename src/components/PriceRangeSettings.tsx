import { useEffect, useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import { DEFAULT_PRICE_BREAKS, PRICE_LABELS, priceRange, type PriceBreaks } from '../lib/format';

const isValid = (n: number[]) => n.every((x) => Number.isInteger(x) && x > 0) && n[0] < n[1] && n[1] < n[2];

/** Lets you set your own per-person dollar cutoffs for $, $$, $$$ and $$$$. */
export function PriceRangeSettings() {
  const { priceBreaks, setPriceBreaks } = useAppData();
  const [text, setText] = useState(priceBreaks.map(String));
  useEffect(() => setText(priceBreaks.map(String)), [priceBreaks]);

  const nums = text.map((t) => (t === '' ? NaN : Number(t)));
  const valid = isValid(nums);
  const preview = (valid ? nums : priceBreaks) as PriceBreaks;
  const isDefault = priceBreaks.every((n, i) => n === DEFAULT_PRICE_BREAKS[i]);

  const update = (i: number, v: string) => {
    const next = [...text];
    next[i] = v.replace(/\D/g, '');
    setText(next);
    const n = next.map((t) => (t === '' ? NaN : Number(t)));
    if (isValid(n)) setPriceBreaks(n as PriceBreaks);
  };

  const input = (i: number) => (
    <span className="price-input">
      $
      <input
        inputMode="numeric"
        value={text[i]}
        onChange={(e) => update(i, e.target.value)}
        onBlur={() => !valid && setText(priceBreaks.map(String))}
        aria-label={`${PRICE_LABELS[i + 1]} limit`}
      />
    </span>
  );

  return (
    <section className="card">
      <h2>Price ranges</h2>
      <p className="muted small">What each price level means to you, per person. Shared with everyone on your map, so you both see the same ranges.</p>
      <div className="price-rows">
        <div className="price-row"><b>$</b><span>under</span>{input(0)}</div>
        <div className="price-row"><b>$$</b><span>{`$${preview[0]} to`}</span>{input(1)}</div>
        <div className="price-row"><b>$$$</b><span>{`$${preview[1]} to`}</span>{input(2)}</div>
        <div className="price-row"><b>$$$$</b><span>{priceRange(4, preview)}</span></div>
      </div>
      {!valid && <p className="small error-text">Each number needs to be bigger than the one before it.</p>}
      {!isDefault && (
        <button className="btn secondary" onClick={() => setPriceBreaks(DEFAULT_PRICE_BREAKS)}>Reset to $10 / $20 / $40</button>
      )}
    </section>
  );
}
