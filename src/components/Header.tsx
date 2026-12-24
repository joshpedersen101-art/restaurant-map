import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { goBack } from '../lib/history';

export function Header({ title, back = true, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="header">
      {back ? (
        <button className="icon-btn" aria-label="Back" onClick={() => goBack(navigate)}>
          <ChevronLeft size={28} />
        </button>
      ) : (
        <span className="icon-btn-spacer" />
      )}
      {title ? <h1>{title}</h1> : <span className="grow" />}
      <div className="header-right">{right ?? <span className="icon-btn-spacer" />}</div>
    </header>
  );
}
