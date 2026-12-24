import { useEffect, useState } from 'react';
import { CircleCheck, EllipsisVertical, Menu, Share, Smartphone, SquarePlus } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { canPromptInstall, isInAppBrowser, isIOSDevice, isStandalone, onInstallChange, promptInstall } from '../lib/install';

const DISMISS_KEY = 'install-prompt-dismissed-at';
const ASK_AGAIN_AFTER_DAYS = 7;

function recentlyDismissed() {
  const t = Number(localStorage.getItem(DISMISS_KEY) || 0);
  return Date.now() - t < ASK_AGAIN_AFTER_DAYS * 86_400_000;
}

/**
 * "Want to add this to your home screen?"
 * - Android/Chrome: one tap opens the real install dialog.
 * - iPhone: Apple doesn't allow websites to do it automatically, so we show the exact taps
 *   step by step.
 * Opens by itself a couple of seconds after the map loads (at most once a week), or when `open` is set.
 */
export function InstallPrompt({ open: forced, onClose }: { open?: boolean; onClose?: () => void }) {
  const [auto, setAuto] = useState(false);
  const [step, setStep] = useState<'ask' | 'ios' | 'android-manual' | 'in-app' | 'done'>('ask');
  const [, rerender] = useState(0);

  useEffect(() => onInstallChange(() => rerender((n) => n + 1)), []);

  useEffect(() => {
    if (forced !== undefined || isStandalone() || recentlyDismissed() || localStorage.getItem('installed')) return;
    const t = window.setTimeout(() => setAuto(true), 2500);
    return () => window.clearTimeout(t);
  }, [forced]);

  const open = forced ?? auto;
  if (isStandalone()) return null;

  const close = (remember = true) => {
    if (remember) localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setAuto(false);
    setStep('ask');
    onClose?.();
  };

  const yes = async () => {
    if (isInAppBrowser()) return setStep('in-app');
    if (canPromptInstall()) {
      const ok = await promptInstall();
      if (ok) setStep('done');
      return;
    }
    setStep(isIOSDevice() ? 'ios' : 'android-manual');
  };

  return (
    <BottomSheet open={open} onClose={() => close()} label="Add to home screen">
        {step === 'ask' && (
          <div className="install-ask">
            <img src="icons/icon-192.png" alt="" className="install-app-icon" />
            <h2>Want to add Food Map to your home screen?</h2>
            <p className="muted">It'll open full screen like a normal app, no App Store needed.</p>
            <button className="btn block" onClick={yes}><Smartphone size={18} /> Yes, add it</button>
            <button className="btn secondary block" onClick={() => close()}>Not now</button>
          </div>
        )}

        {step === 'ios' && (
          <div className="install-steps">
            <h2>Add to Home Screen</h2>
            <p className="muted small">iPhone doesn't let websites add themselves, so it's 3 quick taps:</p>
            <ol className="steps big">
              <li>Tap the <Menu size={17} className="inline-icon" aria-hidden /> button (three lines, next to the address bar), then tap <b>Share</b> <Share size={17} className="inline-icon" aria-hidden />.</li>
              <li>Scroll down and tap <b>Add to Home Screen</b> <SquarePlus size={17} className="inline-icon" aria-hidden /> <span className="muted small">(tap <b>View More</b> if you don't see it)</span>.</li>
              <li>Make sure <b>Open as Web App</b> is on (if shown), then tap <b>Add</b>.</li>
            </ol>
            <p className="muted small">Then open <b>Food Map</b> from your home screen and sign in once there.</p>
            <button className="btn secondary block" onClick={() => close()}>Got it</button>
          </div>
        )}

        {step === 'android-manual' && (
          <div className="install-steps">
            <h2>Add to Home screen</h2>
            <ol className="steps big">
              <li>Tap the browser menu <EllipsisVertical size={17} className="inline-icon" aria-hidden /> (top right).</li>
              <li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li>
              <li>Tap <b>Install</b> / <b>Add</b>.</li>
            </ol>
            <button className="btn secondary block" onClick={() => close()}>Got it</button>
          </div>
        )}

        {step === 'in-app' && (
          <div className="install-steps">
            <h2>Open in {isIOSDevice() ? 'Safari' : 'Chrome'} first</h2>
            <p>This link opened inside another app's browser, which can't add to your home screen.</p>
            <ol className="steps big">
              <li>Tap the menu button in this screen's corner (<b>☰</b>, <b>•••</b> or <b>⋮</b>).</li>
              <li>Choose <b>Open in {isIOSDevice() ? 'Safari' : 'Chrome'}</b> (or "Open in browser").</li>
              <li>Then tap <b>Add to home screen</b> in Settings.</li>
            </ol>
            <button className="btn secondary block" onClick={() => close()}>Got it</button>
          </div>
        )}

        {step === 'done' && (
          <div className="install-ask">
            <span className="icon-circle" aria-hidden><CircleCheck size={30} /></span>
            <h2>Added!</h2>
            <p className="muted">Open <b>Food Map</b> from your home screen.</p>
            <button className="btn block" onClick={() => close(false)}>OK</button>
          </div>
        )}
    </BottomSheet>
  );
}
