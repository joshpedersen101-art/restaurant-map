import { Moon, Sun } from 'lucide-react';
import { useSettings } from '../hooks/useSettings';

/** Round sun/moon button that flips between light and dark mode. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { isDark, setTheme } = useSettings();
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button className={`theme-toggle ${className}`} aria-label={label} title={label} onClick={() => setTheme(isDark ? 'light' : 'dark')}>
      <span key={isDark ? 'sun' : 'moon'} className="theme-icon" aria-hidden>{isDark ? <Sun size={22} /> : <Moon size={22} />}</span>
    </button>
  );
}
