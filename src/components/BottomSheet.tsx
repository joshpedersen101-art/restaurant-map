import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackCloses } from '../hooks/useBackCloses';

/**
 * Simple slide-up sheet. Close it with ✕, Back, a swipe down or a tap outside.
 * Set `ownsBack` when the screen already handles Back for this sheet itself.
 */
export function BottomSheet({ open, onClose, children, label, ownsBack = false }: { open: boolean; onClose: () => void; children: ReactNode; label: string; ownsBack?: boolean }) {
  useBackCloses(open, onClose, !ownsBack);
  const sheet = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Move the keyboard / screen reader into the sheet, and back to where it was when it closes.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const el = sheet.current;
    if (el && !el.contains(before)) el.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      if (!now || now === document.body || el?.contains(now)) before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // Tab goes around inside the sheet instead of reaching the screen behind it.
  const keepTabInside = (e: React.KeyboardEvent) => {
    const el = sheet.current;
    if (e.key !== 'Tab' || !el || !el.contains(e.target as Node)) return;
    const stops = [...el.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not([hidden]):not(:disabled), select, textarea, [tabindex="0"]')];
    if (!stops.length) return;
    const first = stops[0], last = stops[stops.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === el)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!open) return null;
  // Rendered at the top of the page so it sits above the tab bar.
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={sheet}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={keepTabInside}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          // Don't drag the sheet when you're sliding a rating.
          const onSlider = (e.target as HTMLElement).closest?.('input[type="range"]');
          startY.current = onSlider ? null : e.touches[0].clientY;
        }}
        onTouchMove={(e) => {
          if (startY.current == null || !sheet.current) return;
          const dy = e.touches[0].clientY - startY.current;
          if (dy > 0 && sheet.current.scrollTop <= 0) sheet.current.style.transform = `translateY(${dy}px)`;
        }}
        onTouchEnd={(e) => {
          if (startY.current == null || !sheet.current) return;
          const dy = e.changedTouches[0].clientY - startY.current;
          sheet.current.style.transform = '';
          startY.current = null;
          if (dy > 90 && sheet.current.scrollTop <= 0) onClose();
        }}
      >
        <div className="sheet-top">
          <div className="sheet-handle" aria-hidden />
          <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
