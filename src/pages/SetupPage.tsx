import { Wrench } from 'lucide-react';
import { missingConfig } from '../lib/config';

/** Shown when the API keys haven't been added yet. */
export function SetupPage() {
  return (
    <main className="center-screen">
      <div className="login">
        <span className="icon-circle" aria-hidden><Wrench size={30} /></span>
        <h1>Almost there!</h1>
        <p>The app is installed, but it's missing these keys:</p>
        <ul className="plain">{missingConfig.map((k) => <li key={k}><code>{k}</code></li>)}</ul>
        <p className="muted small">
          On GitHub: open the repository → <b>Settings</b> → <b>Secrets and variables</b> → <b>Actions</b> → <b>New repository secret</b>,
          add each one, then re-run the deploy under the <b>Actions</b> tab. See the README for step-by-step help.
        </p>
      </div>
    </main>
  );
}
