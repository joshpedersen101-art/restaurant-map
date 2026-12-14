import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Units } from '../lib/format';

export type Theme = 'system' | 'light' | 'dark';

interface Settings {
  units: Units;
  theme: Theme;
  isDark: boolean;
  setUnits: (u: Units) => void;
  setTheme: (t: Theme) => void;
}

const Ctx = createContext<Settings | null>(null);
const read = <T,>(key: string, fallback: T): T => (localStorage.getItem(key) as T | null) ?? fallback;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [units, setUnitsState] = useState<Units>(() => read('units', 'mi'));
  const [theme, setThemeState] = useState<Theme>(() => read('theme', 'system'));
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const fn = () => setSystemDark(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);

  const isDark = theme === 'dark' || (theme === 'system' && systemDark);
  useEffect(() => {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#1b1715' : '#e4572e');
  }, [isDark]);

  const setUnits = (u: Units) => {
    localStorage.setItem('units', u);
    setUnitsState(u);
  };
  const setTheme = (t: Theme) => {
    localStorage.setItem('theme', t);
    setThemeState(t);
  };

  return <Ctx.Provider value={{ units, theme, isDark, setUnits, setTheme }}>{children}</Ctx.Provider>;
}

export function useSettings() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSettings must be inside SettingsProvider');
  return v;
}

