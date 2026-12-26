import { useState, type FormEvent } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Field, Notice, PageHeader, SectionTitle, Stat, inputCls } from '../components/ui';
import { ApiError, redeemPromo, refreshBootstrap, requestCheckout, restoreSubscription, toast, useApp } from '../lib/store';

const FREE = [
  'Personalised workout plan and planner',
  'Offline workout logging with sync',
  'Exercise library (149 exercises) and Fitness Academy',
  '3D male and female anatomy model',
  'Basic weekly heatmap and progress hub',
  'Strength, body weight, measurements and basic recovery score',
  'Gym Bro friends and consistency challenges',
  'Safety guidance and coach tips',
];
const PRO = [
  'Advanced muscle intelligence (balance, frequency, symmetry checks)',
  'Full heatmap modes: weekly, monthly, frequency, volume, neglected, strength, recovery',
  'Adaptive coach plan changes (move days, replace exercises, change sets or reps)',
  'Detailed strength analytics: progression tables, plateau detection, record timelines',
  'Budget meal planner with monthly cost and shortfall analysis',
  'Detailed recovery trends and history',
  'Private progress photos and advanced reports',
  'Custom challenge types, dates and targets',
];

export default function SubscriptionScreen({ go }: { go: Go }) {
  const s = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [promo, setPromo] = useState('');
  const ent = s.entitlement;
  const pro = ent.plan === 'pro' && ent.active !== false;
  const mode = ent.mode ?? (pro ? 'open' : 'freemium');
  const price = s.pricing;

  const checkout = async (plan: 'monthly' | 'yearly') => {
    setBusy(plan); setMsg(null);
    try {
      const res = await requestCheckout(plan);
      const anyRes = res as unknown as { url?: string; checkout?: { url?: string } };
      const url = anyRes.url ?? anyRes.checkout?.url;
      if (url) { window.location.href = url; return; }
      setMsg('The server did not return a payment link. No charge was made.');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'no_payment_needed') {
        setMsg('All STRIVE Pro features are free during launch. No purchase is needed and no payment was taken.');
        await refreshBootstrap().catch(() => undefined);
      } else if (err instanceof ApiError && (err.code === 'payment_unavailable' || err.status === 503)) {
        setMsg('Payments are not active yet. No payment provider is connected, so no charge was made and no subscription was created. Your Pro access is not changed. When payments are connected, this button opens the secure checkout page and Pro activates only after the provider confirms payment.');
      } else {
        setMsg(err instanceof Error ? err.message : 'Could not start checkout. No charge was made.');
      }
    } finally { setBusy(null); }
  };

  const restore = async () => {
    setBusy('restore'); setMsg(null);
    try {
      const res = await restoreSubscription();
      setMsg(res.note);
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Could not check your plan.'); }
    finally { setBusy(null); }
  };

  const applyPromo = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('promo'); setMsg(null);
    try {
      await redeemPromo(promo.trim());
      setPromo('');
      toast('Promo applied. STRIVE Pro is active on your account.');
      setMsg('Promo applied. Your Pro access was verified on the server.');
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Could not apply this code.'); }
    finally { setBusy(null); }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="STRIVE Pro" sub="Extra tools for people who want deeper analysis. Core training, safety guidance and your data stay free." />
      <div className="grid gap-2 sm:grid-cols-3">
        <Stat label="Your plan" value={pro ? 'STRIVE Pro' : 'Free'} sub={ent.source === 'open_access' ? 'Open Access — free during launch' : ent.source === 'testing_simulation' ? 'Testing simulation' : ent.source ? `Source: ${ent.source}` : 'No payment on file'} tone={pro ? 'good' : undefined} />
        <Stat label="Monthly" value={`₹${price.monthlyInr}`} sub={`Per month${price.currency !== 'INR' ? ` (${price.currency})` : ''}`} />
        <Stat label="Yearly" value={`₹${price.yearlyInr}`} sub={price.monthlyInr > 0 ? `About ₹${Math.round(price.yearlyInr / 12)} per month` : 'Per year'} />
      </div>

      {mode === 'open' && (
        <Notice tone="success">
          <strong>Open Access launch:</strong> every Free and STRIVE Pro feature is free for everyone right now. There are no ads, no payment details and no trial expiry date. Nothing will charge you later without notice.
        </Notice>
      )}
      {mode === 'testing' && (
        <Notice tone="warn">
          <strong>Testing mode:</strong> normal accounts keep free launch access. The owner can simulate a Free or Pro login from the Owner Admin dashboard to verify restrictions. {ent.simulated ? `This login is simulating a ${pro ? 'Pro' : 'Free'} account.` : 'This login is not simulating a restriction.'}
        </Notice>
      )}
      {mode === 'freemium' && price.note && <Notice tone="info">{price.note}</Notice>}
      {s.access?.announcement && <Notice tone="info">{s.access.announcement}</Notice>}
      {price.trialDays && mode === 'freemium' ? <p className="text-[11px] text-steel">Free trial: {price.trialDays} days. Trials are configured by the owner and only apply once a payment provider is connected.</p> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle action={<Badge>Free</Badge>}>Free forever</SectionTitle>
          <ul className="space-y-1.5 text-xs text-silver">{FREE.map((f) => <li key={f} className="flex gap-2"><span className="text-lime">✓</span><span>{f}</span></li>)}</ul>
        </Card>
        <Card className="border-lime/50">
          <SectionTitle action={<Badge tone="pro">Pro</Badge>}>STRIVE Pro</SectionTitle>
          <ul className="space-y-1.5 text-xs text-silver">{PRO.map((f) => <li key={f} className="flex gap-2"><span className="text-lime">✓</span><span>{f}</span></li>)}</ul>
          <div className="mt-4 space-y-2">
            {mode === 'freemium' ? (
              <>
                <Btn className="w-full" disabled={busy !== null || pro} onClick={() => void checkout('monthly')}>{busy === 'monthly' ? 'Checking…' : pro ? 'Pro is active' : `Get Pro — ₹${price.monthlyInr}/month`}</Btn>
                <Btn variant="outline" className="w-full" disabled={busy !== null || pro} onClick={() => void checkout('yearly')}>{busy === 'yearly' ? 'Checking…' : pro ? 'Pro is active' : `Get Pro — ₹${price.yearlyInr}/year`}</Btn>
              </>
            ) : (
              <Notice tone="success">{pro ? 'STRIVE Pro is unlocked on this account. No purchase is needed.' : 'Pro features are not locked in this mode.'}</Notice>
            )}
            <Btn variant="ghost" className="w-full text-xs" disabled={busy !== null} onClick={() => void restore()}>{busy === 'restore' ? 'Checking…' : 'Restore purchase / refresh plan status'}</Btn>
          </div>
        </Card>
      </div>

      {msg && <Notice tone="warn">{msg}</Notice>}

      <Card>
        <SectionTitle>Have a promo code?</SectionTitle>
        <p className="text-xs text-silver">Promotional codes are created by the STRIVE owner and give time-limited Pro access on the server.</p>
        <form className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(e) => void applyPromo(e)}>
          <div className="flex-1"><Field label="Promo code"><input className={inputCls} value={promo} onChange={(e) => setPromo(e.target.value.toUpperCase())} placeholder="For example STRIVE30" required maxLength={20} /></Field></div>
          <Btn type="submit" variant="outline" disabled={busy !== null || !promo.trim()}>{busy === 'promo' ? 'Applying…' : 'Apply code'}</Btn>
        </form>
      </Card>

      <Notice tone="info">
        <strong>Honest billing:</strong> STRIVE shows Pro features as locked only in Freemium mode, and only a verified payment or a server-side grant can activate Pro. There is no fake activation and no card form here. Paid plans are not active during launch.
      </Notice>
      {mode === 'freemium' && (
        <Card>
          <SectionTitle>Cancel or change your subscription</SectionTitle>
          <p className="text-xs leading-relaxed text-silver">Paid subscriptions will be billed by the store or payment provider shown on your receipt (Google Play, Apple App Store or the connected payment provider). Cancel or change the plan in that provider's subscription settings. Cancelling stops future charges; Pro benefits stay active until the server-verified period end shown on your account. STRIVE cannot cancel a store subscription for you and never asks for card details inside the app.</p>
        </Card>
      )}
      <Card>
        <SectionTitle>What stays free</SectionTitle>
        <p className="text-xs leading-relaxed text-silver">Safety guidance is never behind Pro: exercise warnings for reported limitations, pain and soreness advice, and the general safety notes in the Academy and every workout screen. Your ability to export or delete your data is always free.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="outline" onClick={() => go('profile')}>Manage account</Btn>
          <Btn variant="subtle" onClick={() => go('home')}>Back to dashboard</Btn>
          {s.user?.isOwner && <Btn variant="ghost" onClick={() => go('admin')}>Open Owner Admin</Btn>}
        </div>
      </Card>
    </div>
  );
}
