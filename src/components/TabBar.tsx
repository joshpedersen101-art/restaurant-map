import { NavLink } from 'react-router-dom';
import { useAppData } from '../hooks/useAppData';
import { placesToRate } from '../lib/toRate';

const tabs = [
  { to: '/', label: 'Map', icon: '🗺️' },
  { to: '/list', label: 'Rankings', icon: '🏆' },
  { to: '/stats', label: 'Stats', icon: '📊' },
  { to: '/settings', label: 'Settings', icon: '⚙️' },
];

export function TabBar() {
  const { restaurants, members, userId } = useAppData();
  // Places your partner rated that you haven't yet, shown as a badge on Rankings.
  const toRate = placesToRate(restaurants, members, userId).length;
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
          <span className="tab-icon-wrap" aria-hidden>
            <span className="tab-icon">{t.icon}</span>
            {t.to === '/list' && toRate > 0 && <span className="tab-badge">{toRate}</span>}
          </span>
          <span>{t.label}{t.to === '/list' && toRate > 0 && <span className="sr-only"> ({toRate} to rate)</span>}</span>
        </NavLink>
      ))}
    </nav>
  );
}
