import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useAppData } from '../hooks/useAppData';
import * as api from '../lib/api';
import { supabase } from '../lib/supabase';

/** First time: start a new shared map, or join your partner's with their code. */
export function OnboardingPage({ initialCode }: { initialCode?: string }) {
  const { switchMap, session } = useAppData();
  const [code, setCode] = useState(initialCode ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<{ id: string }>) => {
    setBusy(true);
    setError(null);
    try {
      const m = await fn();
      location.hash = '#/';
      await switchMap(m.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="center-screen">
      <div className="login">
        <img src="icons/icon-192.png" alt="" className="app-logo" />
        <h1>Welcome!</h1>
        <p className="muted">Signed in as {session?.user.email}</p>

        <div className="card">
          <h2>Join your partner's map</h2>
          <p className="muted small">Ask them for the invite code in their Settings.</p>
          <form className="row gap" onSubmit={(e) => { e.preventDefault(); run(() => api.joinMap(code)); }}>
            <input className="grow code-input small" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="INVITE CODE" aria-label="Invite code" autoCapitalize="characters" />
            <button className="btn" disabled={busy || code.trim().length < 4}>Join</button>
          </form>
        </div>

        <div className="or">or</div>

        <button className="btn block" disabled={busy} onClick={() => run(() => api.createMap('Our Food Map'))}>
          {busy ? 'Creating…' : <><Plus size={18} /> Start a new map</>}
        </button>
        {error && <p className="error">{error}</p>}
        <button className="link-btn" onClick={() => supabase.auth.signOut()}>Log out</button>
      </div>
    </main>
  );
}
