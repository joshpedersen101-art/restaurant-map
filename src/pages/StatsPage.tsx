import { useMemo, useState } from 'react';
import { Header } from '../components/Header';
import { ErrorNote, LoadFailed } from '../components/LoadState';
import { useAppData } from '../hooks/useAppData';
import { formatRating } from '../lib/format';

export function StatsPage() {
  const { restaurants, userId, partner, loadState } = useAppData();
  const [showTable, setShowTable] = useState(false);

  const s = useMemo(() => {
    const visited = restaurants.filter((r) => r.status === 'visited');
    const visits = restaurants.flatMap((r) => r.visits);
    const ratings = restaurants.flatMap((r) => r.ratings);
    const count = (xs: (string | null)[]) => {
      const m = new Map<string, number>();
      for (const x of xs) if (x) m.set(x, (m.get(x) ?? 0) + 1);
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const cuisines = count(visited.map((r) => r.cuisine));
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    // Last 12 months, oldest → newest, including empty months.
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return { key, label: d.toLocaleDateString(undefined, { month: 'short' }), full: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), n: visits.filter((v) => v.visit_date.startsWith(key)).length };
    });
    return {
      places: visited.length,
      wantToTry: restaurants.length - visited.length,
      visits: visits.length,
      cities: new Set(visited.map((r) => r.city && `${r.city}|${r.country}`).filter(Boolean)).size,
      countries: new Set(visited.map((r) => r.country).filter(Boolean)).size,
      topCuisine: cuisines[0]?.[0] ?? '–',
      cuisines: cuisines.slice(0, 6),
      myAvg: avg(ratings.filter((x) => x.user_id === userId).map((x) => x.overall_rating)),
      herAvg: partner ? avg(ratings.filter((x) => x.user_id === partner.id).map((x) => x.overall_rating)) : null,
      favorites: restaurants.filter((r) => r.is_favorite).length,
      months,
      maxMonth: Math.max(1, ...months.map((m) => m.n)),
    };
  }, [restaurants, userId, partner]);

  const tile = (label: string, value: string | number) => (
    <div className="stat-tile">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );

  if (loadState !== 'ready') {
    return (
      <div className="page with-tabs">
        <Header title="Stats" back={false} />
        <div className="content">
          {loadState === 'failed' ? <LoadFailed what="your stats" /> : (
            <div role="status" aria-label="Loading">
              <div className="stat-grid" aria-hidden>
                {Array.from({ length: 8 }, (_, i) => <div key={i} className="stat-tile"><span className="skeleton line big" /><span className="skeleton line thin" /></div>)}
              </div>
              <div className="card skeleton chart-shape" aria-hidden />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page with-tabs">
      <Header title="Stats" back={false} />
      <div className="content">
        <ErrorNote />
        <div className="stat-grid">
          {tile('Restaurants', s.places)}
          {tile('Visits', s.visits)}
          {tile('Cities', s.cities)}
          {tile('Countries', s.countries)}
          {tile('Favorites', s.favorites)}
          {tile('Want to try', s.wantToTry)}
          {tile('Top cuisine', s.topCuisine)}
          {tile('Your avg rating', formatRating(s.myAvg == null ? null : Math.round(s.myAvg * 10) / 10))}
          {partner && tile(`${partner.display_name}'s avg`, formatRating(s.herAvg == null ? null : Math.round(s.herAvg * 10) / 10))}
        </div>

        <div className="card">
          <div className="row between">
            <h2 className="chart-title">Visits per month</h2>
            <button className="link-btn" onClick={() => setShowTable(!showTable)}>{showTable ? 'Show chart' : 'Show table'}</button>
          </div>
          {showTable ? (
            <table className="table">
              <thead><tr><th>Month</th><th>Visits</th></tr></thead>
              <tbody>{s.months.map((m) => <tr key={m.key}><td>{m.full}</td><td>{m.n}</td></tr>)}</tbody>
            </table>
          ) : (
            <div className="bars" role="img" aria-label={`Visits per month: ${s.months.map((m) => `${m.full} ${m.n}`).join(', ')}`}>
              {s.months.map((m) => (
                <div key={m.key} className="bar-col" title={`${m.full}: ${m.n} visit${m.n === 1 ? '' : 's'}`} tabIndex={0}>
                  <span className="bar-value">{m.n || ''}</span>
                  <div className="bar" style={{ height: `${(m.n / s.maxMonth) * 100}%` }} />
                  <span className="bar-label">{m.label.slice(0, 1)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {s.cuisines.length > 0 && (
          <div className="card">
            <h2 className="chart-title">Most-eaten cuisines</h2>
            {s.cuisines.map(([c, n]) => (
              <div key={c} className="hbar-row">
                <span className="hbar-label">{c}</span>
                <div className="hbar-track"><div className="hbar" style={{ width: `${(n / s.cuisines[0][1]) * 100}%` }} /></div>
                <span className="hbar-value">{n}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
