import { useState } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Notice, PageHeader, SectionTitle, Stat } from '../components/ui';
import { ApiError, refreshBootstrap, requestCheckout, toast, useApp } from '../lib/store';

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
  'Advanced muscle intelligence (balance, frequency, symmetry, symmetry checks)',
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
  const ent = s.entitlement;
  const pro = ent.plan === 'pro' && ent.active !== false;
  const price = s.pricing;

  const checkout = async (plan: 'monthly' | 'yearly') => {
    setBusy(plan); setMsg(null);
    try {
      const res = await requestCheckout(plan);
      // The API only returns a checkout session when a real payment provider is configured.
      const anyRes = res as unknown as { url?: string; checkout?: { url?: string } };
      const url = anyRes.url ?? anyRes.checkout?.url;
      if (url) { window.location.href = url; return; }
      setMsg('The server did not return a payment link. No charge was made.');
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'payment_unavailable' || err.status === 503)) {
        setMsg('Payments are not active yet. No payment provider is connected, so no charge was made and no subscription was created. Your Pro access is not changed. When payments are connected, this button opens the secure checkout page and Pro activates only after the provider confirms payment.');
      } else {
        setMsg(err instanceof Error ? err.message : 'Could not start checkout. No charge was made.');
      }
    } finally { setBusy(null); }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="STRIVE Pro" sub="Extra tools for people who want deeper analysis. Core training, safety guidance and your data stay free." />
      <div className="grid gap-2 sm:grid-cols-3">
        <Stat label="Your plan" value={pro ? 'STRIVE Pro' : 'Free'} sub={ent.source ? `Source: ${ent.source}` : 'No payment on file'} tone={pro ? 'good' : undefined} />
        <Stat label="Monthly" value={`₹${price.monthlyInr}`} sub={`Per month${price.currency !== 'INR' ? ` (${price.currency})` : ''}`} />
        <Stat label="Yearly" value={`₹${price.yearlyInr}`} sub={price.monthlyInr > 0 ? `About ₹${Math.round(price.yearlyInr / 12)} per month` : 'Per year'} />
      </div>
      {price.note && <Notice tone="info">{price.note}</Notice>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle action={<Badge>Free</Badge>}>Free forever</SectionTitle>
          <ul className="space-y-1.5 text-xs text-silver">{FREE.map((f) => <li key={f} className="flex gap-2"><span className="text-lime">✓</span><span>{f}</span></li>)}</ul>
        </Card>
        <Card className="border-lime/50">
          <SectionTitle action={<Badge tone="pro">Pro</Badge>}>STRIVE Pro</SectionTitle>
          <ul className="space-y-1.5 text-xs text-silver">{PRO.map((f) => <li key={f} className="flex gap-2"><span className="text-lime">✓</span><span>{f}</span></li>)}</ul>
          <div className="mt-4 space-y-2">
            <Btn className="w-full" disabled={busy !== null || pro} onClick={() => void checkout('monthly')}>{busy === 'monthly' ? 'Checking…' : pro ? 'Pro is active' : `Get Pro — ₹${price.monthlyInr}/month`}</Btn>
            <Btn variant="outline" className="w-full" disabled={busy !== null || pro} onClick={() => void checkout('yearly')}>{busy === 'yearly' ? 'Checking…' : pro ? 'Pro is active' : `Get Pro — ₹${price.yearlyInr}/year`}</Btn>
            <Btn variant="ghost" className="w-full text-xs" onClick={() => void refreshBootstrap().then(() => toast('Subscription status refreshed.')).catch(() => toast('Could not refresh. Check your connection.'))}>Refresh my plan status</Btn>
          </div>
        </Card>
      </div>

      {msg && <Notice tone="warn">{msg}</Notice>}
      <Notice tone="info">
        <strong>Honest billing:</strong> STRIVE shows Pro features as locked until a verified payment from a real payment provider activates them. There is no fake activation and no card form here. If you are a tester, ask the project owner to grant a test entitlement on the server.
      </Notice>
      <Card>
        <SectionTitle>What stays free</SectionTitle>
        <p className="text-xs leading-relaxed text-silver">Safety guidance is never behind Pro: exercise warnings for reported limitations, pain and soreness advice, and the general safety notes in the Academy and every workout screen. Your ability to export or delete your data is always free.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="outline" onClick={() => go('profile')}>Manage account</Btn>
          <Btn variant="subtle" onClick={() => go('home')}>Back to dashboard</Btn>
        </div>
      </Card>
    </div>
  );
}
