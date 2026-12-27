import { useState } from 'react';
import { Btn, Field, Notice, inputCls } from '../components/ui';
import { ApiError, continueAfterRegister, guestLogin, loginAccount, recoverPassword, registerAccount } from '../lib/store';

type Tab = 'login' | 'register' | 'recover';

export default function AuthScreen() {
  const [tab, setTab] = useState<Tab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const invite = new URLSearchParams(window.location.search).get('invite') ?? undefined;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null); setInfo(null);
    try { await fn(); } catch (err) { setError(err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong.'); } finally { setBusy(false); }
  };

  if (recovery) {
    return (
      <div className="flex min-h-full items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-line bg-graphite p-6">
          <p className="font-display text-3xl font-extrabold uppercase tracking-wide">Save your recovery code</p>
          <p className="mt-2 text-sm text-silver">STRIVE does not send password reset emails. This one-time code is the only way to reset your password. Store it safely; it will not be shown again.</p>
          <div className="mt-4 rounded-xl border border-lime/40 bg-lime/10 p-3 text-center font-mono text-lg font-bold tracking-wider text-lime" data-testid="recovery-code">{recovery}</div>
          <p className="mt-3 text-xs text-steel">{tab === 'login' ? 'Your password is changed. Sign in with your new password.' : 'Your account is ready. On the next screen, finish onboarding or tap Skip to use the default profile.'}</p>
          <Btn className="mt-4 w-full" onClick={() => { setRecovery(null); if (tab === 'register') void continueAfterRegister().catch(() => { window.location.reload(); }); }}>I saved my code — continue</Btn>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <img src="/strive-logo.webp" alt="STRIVE" className="mx-auto w-40 rounded-2xl" />
          <p className="mt-3 font-display text-sm font-semibold uppercase tracking-[0.3em] text-steel">No More Excuses.</p>
        </div>
        <div className="rounded-3xl border border-line bg-graphite p-5">
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-carbon p-1">
            {(['login', 'register', 'recover'] as Tab[]).map((t) => (
              <button key={t} onClick={() => { setTab(t); setError(null); setInfo(null); }} aria-pressed={tab === t}
                className={`rounded-lg px-2 py-2 text-xs font-semibold capitalize ${tab === t ? 'bg-lime text-ink' : 'text-silver'}`}>
                {t === 'recover' ? 'Reset' : t}
              </button>
            ))}
          </div>
          {invite && tab === 'register' && <div className="mb-3"><Notice tone="success">You were invited by a Gym Bro. Register to connect automatically.</Notice></div>}
          {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
          {info && <div className="mb-3"><Notice tone="success">{info}</Notice></div>}
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run(async () => {
            if (tab === 'login') await loginAccount(email.trim(), password);
            else if (tab === 'register') {
              const res = await registerAccount({ email: email.trim(), password, name: name.trim(), username: username.trim().toLowerCase(), invite });
              setRecovery(res.recoveryCode);
            } else {
              const res = await recoverPassword(email.trim(), code.trim(), newPassword);
              setInfo('Password changed. Sign in with your new password.');
              setRecovery(res.recoveryCode);
              setTab('login'); setPassword('');
            }
          }); }}>
            {tab === 'register' && (
              <>
                <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} /></Field>
                <Field label="Username" hint="Letters, numbers and underscores. Friends can find you with this."><input className={inputCls} value={username} onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())} autoComplete="username" required minLength={3} maxLength={20} /></Field>
              </>
            )}
            <Field label="Email"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Field>
            {tab !== 'recover' && <Field label="Password" hint="At least 8 characters."><input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={tab === 'login' ? 'current-password' : 'new-password'} required minLength={8} /></Field>}
            {tab === 'recover' && (
              <>
                <Field label="Recovery code"><input className={inputCls} value={code} onChange={(e) => setCode(e.target.value.trim())} required /></Field>
                <Field label="New password"><input className={inputCls} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" required minLength={8} /></Field>
              </>
            )}
            <Btn type="submit" className="w-full" disabled={busy}>{busy ? 'Please wait…' : tab === 'login' ? 'Sign in' : tab === 'register' ? 'Create account' : 'Reset password'}</Btn>
          </form>
          {tab !== 'recover' && (
            <>
              <div className="my-4 flex items-center gap-3 text-[10px] uppercase tracking-widest text-steel"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
              <Btn variant="outline" className="w-full" disabled={busy} onClick={() => void run(async () => { await guestLogin(); })}>Continue as guest</Btn>
              <p className="mt-2 text-center text-[11px] text-steel">Guest accounts stay on this device session. Register to keep your data and connect with friends.</p>
            </>
          )}
        </div>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-steel">Your body weight, photos, medical notes and nutrition stay private by default. STRIVE gives general fitness guidance, not medical advice.</p>
        <p className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-center text-[11px] text-steel">
          <a className="underline hover:text-bone" href="#/welcome">About STRIVE</a>
          <a className="underline hover:text-bone" href="#/privacy">Privacy</a>
          <a className="underline hover:text-bone" href="#/terms">Terms</a>
          <a className="underline hover:text-bone" href="#/support">Support</a>
          <a className="underline hover:text-bone" href="#/download">Download</a>
        </p>
      </div>
    </div>
  );
}
