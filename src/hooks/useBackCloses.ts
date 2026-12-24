import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

let nextId = 1;

/**
 * Makes the phone's Back button / swipe close an open pop-up instead of leaving the screen.
 * Opening adds one history step for the pop-up; going back removes it, and closing the pop-up any other way does too.
 */
export function useBackCloses(open: boolean, onClose: () => void, enabled = true) {
  const navigate = useNavigate();
  const location = useLocation();
  const id = useRef(0);
  if (!id.current) id.current = nextId++;
  const step = useRef<'none' | 'adding' | 'added'>('none');
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!enabled) return;
    const state = location.state as { overlay?: number } | null;
    const here = state?.overlay === id.current;
    if (open && step.current === 'none') {
      step.current = 'adding';
      navigate(location, { state: { ...state, overlay: id.current }, preventScrollReset: true });
      return;
    }
    if (step.current === 'adding' && here) step.current = 'added';
    if (step.current !== 'added') return;
    if (!here) {
      step.current = 'none'; // went back
      if (open) close.current();
    } else if (!open) {
      step.current = 'none'; // closed with a button
      navigate(-1);
    }
  }, [open, enabled, location, navigate]);
}
