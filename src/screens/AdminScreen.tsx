import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Field, Notice, PageHeader, SectionTitle, Stat, inputCls } from '../components/ui';
import {
  adminCreatePromo, adminGrantPromo, adminOverview, adminSetFeedback, adminSimulate, adminUpdateConfig, adminUpdatePromo,
  refreshBootstrap, toast, useApp,
} from '../lib/store';
import type { AccessMode, AdminOverview } from '../types';

const errText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

export default function AdminScreen({ go }: { go: Go }) {
  const s = useApp();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    accessMode: 'open' as AccessMode, monetizationEnabled: false, adsEnabled: false, trialDays: 0,
    priceMonthlyInr: 149, priceYearlyInr: 999, announcement: '',
  });
  const [promoCode, setPromoCode] = useState('');
  const [promoDays, setPromoDays] = useState('30');
  const [promoMax, setPromoMax] = useState('100');
  const [grantId, setGrantId] = useState('');
  const [grantDays, setGrantDays] = useState('30');

  const load = useCallback(async () => {
    try {
      const res = await adminOverview();
      setData(res);
      setForm({
        accessMode: res.config.accessMode, monetizationEnabled: res.config.monetizationEnabled, adsEnabled: res.config.adsEnabled,
        trialDays: res.config.trialDays, priceMonthlyInr: res.config.pricing.monthlyInr, priceYearlyInr: res.config.pricing.yearlyInr,
        announcement: res.config.announcement,
      });
      setError(null);
    } catch (err) { setError(errText(err)); }
  }, []);

  useEffect(() => { if (s.user?.isOwner) void load(); }, [s.user?.isOwner, load]);

  if (!s.user?.isOwner) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title="Owner Admin" sub="This area is for the STRIVE owner only." />
        <Card>
          <p className="font-display text-xl font-bold uppercase tracking-wide text-bone">Owner access only</p>
          <p className="mt-2 text-sm text-silver">Your account is not the owner account. Owner access is granted by the server setting <code>OWNER_EMAILS</code>. Ask the project owner to add your account email.</p>
          <Btn className="mt-3" variant="outline" onClick={() => go('home')}>Back to dashboard</Btn>
        </Card>
      </div>
    );
  }

  const run = async (fn: () => Promise<void>, okMessage?: string) => {
    setBusy(true); setError(null); setNotice(null);
    try { await fn(); if (okMessage) { setNotice(okMessage); toast(okMessage); } }
    catch (err) { setError(errText(err)); }
    finally { setBusy(false); }
  };

  const saveConfig = (patch?: Record<string, unknown>) => run(async () => {
    await adminUpdateConfig(patch ?? {
      accessMode: form.accessMode, monetizationEnabled: form.monetizationEnabled, adsEnabled: form.adsEnabled,
      trialDays: Number(form.trialDays), priceMonthlyInr: Number(form.priceMonthlyInr), priceYearlyInr: Number(form.priceYearlyInr),
      announcement: form.announcement,
    });
    await refreshBootstrap().catch(() => undefined);
    await load();
  }, 'Configuration saved. Changes apply immediately.');

  const changeFeature = (key: string, tier: 'free' | 'pro') => run(async () => {
    await adminUpdateConfig({ featureTiers: { [key]: tier } });
    await refreshBootstrap().catch(() => undefined);
    await load();
  }, 'Feature allocation updated.');

  const simulate = (plan: 'free' | 'pro' | 'off') => run(async () => {
    await adminSimulate(plan);
    await refreshBootstrap().catch(() => undefined);
    await load();
  }, plan === 'off' ? 'Simulation stopped.' : `Simulating a ${plan === 'pro' ? 'Pro' : 'Free'} account on your login.`);

  const createPromo = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await adminCreatePromo({ code: promoCode.trim() || undefined, days: Number(promoDays), maxUses: Number(promoMax) });
      setPromoCode('');
      await load();
    }, 'Promo code created.');
  };

  const togglePromo = (id: string, active: boolean) => run(async () => {
    await adminUpdatePromo(id, !active);
    await load();
  });

  const grantPromo = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const res = await adminGrantPromo(grantId.trim(), Number(grantDays));
      setGrantId('');
      await load();
      setNotice(`Promotional Pro access granted to @${res.username} until ${res.until.slice(0, 10)}.`);
    });
  };

  const setFeedbackStatus = (id: string, status: 'new' | 'reviewed' | 'closed') => run(async () => {
    await adminSetFeedback(id, status);
    await load();
  });

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title="Owner Admin" sub="Loading the owner dashboard…" />
        {error ? <Notice tone="error">{error}</Notice> : <Card><p className="text-xs text-steel">Loading…</p></Card>}
      </div>
    );
  }

  const stats = data.stats;
  const ownSim = data.config.simulation[s.user.id];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title="Owner Admin" sub="Control access mode, feature allocation, pricing, promotional access, feedback and product usage without rebuilding the app." />

      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}

      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <Stat label="Access mode" value={stats.mode === 'open' ? 'Open Access' : stats.mode === 'freemium' ? 'Freemium' : 'Testing'} sub={`Configured: ${data.config.accessMode}`} tone={stats.mode === 'open' ? 'good' : undefined} />
        <Stat label="Accounts" value={String(stats.usersTotal)} sub={`${stats.registered} registered · ${stats.guests} guests`} />
        <Stat label="New users (30d)" value={String(stats.newUsers30d)} sub="Accounts created in the last 30 days" />
        <Stat label="Active users (7d)" value={String(stats.activeUsers7d)} sub={`${stats.activeUsers30d} in the last 30 days`} />
        <Stat label="Workouts (total)" value={String(stats.workoutsTotal)} sub={`${stats.workouts7d} in the last 7 days`} />
        <Stat label="Engagement" value={`${stats.workoutsPerActiveUser7d}`} sub="Workouts per active user (7d)" />
        <Stat label="Returning users" value={stats.returningPct === null ? '—' : `${stats.returningPct}%`} sub="Older accounts active in the last 30 days" />
        <Stat label="Verified Pro records" value={String(stats.proSubscribers)} sub="Paid, promo or simulated rows in the database" />
      </div>

      <Card>
        <SectionTitle action={<Badge tone={data.config.accessMode === 'open' ? 'good' : data.config.accessMode === 'testing' ? 'warn' : 'pro'}>{data.config.accessMode}</Badge>}>Access mode and monetization</SectionTitle>
        <p className="text-xs leading-relaxed text-silver">Open Access Mode makes every Pro feature free for all users and is the default. Freemium mode needs monetization to be on. Testing mode lets you simulate a Free or Pro login. Paid restrictions are never active until you switch modes here.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Operating mode">
            <select className={inputCls} value={form.accessMode} onChange={(e) => setForm({ ...form, accessMode: e.target.value as AccessMode })}>
              <option value="open">Open Access — all features free for everyone</option>
              <option value="freemium">Freemium — Free plan plus Pro plan</option>
              <option value="testing">Testing — simulate Free or Pro account</option>
            </select>
          </Field>
          <Field label="Announcement shown to users" hint="Also sent as a notification when paid restrictions start or stop.">
            <input className={inputCls} value={form.announcement} onChange={(e) => setForm({ ...form, announcement: e.target.value })} maxLength={500} placeholder="For example: STRIVE Pro arrives next month." />
          </Field>
          <Field label="Monthly price (INR)"><input className={inputCls} type="number" min={1} max={100000} value={form.priceMonthlyInr} onChange={(e) => setForm({ ...form, priceMonthlyInr: Number(e.target.value) })} /></Field>
          <Field label="Yearly price (INR)"><input className={inputCls} type="number" min={1} max={1000000} value={form.priceYearlyInr} onChange={(e) => setForm({ ...form, priceYearlyInr: Number(e.target.value) })} /></Field>
          <Field label="Free trial days"><input className={inputCls} type="number" min={0} max={365} value={form.trialDays} onChange={(e) => setForm({ ...form, trialDays: Number(e.target.value) })} /></Field>
          <div className="flex flex-col justify-center gap-2 rounded-xl border border-line bg-carbon px-3 py-2">
            <label className="flex items-center gap-2 text-xs text-silver"><input type="checkbox" checked={form.monetizationEnabled} onChange={(e) => setForm({ ...form, monetizationEnabled: e.target.checked })} /> Monetization enabled (owner approval for paid plans)</label>
            <label className="flex items-center gap-2 text-xs text-silver"><input type="checkbox" checked={form.adsEnabled} onChange={(e) => setForm({ ...form, adsEnabled: e.target.checked })} /> Ads enabled in Freemium mode (never during workouts; no ad network connected yet)</label>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Btn disabled={busy} onClick={() => void saveConfig()}>{busy ? 'Saving…' : 'Save configuration'}</Btn>
          <span className="text-[11px] text-steel">Effective mode: {data.config.effectiveMode}. Payment provider: not connected.</span>
        </div>
      </Card>

      {data.config.accessMode === 'testing' && (
        <Card className="border-warn/40">
          <SectionTitle action={<Badge tone="warn">Testing mode</Badge>}>Simulate Free or Pro account</SectionTitle>
          <p className="text-xs text-silver">Simulation changes what your own login can use so you can verify Free and Pro restrictions. Current simulation: <strong>{ownSim ?? 'none (all features free)'}</strong>.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn variant={ownSim === 'free' ? 'primary' : 'outline'} disabled={busy} onClick={() => void simulate('free')}>Simulate Free</Btn>
            <Btn variant={ownSim === 'pro' ? 'primary' : 'outline'} disabled={busy} onClick={() => void simulate('pro')}>Simulate Pro</Btn>
            <Btn variant="ghost" disabled={busy} onClick={() => void simulate('off')}>Stop simulation</Btn>
          </div>
        </Card>
      )}

      <Card>
        <SectionTitle>Feature allocation</SectionTitle>
        <p className="text-xs text-silver">Choose which features stay free and which need STRIVE Pro in Freemium mode. In Open Access or Testing mode, every feature is free for normal users.</p>
        <div className="mt-3 divide-y divide-line/60">
          {data.config.features.map((f) => {
            const tier = data.config.featureTiers[f.key] ?? 'pro';
            return (
              <div key={f.key} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="text-xs font-semibold text-bone">{f.label}<span className="ml-2 text-[10px] font-normal text-steel">{f.key}</span></span>
                <div className="flex gap-1" role="group" aria-label={`${f.label} tier`}>
                  <button disabled={busy} onClick={() => void changeFeature(f.key, 'free')} className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${tier === 'free' ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>Free</button>
                  <button disabled={busy} onClick={() => void changeFeature(f.key, 'pro')} className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${tier === 'pro' ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>Pro</button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle>Feature usage (30 days)</SectionTitle>
          {data.usage.length === 0 ? <p className="text-xs text-steel">No feature use recorded yet. Server-side Pro features and tracked client actions appear here.</p> : (
            <table className="mt-2 w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-widest text-steel"><tr><th className="py-1">Feature</th><th className="py-1">Uses</th><th className="py-1">Users</th></tr></thead>
              <tbody>{data.usage.map((u) => <tr key={u.feature} className="border-t border-line/50"><td className="py-1.5 text-silver">{u.feature}</td><td className="py-1.5">{u.uses}</td><td className="py-1.5">{u.users}</td></tr>)}</tbody>
            </table>
          )}
        </Card>
        <Card>
          <SectionTitle>AI operating cost (30 days)</SectionTitle>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Stat label="Assistant requests" value={String(data.ai.requests)} />
            <Stat label="Estimated cost" value={`₹${data.ai.costInr}`} sub="From recorded per-request costs" />
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-steel">{data.ai.note}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-steel">The adaptive coach runs deterministic rules on the server data, so it has no external model bill. When a paid AI provider is connected, each request must post its measured cost to <code>/api/usage</code> with feature <code>ai_assistant</code>.</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle action={<Badge>{data.promos.length}</Badge>}>Promotional access codes</SectionTitle>
          <form className="mt-2 grid gap-2 sm:grid-cols-3" onSubmit={createPromo}>
            <Field label="Code (optional)"><input className={inputCls} value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} placeholder="Auto" maxLength={20} /></Field>
            <Field label="Days"><input className={inputCls} type="number" min={1} max={3650} value={promoDays} onChange={(e) => setPromoDays(e.target.value)} /></Field>
            <Field label="Max uses"><input className={inputCls} type="number" min={1} max={100000} value={promoMax} onChange={(e) => setPromoMax(e.target.value)} /></Field>
            <Btn type="submit" className="sm:col-span-3" disabled={busy}>Create promo code</Btn>
          </form>
          {data.promos.length > 0 && (
            <div className="mt-3 divide-y divide-line/60">
              {data.promos.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div><p className="font-mono text-xs font-bold text-bone">{p.code}</p><p className="text-[10px] text-steel">{p.days} days · {p.uses}/{p.maxUses} used</p></div>
                  <button disabled={busy} onClick={() => void togglePromo(p.id, p.active)} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${p.active ? 'bg-lime/15 text-lime' : 'bg-carbon text-steel'}`}>{p.active ? 'Active — disable' : 'Disabled — enable'}</button>
                </div>
              ))}
            </div>
          )}
          <form className="mt-4 grid gap-2 border-t border-line/60 pt-3 sm:grid-cols-3" onSubmit={grantPromo}>
            <div className="sm:col-span-2"><Field label="Grant Pro directly" hint="Email or STRIVE username"><input className={inputCls} value={grantId} onChange={(e) => setGrantId(e.target.value)} required placeholder="username or email" /></Field></div>
            <Field label="Days"><input className={inputCls} type="number" min={1} max={3650} value={grantDays} onChange={(e) => setGrantDays(e.target.value)} /></Field>
            <Btn type="submit" variant="outline" className="sm:col-span-3" disabled={busy || !grantId.trim()}>Grant promotional access</Btn>
          </form>
        </Card>
        <Card>
          <SectionTitle action={<Badge tone={data.feedback.open > 0 ? 'warn' : 'neutral'}>{data.feedback.open} new</Badge>}>User feedback and messages</SectionTitle>
          {data.feedback.recent.length === 0 ? <p className="text-xs text-steel">No feedback yet. In-app feedback and public support messages appear here.</p> : (
            <div className="mt-2 max-h-96 space-y-2 overflow-y-auto pr-1">
              {data.feedback.recent.map((f) => (
                <div key={f.id} className="rounded-xl border border-line/70 bg-carbon p-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-steel">
                    <Badge tone={f.status === 'new' ? 'warn' : f.status === 'reviewed' ? 'good' : 'neutral'}>{f.status}</Badge>
                    <span className="uppercase tracking-wide">{f.category}</span>
                    <span>{f.username ? `@${f.username}` : f.name ?? 'Visitor'}</span>
                    {f.contact && <span>· {f.contact}</span>}
                    <span className="ml-auto">{f.created_at.slice(0, 10)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-silver">{f.message}</p>
                  <div className="mt-1.5 flex gap-1.5">
                    {(['new', 'reviewed', 'closed'] as const).filter((st) => st !== f.status).map((st) => (
                      <button key={st} disabled={busy} onClick={() => void setFeedbackStatus(f.id, st)} className="rounded-lg border border-line px-2 py-1 text-[10px] font-semibold text-silver hover:text-bone">Mark {st}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <SectionTitle>Recent accounts</SectionTitle>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead className="text-[10px] uppercase tracking-widest text-steel"><tr><th className="py-1">Username</th><th className="py-1">Name</th><th className="py-1">Email</th><th className="py-1">Role</th><th className="py-1">Joined</th></tr></thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} className="border-t border-line/50">
                  <td className="py-1.5 text-silver">@{u.username}{u.isGuest ? ' (guest)' : ''}</td><td className="py-1.5">{u.name}</td><td className="py-1.5 text-steel">{u.email ?? '—'}</td><td className="py-1.5">{u.role}</td><td className="py-1.5 text-steel">{u.createdAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <SectionTitle>How the launch mode works</SectionTitle>
        <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-silver">
          <li><strong className="text-bone">Open Access (default):</strong> every feature is free, no ads, no upgrade screens and no payment details.</li>
          <li><strong className="text-bone">Freemium:</strong> only after you enable monetization. Free features stay free; Pro features use the allocation above. Users get a notification before the switch.</li>
          <li><strong className="text-bone">Testing:</strong> normal users keep free launch access; you can simulate a Free account on your own login to check gated screens.</li>
          <li>Accounts, workout history, routines, progress and Gym Buddy connections stay intact when you change mode.</li>
        </ul>
      </Card>
    </div>
  );
}
