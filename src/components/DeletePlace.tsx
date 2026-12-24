import { useRef, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BottomSheet } from './BottomSheet';
import { useAppData } from '../hooks/useAppData';
import * as api from '../lib/api';
import type { Restaurant } from '../types';

/** How long you hold a place in a list before it asks to delete it. */
export const HOLD_MS = 1500;

/** You can delete a place you added yourself (not one shown here from a partner map). */
export function canDeletePlace(r: Restaurant, userId: string | null) {
  return !!userId && !r.linkedFrom && (r.created_by === userId || r.created_by == null);
}

/** "Are you sure?" pop-up before a place is deleted. */
export function DeletePlaceSheet({ r, open, onClose, onDeleted }: { r: Restaurant | null; open: boolean; onClose: () => void; onDeleted?: () => void }) {
  const { refresh, userId, nameOf } = useAppData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!r) return null;

  const others = [...new Set(r.ratings.filter((x) => x.user_id !== userId).map((x) => nameOf(x.user_id)))];
  const what = [
    r.visits.length && `${r.visits.length} visit${r.visits.length === 1 ? '' : 's'}`,
    r.ratings.length && `${r.ratings.length} rating${r.ratings.length === 1 ? '' : 's'}`,
    r.photos.length && `${r.photos.length} photo${r.photos.length === 1 ? '' : 's'}`,
  ].filter(Boolean) as string[];

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteRestaurant(r);
      if (onDeleted) {
        await refresh();
        onDeleted();
      } else {
        onClose();
        await refresh();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={() => !busy && onClose()} label={`Delete ${r.name}?`}>
      <div className="install-ask">
        <span className="icon-circle danger" aria-hidden><Trash2 size={28} /></span>
        <h2>Delete {r.name}?</h2>
        <p className="muted">
          It'll be removed from the map{what.length ? <> along with its {joinAnd(what)}</> : null}
          {others.length ? <>, including <b>{joinAnd(others)}</b>'s</> : null}. This can't be undone.
        </p>
        {error && <p className="error-text">{error}</p>}
        <button className="btn danger-solid block" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Yes, delete it'}</button>
        <button className="btn secondary block" onClick={onClose} disabled={busy}>Cancel</button>
      </div>
    </BottomSheet>
  );
}

function joinAnd(xs: string[]) {
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** Small red "Delete this place" text, only for the person who added it. */
export function DeletePlaceLink({ r, onDeleted }: { r: Restaurant; onDeleted?: () => void }) {
  const { userId } = useAppData();
  const [open, setOpen] = useState(false);
  if (!canDeletePlace(r, userId)) return null;
  return (
    <>
      <button type="button" className="delete-link" onClick={() => setOpen(true)}>Delete this place</button>
      <DeletePlaceSheet r={r} open={open} onClose={() => setOpen(false)} onDeleted={onDeleted} />
    </>
  );
}

/**
 * A list row that opens the place when tapped and, if `onHold` is given,
 * asks to delete it when held down. A red bar fills while you hold.
 */
export function HoldableLink({ to, className, onHold, children }: { to: string; className: string; onHold?: () => void; children: ReactNode }) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const [holding, setHolding] = useState(false);

  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
    setHolding(false);
  };

  if (!onHold) return <Link to={to} className={className}>{children}</Link>;

  return (
    <Link
      to={to}
      className={`${className} holdable${holding ? ' holding' : ''}`}
      style={{ ['--hold-ms' as string]: `${HOLD_MS}ms` }}
      draggable={false}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        fired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        setHolding(true);
        timer.current = window.setTimeout(() => {
          fired.current = true;
          cancel();
          navigator.vibrate?.(30);
          onHold();
        }, HOLD_MS);
      }}
      onPointerMove={(e) => {
        // Scrolling the list isn't holding.
        if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // A finished hold opens the pop-up, not the place.
        if (fired.current) {
          e.preventDefault();
          fired.current = false;
        }
      }}
    >
      {children}
    </Link>
  );
}
