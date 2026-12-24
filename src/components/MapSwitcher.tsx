import { useState } from 'react';
import { ChevronDown, Globe, UsersRound } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useAppData } from '../hooks/useAppData';
import type { FoodMap } from '../types';

/** Two people for a partner map, a globe for a combined one. */
export const MapIcon = ({ kind, size = 18 }: Pick<FoodMap, 'kind'> & { size?: number }) => (kind === 'group' ? <Globe size={size} aria-hidden /> : <UsersRound size={size} aria-hidden />);

/** Chip showing which map you're on; tap to switch to another of your maps. Hidden if you only have one. */
export function MapSwitcher() {
  const { map, maps, switchMap } = useAppData();
  const [open, setOpen] = useState(false);
  if (!map || maps.length < 2) return null;

  return (
    <>
      <button className="chip map-chip" onClick={() => setOpen(true)} aria-label={`Map: ${map.name}. Switch map`}>
        <MapIcon kind={map.kind} size={16} /> <span className="map-chip-name">{map.name}</span> <ChevronDown size={16} />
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
              <MapIcon kind={m.kind} size={22} />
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
