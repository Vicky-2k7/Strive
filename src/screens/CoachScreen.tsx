import { useMemo, useState } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Empty, Notice, PageHeader, SectionTitle } from '../components/ui';
import { applyCoachAction, coachRecommendations, type CoachItem } from '../lib/coach';
import { hasFeature, savePlan, toast, useApp } from '../lib/store';

const SEV_LABEL: Record<CoachItem['severity'], string> = { safety: 'Safety', warn: 'Attention', info: 'Tip', good: 'On track' };
const SEV_STYLE: Record<CoachItem['severity'], string> = {
  safety: 'border-error/50 bg-error/10', warn: 'border-warn/40 bg-warn/10', info: 'border-line/60 bg-carbon', good: 'border-success/40 bg-success/10',
};

export default function CoachScreen({ go }: { go: Go }) {
  const s = useApp();
  const now = useMemo(() => new Date(), []);
  const items = useMemo(() => coachRecommendations({ profile: s.profile, program: s.program, sessions: s.sessions, recovery: s.recovery, weights: s.weights, nutrition: s.nutrition, nutritionTargets: s.nutritionTargets, now }), [s.profile, s.program, s.sessions, s.recovery, s.weights, s.nutrition, s.nutritionTargets, now]);
  const [busy, setBusy] = useState<string | null>(null);
  const pro = hasFeature('adaptive_coach');

  const apply = async (item: CoachItem, idx: number) => {
    if (!s.program) return;
    const action = item.actions[idx];
    const next = applyCoachAction(s.program, action, s.profile);
    setBusy(`${item.id}:${idx}`);
    try {
      await savePlan(next);
      toast('Plan updated. Open the Workout Planner to see the change.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save the change.');
    } finally {
      setBusy(null);
    }
  };

  if (!s.program || !s.profile) {
    return (
      <div className="space-y-4">
        <PageHeader title="Adaptive Coach" sub="Explainable advice built from your own workouts, check-ins and body weight." />
        <Empty title="No plan yet" text="Create your profile and plan first. The coach needs a plan and a few saved workouts to give advice." action={<Btn onClick={() => go('train')}>Open planner</Btn>} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Adaptive Coach" sub="Every tip below comes from rules over your saved data. Tap an action to change your plan. Nothing is changed without your tap." />
      {!pro && (
        <Notice tone="info">
          <strong>STRIVE Pro:</strong> plan changes from the coach (move days, replace exercises, change sets or reps) are part of Pro. Safety advice and the tips below are always free. <button className="font-semibold text-lime underline" onClick={() => go('subscription')}>See Pro</button>
        </Notice>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((item) => (
          <Card key={item.id} className={SEV_STYLE[item.severity]}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <SectionTitle>{item.title}</SectionTitle>
              <Badge tone={item.severity === 'safety' ? 'bad' : item.severity === 'warn' ? 'warn' : item.severity === 'good' ? 'good' : 'neutral'}>{SEV_LABEL[item.severity]}</Badge>
            </div>
            <p className="text-xs leading-relaxed text-silver">{item.detail}</p>
            {item.actions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {item.actions.map((a, i) => {
                  const allowed = pro || item.severity === 'safety';
                  return allowed
                    ? <Btn key={i} className="px-3 py-2 text-xs" disabled={busy !== null} onClick={() => void apply(item, i)}>{busy === `${item.id}:${i}` ? 'Saving…' : a.label}</Btn>
                    : <Btn key={i} variant="outline" className="px-3 py-2 text-xs" onClick={() => go('subscription')}><Badge tone="pro">Pro</Badge> {a.label}</Btn>;
                })}
              </div>
            )}
          </Card>
        ))}
      </div>

      <Notice tone="warn">STRIVE gives general fitness guidance, not medical advice. Stop any exercise that causes sharp pain or dizziness and speak to a doctor or physiotherapist. If you have a health condition, check with a health professional before you change your training.</Notice>
      <div className="flex flex-wrap gap-2">
        <Btn variant="outline" onClick={() => go('reports')}>View weekly report</Btn>
        <Btn variant="subtle" onClick={() => go('train')}>Open planner</Btn>
        <Btn variant="ghost" onClick={() => go('academy')}>Learn the basics</Btn>
      </div>
    </div>
  );
}
