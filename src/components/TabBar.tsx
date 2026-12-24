import { ChartColumn, Map as MapIcon, Settings, Trophy } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAppData } from '../hooks/useAppData';
import { placesToRate } from '../lib/toRate';

const tabs = [
  { to: '/', label: 'Map', Icon: MapIcon },
  { to: '/list', label: 'Rankings', Icon: Trophy },
  { to: '/stats', label: 'Stats', Icon: ChartColumn },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

/** Main menu: along the bottom on phones, down the left side on a computer. */
export function TabBar() {
  const { restaurants, members, userId } = useAppData();
  // Places your partner rated that you haven't yet, shown as a badge on Rankings.
  const toRate = placesToRate(restaurants, members, userId).length;
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} end className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
          <span className="tab-icon-wrap" aria-hidden>
            <Icon size={24} />
            {to === '/list' && toRate > 0 && <span className="tab-badge">{toRate}</span>}
          </span>
          <span>{label}{to === '/list' && toRate > 0 && <span className="sr-only"> ({toRate} to rate)</span>}</span>
        </NavLink>
      ))}
    </nav>
  );
}
