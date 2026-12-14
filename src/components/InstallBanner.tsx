import { useEffect, useState } from 'react';
import { isIOS } from '../lib/format';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

/** Explains how to add the app to the home screen when it's opened in a normal browser tab. */
export function InstallBanner() {
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('install-dismissed') === '1');
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const fn = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', fn);
    return () => window.removeEventListener('beforeinstallprompt', fn);
  }, []);

  if (dismissed || isStandalone()) return null;
  const close = () => {
    sessionStorage.setItem('install-dismissed', '1');
    setDismissed(true);
  };

  return (
    <div className="install-banner" role="status">
      <span className="install-icon" aria-hidden>📲</span>
      <div className="install-text">
        <strong>Add Food Map to your home screen</strong>
        {isIOS() ? (
          <span>In Safari, tap <b>Share</b> <span aria-hidden>⬆️</span> then <b>Add to Home Screen</b>.</span>
        ) : deferred ? (
          <span>Install it so it opens like a normal app.</span>
        ) : (
          <span>In Chrome, tap <b>⋮</b> then <b>Install app</b> or <b>Add to Home screen</b>.</span>
        )}
      </div>
      {deferred && !isIOS() && (
        <button className="btn small" onClick={() => deferred.prompt().then(close)}>Install</button>
      )}
      <button className="icon-btn small" aria-label="Dismiss" onClick={close}>×</button>
    </div>
  );
}
