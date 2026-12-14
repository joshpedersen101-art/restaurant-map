import { useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * Sign in with a 6-digit code sent by email.
 * (A code works better than a magic link on iPhone: links open in Safari,
 * but a home-screen app keeps its own separate login.)
 */
export function LoginPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError(error.message.includes('expired') || error.message.includes('invalid') ? 'That code is wrong or expired. Try again or send a new one.' : error.message);
  };

  return (
    <div className="center-screen">
      <div className="login">
        <div className="logo" aria-hidden>🍽️</div>
        <h1>Our Food Map</h1>
        <p className="muted">Every restaurant we've eaten at, on one shared map.</p>
        {!sent ? (
          <form onSubmit={send} className="form">
            <label className="field">
              <span>Your email</span>
              <input type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </label>
            <button className="btn block" disabled={busy}>{busy ? 'Sending…' : 'Send me a sign-in code'}</button>
          </form>
        ) : (
          <form onSubmit={verify} className="form">
            <p>We emailed a code to <b>{email}</b>. Type it here:</p>
            <input className="code-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={8} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" aria-label="Sign-in code" />
            <button className="btn block" disabled={busy || code.length < 6}>{busy ? 'Checking…' : 'Sign in'}</button>
            <button type="button" className="link-btn" onClick={() => { setSent(false); setCode(''); }}>Use a different email / resend</button>
            <p className="muted small">No email? Check spam. Codes can take a minute.</p>
          </form>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
