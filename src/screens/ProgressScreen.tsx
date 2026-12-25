import { useMemo } from 'react';
import type { Go } from '../App';
import { Btn, Card, Icon, PageHeader, SectionTitle, Stat } from '../components/ui';
import { buildStrength, currentStreak, dayKey, muscleStats, recoveryScore, sessionSets, sessionVolume, weightTrend } from '../lib/analytics';
import { formatWeight } from '../lib/fitness';
import { useApp } from '../lib/store';

export default function ProgressScreen({ go }: { go: Go }) {
  const s = useApp();
  const now = useMemo(() => new Date(), []);
  const strength = useMemo(() => buildStrength(s.sessions), [s.sessions]);
  const ms = useMemo(() => muscleStats(s.sessions, s.profile, s.program, { now }), [s.sessions, s.profile, s.program, now]);
  const wt = weightTrend(s.weights, s.profile, now);
  const streak = currentStreak(s.program, s.sessions, now);
  const done = s.sessions.filter((x) => x.status !== 'abandoned');
  const totalVolume = Math.round(done.reduce((t, x) => t + sessionVolume(x), 0));
  const totalSets = done.reduce((t, x) => t + sessionSets(x), 0);
  const prs = Object.values(strength).reduce((t, x) => t + x.prs.length, 0);
  const latestRecovery = [...s.recovery].sort((a, b) => b.date.localeCompare(a.date))[0];
  const latestScore = latestRecovery ? recoveryScore(latestRecovery) : null;
  const topMuscles = [...ms.stats].filter((m) => m.effective > 0).sort((a, b) => b.effective - a.effective).slice(0, 5);
  const recent = [...s.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5);
  const hasNutrition = s.nutrition.some((n) => n.date >= dayKey(new Date(now.getTime() - 30 * 86400000)));

  const links: { path: string; title: string; text: string; icon: Parameters<typeof Icon>[0]['name'] }[] = [
    { path: 'strength', title: 'Strength & Lifts', text: `${Object.keys(strength).length} exercis(es) tracked · ${prs} personal record(s)`, icon: 'strength' },
    { path: 'physique', title: 'Body & Physique', text: wt.latestKg !== null ? `Latest weight ${formatWeight(wt.latestKg, s.profile?.units ?? 'metric')} · ${s.photos.length} private photo(s)` : 'Log body weight, measurements and private photos', icon: 'scale' },
    { path: 'muscle-intel', title: 'Muscle Intelligence', text: topMuscles[0] ? `Top muscle: ${topMuscles[0].common}` : 'Per-muscle volume, frequency and balance', icon: 'anatomy' },
    { path: 'reports', title: 'Weekly & Monthly Reports', text: 'Planned vs completed, missed sessions, records and recommendations', icon: 'reports' },
    { path: 'nutrition', title: 'Nutrition & Budget', text: hasNutrition ? `${s.nutrition.length} food item(s) logged` : 'Log meals and build a budget meal plan', icon: 'nutrition' },
    { path: 'recovery', title: 'Recovery Centre', text: latestScore !== null ? `Latest recovery score ${latestScore}/100` : 'Log sleep, soreness and fatigue', icon: 'recovery' },
    { path: 'coach', title: 'Adaptive Coach', text: 'Explainable advice from your own data', icon: 'coach' },
    { path: 'gymbro', title: 'Gym Bro', text: `${s.friends.length} friend(s) · ${s.challenges.length} challenge(s)`, icon: 'social' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Progress Hub" sub="One place for your results. Every number comes from your own saved workouts, logs and check-ins." action={<Btn onClick={() => go('reports')}>Weekly report</Btn>} />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Stat label="Workouts" value={`${done.length}`} sub="All saved sessions" />
        <Stat label="Total volume" value={`${totalVolume.toLocaleString('en-IN')} kg`} sub={`${totalSets} completed sets`} />
        <Stat label="Personal records" value={`${prs}`} sub="Best estimated 1RM" tone={prs > 0 ? 'good' : undefined} />
        <Stat label="Current streak" value={`${streak} day${streak === 1 ? '' : 's'}`} sub="Planned sessions kept" tone={streak > 0 ? 'good' : undefined} />
        <Stat label="Body weight" value={wt.latestKg !== null ? formatWeight(wt.latestKg, s.profile?.units ?? 'metric') : '—'} sub={wt.weeklyRateKg !== null ? `${wt.weeklyRateKg > 0 ? '+' : ''}${wt.weeklyRateKg} kg/week` : 'No logs yet'} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {links.map((l) => (
          <button key={l.path} onClick={() => go(l.path)} className="rounded-2xl border border-line/70 bg-graphite p-4 text-left transition-colors hover:border-lime/50">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-lime/15 text-lime"><Icon name={l.icon} size={18} /></span>
            <p className="mt-2 font-display text-base font-bold uppercase tracking-wide text-bone">{l.title}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-steel">{l.text}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle>Most trained muscles</SectionTitle>
          {topMuscles.length === 0 ? <p className="text-xs text-steel">No muscle data yet. Save a workout to see which muscles you train most.</p> : (
            <div className="space-y-1.5">{topMuscles.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                <span className="font-semibold">{m.common}</span>
                <span className="tnum text-steel">{m.effective} effective sets / 7 days · target {m.target}</span>
              </div>
            ))}</div>
          )}
          <Btn variant="ghost" className="mt-2 px-0 py-1.5 text-xs text-lime" onClick={() => go('anatomy')}>Open the 3D heatmap →</Btn>
        </Card>

        <Card>
          <SectionTitle>Recent workouts</SectionTitle>
          {recent.length === 0 ? <p className="text-xs text-steel">No workouts saved yet. Start one from the Train tab.</p> : (
            <div className="space-y-1.5">{recent.map((w) => (
              <button key={w.id} onClick={() => go('reports')} className="flex w-full items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-left text-xs">
                <div><p className="font-semibold">{w.name}</p><p className="text-[10px] text-steel">{dayKey(w.startedAt)} · {sessionSets(w)} set(s) · {Math.round(sessionVolume(w)).toLocaleString('en-IN')} kg</p></div>
                <span className={`text-[10px] font-semibold ${w.status === 'completed' ? 'text-success' : 'text-warn'}`}>{w.status}</span>
              </button>
            ))}</div>
          )}
          <Btn variant="ghost" className="mt-2 px-0 py-1.5 text-xs text-lime" onClick={() => go('train')}>Open workout planner →</Btn>
        </Card>
      </div>
    </div>
  );
}
