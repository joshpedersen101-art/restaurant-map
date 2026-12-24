import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { friendlyMessage } from '../lib/errors';
import { supabase } from '../lib/supabase';
import { ThemeToggle } from '../components/ThemeToggle';

type Mode = 'signin' | 'signup' | 'forgot';

/** Supabase's sign-in messages are already readable; only connection problems need rewording. */
const readable = (e: Error) => (!navigator.onLine || /fetch|load failed|network/i.test(e.message) ? friendlyMessage(e) : e.message);

const appUrl = () => location.origin + location.pathname;

/**
 * Email + password sign-in. (Passwords work better than magic links on iPhone:
 * links open in Safari, but a home-screen app keeps its own separate login.)
 */
export function LoginPage() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchTo = (m: Mode) => {
    setMode(m);
    setError(null);
    setInfo(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const addr = email.trim();
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: addr, password });
        if (error) {
          if (/confirm/i.test(error.message)) throw new Error('Please confirm your email first. Check your inbox (and spam) for the link from Supabase.');
          if (/invalid/i.test(error.message)) throw new Error('Wrong email or password.');
          throw error;
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: addr, password, options: { emailRedirectTo: appUrl() } });
        if (error) throw error;
        if (!data.session) {
          setInfo('Almost done! We sent a confirmation link to your email. Tap it once, then come back here and sign in.');
          setMode('signin');
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(addr, { redirectTo: appUrl() });
        if (error) throw error;
        setInfo('Check your email for a link to choose a new password.');
      }
    } catch (err) {
      setError(readable(err as Error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="center-screen">
      <ThemeToggle className="corner" />
      <div className="login">
        <img src="icons/icon-192.png" alt="" className="app-logo" />
        <h1>Our Food Map</h1>
        <p className="muted">Every restaurant we've eaten at, on one shared map.</p>

        {mode !== 'forgot' && (
          <div className="segmented" role="tablist">
            <button role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'on' : ''} onClick={() => switchTo('signin')}>Sign in</button>
            <button role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => switchTo('signup')}>Create account</button>
          </div>
        )}

        <form onSubmit={submit} className="form">
          {mode === 'forgot' && <p>Enter your email and we'll send you a link to set a new password.</p>}
          <label className="field">
            <span>Email</span>
            <input type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </label>
          {mode !== 'forgot' && (
            <label className="field">
              <span>Password {mode === 'signup' && <span className="muted small">(at least 8 characters)</span>}</span>
              <input
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                minLength={mode === 'signup' ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          <button className="btn block" disabled={busy}>
            {busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
          </button>
          {mode === 'signin' && <button type="button" className="link-btn" onClick={() => switchTo('forgot')}>Forgot password?</button>}
          {mode === 'forgot' && <button type="button" className="link-btn" onClick={() => switchTo('signin')}>Back to sign in</button>}
        </form>
        {info && <p className="toast">{info}</p>}
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  );
}

/** Shown after tapping a "reset password" email link. */
export function NewPasswordPage({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(readable(error));
    else setDone(true);
  };

  return (
    <main className="center-screen">
      <ThemeToggle className="corner" />
      <div className="login">
        <span className="icon-circle" aria-hidden><KeyRound size={30} /></span>
        <h1>Choose a new password</h1>
        {done ? (
          <>
            <p>Password updated! If you use the home-screen app, open it and sign in with your new password.</p>
            <button className="btn block" onClick={onDone}>Continue</button>
          </>
        ) : (
          <form className="form" onSubmit={save}>
            <label className="field">
              <span>New password <span className="muted small">(at least 8 characters)</span></span>
              <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button className="btn block" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
            {error && <p className="error">{error}</p>}
          </form>
        )}
      </div>
    </main>
  );
}
