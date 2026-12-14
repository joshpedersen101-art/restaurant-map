import { useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { useAppData } from '../hooks/useAppData';
import type { FoodMap } from '../types';

export const mapIcon = (m: Pick<FoodMap, 'kind'>) => (m.kind === 'group' ? '🌍' : '💑');

/** Chip showing which map you're on; tap to switch to another of your maps. Hidden if you only have one. */
export function MapSwitcher() {
  const { map, maps, switchMap } = useAppData();
  const [open, setOpen] = useState(false);
  if (!map || maps.length < 2) return null;

  return (
    <>
      <button className="chip map-chip" onClick={() => setOpen(true)} aria-label={`Map: ${map.name}. Switch map`}>
        {mapIcon(map)} {map.name} ▾
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} label="Switch map">
        <h2>Your maps</h2>
        <div className="map-list">
          {maps.map((m) => (
            <button
              key={m.id}
              className={`map-option ${m.id === map.id ? 'on' : ''}`}
              aria-current={m.id === map.id}
              onClick={async () => { setOpen(false); await switchMap(m.id); }}
            >
              <span className="map-option-icon" aria-hidden>{mapIcon(m)}</span>
              <span className="grow">
                <b>{m.name}</b>
                <span className="muted small">{m.kind === 'group' ? 'Combined map' : 'Partner map'}</span>
              </span>
              {m.id === map.id && <span className="pill">Open</span>}
            </button>
          ))}
        </div>
      </BottomSheet>
    </>
  );
}
