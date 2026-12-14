import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_PRICE_BREAKS, priceLabel, type PriceBreaks, type Units } from '../lib/format';

export type Theme = 'system' | 'light' | 'dark';

interface Settings {
  units: Units;
  theme: Theme;
  isDark: boolean;
  setUnits: (u: Units) => void;
  setTheme: (t: Theme) => void;
  priceBreaks: PriceBreaks;
  setPriceBreaks: (b: PriceBreaks) => void;
}

const Ctx = createContext<Settings | null>(null);
const read = <T,>(key: string, fallback: T): T => (localStorage.getItem(key) as T | null) ?? fallback;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [units, setUnitsState] = useState<Units>(() => read('units', 'mi'));
  const [theme, setThemeState] = useState<Theme>(() => read('theme', 'system'));
  const [priceBreaks, setBreaksState] = useState<PriceBreaks>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('priceBreaks') ?? 'null');
      if (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && n > 0) && v[0] < v[1] && v[1] < v[2]) return v as PriceBreaks;
    } catch { /* fall through */ }
    return DEFAULT_PRICE_BREAKS;
  });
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

  const setPriceBreaks = (b: PriceBreaks) => {
    localStorage.setItem('priceBreaks', JSON.stringify(b));
    setBreaksState(b);
  };

  return <Ctx.Provider value={{ units, theme, isDark, setUnits, setTheme, priceBreaks, setPriceBreaks }}>{children}</Ctx.Provider>;
}

export function useSettings() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSettings must be inside SettingsProvider');
  return v;
}

/** Returns a function that turns a price level into "$$ ($10–20)" using your price ranges. */
export function useFormatPrice() {
  const { priceBreaks } = useSettings();
  return (p: number | null | undefined) => (p == null ? '' : priceLabel(p, priceBreaks));
}
