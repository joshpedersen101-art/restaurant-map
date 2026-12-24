import { useEffect, type RefObject } from 'react';
import { PencilLine } from 'lucide-react';
import { useBlocker } from 'react-router-dom';
import { BottomSheet } from './BottomSheet';

/**
 * Asks "Discard changes?" when leaving a form with unsaved edits:
 * the Back button, swiping back, or switching screens. Closing/reloading the
 * page gets the browser's own "leave site?" warning.
 */
export function UnsavedChangesPrompt({ when, what = 'changes', leaving }: { when: boolean; what?: string; /** Set to true once saved, so leaving isn't questioned. */ leaving?: RefObject<boolean> }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => when && !leaving?.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!when) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [when]);

  // If the form stops being "dirty" while the question is open, just continue.
  useEffect(() => {
    if (blocker.state === 'blocked' && !when) blocker.proceed();
  }, [blocker, when]);

  const open = blocker.state === 'blocked' && when;
  return (
    <BottomSheet open={open} onClose={() => blocker.reset?.()} label="Discard changes?" ownsBack>
      <div className="install-ask">
        <span className="icon-circle" aria-hidden><PencilLine size={28} /></span>
        <h2>Discard changes?</h2>
        <p className="muted">You haven't saved your {what}. If you leave now, {what === 'changes' ? 'they' : 'it'}'ll be lost.</p>
        <button className="btn danger-solid block" onClick={() => blocker.proceed?.()}>Yes, discard</button>
        <button className="btn secondary block" onClick={() => blocker.reset?.()}>No, keep editing</button>
      </div>
    </BottomSheet>
  );
}
