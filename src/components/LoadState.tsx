import { CloudOff, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { useAppData } from '../hooks/useAppData';
import { Header } from './Header';

/** Button that loads everything again, showing that it's working on it. */
export function RetryButton({ className = 'btn' }: { className?: string }) {
  const { retry } = useAppData();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await retry();
        setBusy(false);
      }}
    >
      <RotateCw size={18} className={busy ? 'spin' : ''} /> {busy ? 'Trying…' : 'Try again'}
    </button>
  );
}

/** "Couldn't load" message with a Try again button, so a failed load never looks like an empty map. */
export function LoadFailed({ what = 'your places' }: { what?: string }) {
  const { error } = useAppData();
  return (
    <div className="load-failed" role="alert">
      <CloudOff size={36} aria-hidden />
      <b>Couldn't load {what}</b>
      <p className="muted">{error} Nothing has been deleted.</p>
      <RetryButton />
    </div>
  );
}

/** Small note when a refresh or save failed but the places are still on screen. */
export function ErrorNote() {
  const { error, loadState } = useAppData();
  if (!error || loadState !== 'ready') return null;
  return (
    <div className="toast error error-note" role="alert">
      <span className="grow">{error}</span>
      <RetryButton className="btn secondary small" />
    </div>
  );
}

/** Gray placeholder rows shown while a list loads. */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="list" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="list-item skeleton-row" aria-hidden>
          <span className="skeleton list-thumb" />
          <span className="list-main">
            <span className="skeleton line" style={{ width: `${70 - (i % 3) * 12}%` }} />
            <span className="skeleton line thin" style={{ width: `${50 - (i % 2) * 10}%` }} />
          </span>
          <span className="skeleton badge-shape" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder for a place's page. */
export function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <div className="skeleton hero-shape" />
      <div className="skeleton line title-line" />
      <div className="skeleton line thin" style={{ width: '45%' }} />
      <div className="skeleton ratings-shape" />
    </div>
  );
}

/** A page about one place that isn't here: still loading, couldn't load, or really gone. */
export function PlaceMissing({ title }: { title: string }) {
  const { loadState } = useAppData();
  return (
    <div className="page">
      <Header title={title} />
      <div className="content">
        {loadState === 'loading' && <DetailSkeleton />}
        {loadState === 'failed' && <LoadFailed what="this place" />}
        {loadState === 'ready' && <p className="muted">This restaurant was deleted.</p>}
      </div>
    </div>
  );
}
