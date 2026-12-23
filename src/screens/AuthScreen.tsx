import { useState } from 'react';
import { Btn, Field, inputCls, Notice } from '../components/ui';
import { generateProgram } from '../lib/fitness';
import { guestProfile, loginAccount, registerAccount, setState } from '../lib/store';

export default function AuthScreen() {
  const [mode, setMode] = useState<'welcome' | 'login' | 'register'>('welcome');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true); setError(null);
    const res = mode === 'login' ? await loginAccount(email, password) : await registerAccount(email, password, name);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? 'Something went wrong.'); return; }
    setState({ onboardStep: 0 });
  };

  const guest = () => {
    const p = guestProfile('Guest');
    setState({ user: { name: 'Guest', kind: 'guest' }, profile: p, onboardDone: true, onboardStep: 0, program: generateProgram(p) });
  };

  return (
    <div className="safe-top mx-auto flex min-h-full w-full max-w-md flex-col items-center justify-center px-5 py-10">
      <img src="/strive-logo.webp" alt="STRIVE — No More Excuses." className="mb-4 w-64 max-w-full rounded-xl" />
      <p className="font-display text-sm font-semibold uppercase tracking-[0.3em] text-steel">No More Excuses.</p>

      {mode === 'welcome' && (
        <div className="mt-8 w-full space-y-3">
          <p className="text-center text-sm leading-relaxed text-silver">
            Learn your muscles. See how exercises move your body. Train with a plan and track your progress.
          </p>
          <Btn className="w-full" onClick={() => { setMode('register'); setError(null); }}>Create account</Btn>
          <Btn variant="outline" className="w-full" onClick={() => { setMode('login'); setError(null); }}>Sign in</Btn>
          <Btn variant="ghost" className="w-full" onClick={guest}>Continue as Guest / Skip for Now</Btn>
          <p className="pt-2 text-center text-[11px] leading-relaxed text-steel">
            Guest mode starts with default preferences: muscle gain, 6 days a week, beginner, no reported injuries, full gym equipment. You can change everything later.
          </p>
        </div>
      )}

      {(mode === 'login' || mode === 'register') && (
        <form className="mt-8 w-full space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {mode === 'register' && (
            <Field label="Name">
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Your name" />
            </Field>
          )}
          <Field label="Email">
            <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
          </Field>
          <Field label="Password" hint={mode === 'register' ? 'At least 8 characters.' : undefined}>
            <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="••••••••" />
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <Btn type="submit" className="w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</Btn>
          <Btn variant="ghost" className="w-full" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
            {mode === 'login' ? 'Need an account? Create one' : 'Already have an account? Sign in'}
          </Btn>
          <Btn variant="ghost" className="w-full" onClick={guest}>Continue as Guest / Skip for Now</Btn>
          <Notice>
            Accounts on this build are stored only in this browser. STRIVE does not yet have a cloud server, so your data does not sync across devices. Passwords are hashed and are never stored as plain text. Password recovery is not available without a cloud server.
          </Notice>
        </form>
      )}

      {mode !== 'welcome' && (
        <button className="mt-4 text-xs text-steel underline" onClick={() => { setMode('welcome'); setError(null); }}>Back</button>
      )}
    </div>
  );
}
