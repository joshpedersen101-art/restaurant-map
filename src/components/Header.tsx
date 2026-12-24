import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBack } from '../lib/history';

export function Header({ title, back = true, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="header">
      {back ? (
        <button className="icon-btn" aria-label="Back" onClick={() => goBack(navigate)}>
          ‹
        </button>
      ) : (
        <span className="icon-btn-spacer" />
      )}
      <h1>{title}</h1>
      <div className="header-right">{right ?? <span className="icon-btn-spacer" />}</div>
    </header>
  );
}
