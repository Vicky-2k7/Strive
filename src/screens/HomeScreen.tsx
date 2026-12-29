import { useMemo } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Empty, Icon, PageHeader, ProgressBar, Ring, SectionTitle, Stat } from '../components/ui';
import { useApp, hasFeature } from '../lib/store';
import {
  buildStrength, calorieTarget, currentStreak, dayKey, heatStatusForStat, muscleStats, proteinTarget, todayPlan, todayNutritionTotals, weekConsistency, weekPlan, weightTrend, recoveryScore, HEAT_COLORS,
} from '../lib/analytics';
import { coachRecommendations } from '../lib/coach';
import { EXERCISE_BY_ID } from '../data/metadata';
import { formatWeight } from '../lib/fitness';
import { startWorkout } from './workoutStart';

export default function HomeScreen({ go }: { go: Go }) {
  const s = useApp();
  const now = useMemo(() => new Date(), []);
  const today = todayPlan(s.program, s.sessions, now);
  const week = weekPlan(s.program, s.sessions, now);
  const cons = weekConsistency(s.program, s.sessions, now);
  const streak = currentStreak(s.program, s.sessions, now);
  const strength = useMemo(() => buildStrength(s.sessions), [s.sessions]);
  const ms = useMemo(() => muscleStats(s.sessions, s.profile, s.program, { now }), [s.sessions, s.profile, s.program, now]);
  const neglected = ms.stats.filter((m) => m.status === 'neglected' && m.planned).sort((a, b) => a.effective - b.effective);
  const coach = useMemo(() => coachRecommendations({ profile: s.profile, program: s.program, sessions: s.sessions, recovery: s.recovery, weights: s.weights, nutrition: s.nutrition, nutritionTargets: s.nutritionTargets, now }), [s.profile, s.program, s.sessions, s.recovery, s.weights, s.nutrition, s.nutritionTargets, now]);
  const wt = weightTrend(s.weights, s.profile, now);
  const food = todayNutritionTotals(s.nutrition, dayKey(now));
  const calTarget = calorieTarget(s.profile); const proTarget = proteinTarget(s.profile);
  const latestRecovery = [...s.recovery].sort((a, b) => b.date.localeCompare(a.date))[0];
  const recScore = latestRecovery ? recoveryScore(latestRecovery) : null;
  const weekSessions = s.sessions.filter((x) => { const d = new Date(x.startedAt); const ws = new Date(now); ws.setHours(0, 0, 0, 0); ws.setDate(ws.getDate() - ((ws.getDay() + 6) % 7)); return d >= ws && x.status !== 'abandoned'; });
  const weekVolume = Math.round(weekSessions.reduce((t, x) => t + x.exercises.reduce((a, e) => a + (e.status === 'skipped' ? 0 : e.sets.filter((st) => st.done).reduce((q, st) => q + st.weightKg * st.reps, 0)), 0), 0));
  const weekPRs = s.sessions.flatMap((x) => x.exercises.flatMap((e) => {
    if (new Date(x.startedAt) < new Date(now.getTime() - 7 * 86400000)) return [];
    const d = new Date(x.startedAt).getTime();
    void d;
    return strength[e.exerciseId]?.prs.filter((p) => p.date >= dayKey(new Date(now.getTime() - 6 * 86400000))).map((p) => ({ ...p, exerciseId: e.exerciseId })) ?? [];
  }));
  const uniquePRs = Array.from(new Map(weekPRs.map((p) => [`${p.exerciseId}-${p.date}-${p.weightKg}-${p.reps}`, p])).values()).slice(0, 4);
  const topStrength = Object.values(strength).sort((a, b) => b.totalVolume - a.totalVolume).slice(0, 3);
  const activeChallenges = s.challenges.filter((c) => c.endDate >= dayKey(now)).slice(0, 3);
  const unreadNotifs = s.notifications.filter((n) => !n.readAt).length;

  return (
    <div className="space-y-5">
      <PageHeader title={`${now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'}, ${(s.profile?.name || s.user?.name || 'Athlete').split(' ')[0]}`}
        sub={now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        action={<Btn onClick={() => startWorkout(s, today && !today.isRest ? today.programDayId : undefined, go)}><Icon name="play" size={16} /> Start workout</Btn>} />

      {s.offlineCount > 0 && <div className="rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">{s.offlineCount} workout(s) on this device are waiting to sync. Open Train → they upload automatically when you are online.</div>}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Today */}
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime">Today's workout</p>
              {today && !today.isRest ? (
                <>
                  <h2 className="mt-1 font-display text-2xl font-extrabold uppercase tracking-wide">{today.name}</h2>
                  <p className="text-sm text-silver">{today.focus}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {today.done ? <Badge tone="good">Completed</Badge> : <Badge tone="warn">Scheduled</Badge>}
                    <span className="text-xs text-steel">{s.program?.days.find((d) => d.id === today.programDayId)?.exercises.length ?? 0} exercises</span>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="mt-1 font-display text-2xl font-extrabold uppercase tracking-wide">Rest & recover</h2>
                  <p className="text-sm text-silver">No workout is scheduled today. Rest days are part of your plan and do not count as missed sessions.</p>
                </>
              )}
            </div>
            <div className="flex gap-4">
              <Ring value={cons.completed} max={Math.max(1, cons.plannedTotal)} label={`${cons.consistencyPct}%`} sub="Weekly consistency" />
            </div>
          </div>
          {today && !today.isRest && (
            <div className="mt-3 flex flex-wrap gap-2">
              {today.done
                ? <Btn variant="outline" onClick={() => go('workout')}>View today's session</Btn>
                : <Btn onClick={() => startWorkout(s, today.programDayId, go)}><Icon name="play" size={14} /> Start {today.name}</Btn>}
              <Btn variant="subtle" onClick={() => go('train')}>Open planner</Btn>
              <Btn variant="ghost" onClick={() => go('anatomy')}>Explore anatomy</Btn>
            </div>
          )}
          <div className="mt-4 grid grid-cols-7 gap-1">
            {week.map((d, i) => (
              <div key={i} className={`rounded-lg border px-1 py-1.5 text-center ${d.isToday ? 'border-lime' : 'border-line/60'} ${d.done ? 'bg-success/15' : d.isRest ? 'bg-carbon' : 'bg-graphite'}`} title={d.name}>
                <p className="text-[9px] font-semibold uppercase text-steel">{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</p>
                <p className={`mt-0.5 text-[10px] font-semibold ${d.done ? 'text-success' : d.isRest ? 'text-steel' : 'text-bone'}`}>{d.done ? 'Done' : d.isRest ? 'Rest' : d.name.split(' ')[0]}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* Streak and week */}
        <Card>
          <SectionTitle>This week</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Streak" value={`${streak} day${streak === 1 ? '' : 's'}`} sub="Planned sessions kept" tone={streak > 0 ? 'good' : undefined} />
            <Stat label="Completed" value={`${cons.completed}/${cons.plannedTotal}`} sub={cons.remainingToday ? 'Today still open' : cons.missed > 0 ? `${cons.missed} missed` : 'All elapsed done'} />
            <Stat label="Volume" value={`${weekVolume.toLocaleString('en-IN')} kg`} sub="This week" />
            <Stat label="Records" value={`${uniquePRs.length}`} sub="New PRs this week" tone={uniquePRs.length > 0 ? 'good' : undefined} />
          </div>
          <div className="mt-3">
            <p className="mb-1 text-[10px] uppercase tracking-wider text-steel">Body weight</p>
            {wt.latestKg !== null ? (
              <div className="flex items-center justify-between text-sm">
                <span className="tnum font-bold">{formatWeight(wt.latestKg, s.profile?.units ?? 'metric')}</span>
                <span className={`text-xs ${(wt.weeklyRateKg ?? 0) > 0 ? 'text-warn' : (wt.weeklyRateKg ?? 0) < 0 ? 'text-success' : 'text-steel'}`}>{wt.changeKg !== null ? `${wt.changeKg > 0 ? '+' : ''}${wt.changeKg} kg since start` : 'First log'}</span>
              </div>
            ) : <p className="text-xs text-steel">No body weight logged yet.</p>}
            <Btn variant="subtle" className="mt-2 w-full py-2 text-xs" onClick={() => go('physique')}><Icon name="scale" size={14} /> Log body weight</Btn>
          </div>
        </Card>
      </div>

      {/* Alerts and recommendations */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <SectionTitle action={<button className="text-[11px] font-semibold text-lime" onClick={() => go('anatomy')}>Open heatmap</button>}>Neglected muscles</SectionTitle>
          {neglected.length === 0
            ? <p className="text-xs leading-relaxed text-steel">{s.sessions.length === 0 ? 'No workouts yet. Your muscle alerts start from your first saved session.' : 'No planned muscle is neglected in the last 7 days.'}</p>
            : <div className="space-y-2">{neglected.slice(0, 4).map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-2.5 py-2">
                <div><p className="text-xs font-semibold">{m.common}</p><p className="text-[10px] text-steel">{m.effective} / {m.target} effective sets (7 days)</p></div>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: HEAT_COLORS[heatStatusForStat('weekly', m, s.sessions) ?? 'neglected'] }} />
              </div>
            ))}</div>}
          {neglected.length > 0 && <Btn variant="ghost" className="mt-2 px-0 py-1.5 text-xs text-lime" onClick={() => go('coach')}>Get a plan change →</Btn>}
        </Card>

        <Card>
          <SectionTitle>Personal records</SectionTitle>
          {uniquePRs.length === 0
            ? <Empty title="No records yet" text="Log a workout with weights and reps. STRIVE detects a personal record when your estimated 1-rep max beats every earlier session." />
            : <div className="space-y-2">{uniquePRs.map((p, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg bg-carbon px-2.5 py-2">
                <div className="min-w-0"><p className="truncate text-xs font-semibold">{EXERCISE_BY_ID[p.exerciseId]?.name ?? p.exerciseId}</p><p className="text-[10px] text-steel">{p.date}</p></div>
                <span className="tnum text-xs font-bold text-lime">{p.weightKg} kg × {p.reps}</span>
              </div>
            ))}</div>}
        </Card>

        <Card>
          <SectionTitle action={<button className="text-[11px] font-semibold text-lime" onClick={() => go('coach')}>All advice</button>}>For you</SectionTitle>
          {coach.slice(0, 2).map((c) => (
            <div key={c.id} className="mb-2 rounded-lg border border-line/60 bg-carbon p-2.5">
              <p className="text-xs font-semibold text-bone">{c.title}</p>
              <p className="mt-0.5 line-clamp-3 text-[11px] leading-relaxed text-steel">{c.detail}</p>
            </div>
          ))}
          <p className="mt-1 text-[10px] text-steel">Adaptive coaching {hasFeature('adaptive_coach') ? 'is unlocked on your plan, including plan changes and deeper analysis' : 'gives free basic tips; Pro unlocks plan changes and deeper analysis'}.</p>
        </Card>
      </div>

      {/* Strength + nutrition + recovery */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <SectionTitle action={<button className="text-[11px] font-semibold text-lime" onClick={() => go('strength')}>All lifts</button>}>Strength progression</SectionTitle>
          {topStrength.length === 0
            ? <p className="text-xs text-steel">Your exercise strength charts appear after your first saved workout.</p>
            : <div className="space-y-2">{topStrength.map((st) => (
              <button key={st.exerciseId} onClick={() => go(`exercise/${st.exerciseId}`)} className="flex w-full items-center justify-between rounded-lg bg-carbon px-2.5 py-2 text-left">
                <div className="min-w-0"><p className="truncate text-xs font-semibold">{EXERCISE_BY_ID[st.exerciseId]?.name ?? st.exerciseId}</p><p className="text-[10px] text-steel">{st.sessionCount} session(s) · best e1RM {st.bestE1rm} kg</p></div>
                <span className={`tnum text-xs font-bold ${(st.changePct ?? 0) > 0 ? 'text-success' : 'text-steel'}`}>{st.changePct !== null ? `${st.changePct > 0 ? '+' : ''}${st.changePct}%` : '—'}</span>
              </button>
            ))}</div>}
        </Card>

        <Card>
          <SectionTitle action={<button className="text-[11px] font-semibold text-lime" onClick={() => go('nutrition')}>Log meals</button>}>Nutrition today</SectionTitle>
          {calTarget ? (
            <>
              <div className="mb-2 flex justify-between text-xs"><span className="text-steel">Calories</span><span className="tnum font-semibold">{food.calories} / {calTarget} kcal</span></div>
              <ProgressBar value={food.calories} max={calTarget} />
              <div className="mb-1 mt-3 flex justify-between text-xs"><span className="text-steel">Protein</span><span className="tnum font-semibold">{food.proteinG} / {proTarget} g</span></div>
              <ProgressBar value={food.proteinG} max={proTarget ?? 100} color="#5F9A78" />
              <p className="mt-2 text-[10px] text-steel">Targets are estimates from your profile (Mifflin–St Jeor). {food.count === 0 ? 'No meals logged today.' : `${food.count} item(s) logged.`}</p>
            </>
          ) : <p className="text-xs leading-relaxed text-steel">Add age, height, weight and sex in your profile to get calorie and protein estimates.</p>}
        </Card>

        <Card>
          <SectionTitle action={<button className="text-[11px] font-semibold text-lime" onClick={() => go('recovery')}>Check in</button>}>Recovery</SectionTitle>
          {latestRecovery ? (
            <>
              <p className="text-3xl font-bold text-bone">{recScore ?? '—'}<span className="text-sm text-steel">/100</span></p>
              <p className="mt-1 text-xs text-silver">Latest check-in: {latestRecovery.date}</p>
              <p className="mt-1 text-[10px] text-steel">Estimated from what you reported. Not a medical measurement.</p>
            </>
          ) : <p className="text-xs leading-relaxed text-steel">No recovery check-in yet. Log sleep, soreness and fatigue to get an estimate and training adjustments.</p>}
          {s.incoming.length > 0 && <p className="mt-2 rounded-lg bg-lime/10 px-2.5 py-1.5 text-xs text-lime">{s.incoming.length} Gym Bro request(s) waiting.</p>}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle action={<button className="text-[11px] font-semibold text-lime" onClick={() => go('gymbro')}>Open Gym Bro</button>}>Gym Bro activity</SectionTitle>
          {s.activity.length === 0
            ? <p className="text-xs leading-relaxed text-steel">Add friends or join a challenge. Their workout updates and shared challenges show here when they allow sharing.</p>
            : <div className="space-y-2">{s.activity.slice(0, 4).map((a) => (
              <div key={a.id} className="rounded-lg bg-carbon px-2.5 py-2"><p className="text-xs"><span className="font-semibold">{a.name}</span> <span className="text-silver">{a.text}</span></p><p className="text-[10px] text-steel">{new Date(a.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>
            ))}</div>}
        </Card>
        <Card>
          <SectionTitle action={<button className="text-[11px] font-semibold text-lime" onClick={() => go('challenges')}>All challenges</button>}>Upcoming challenges</SectionTitle>
          {activeChallenges.length === 0
            ? <p className="text-xs leading-relaxed text-steel">No active challenges. Create a private consistency, strength or muscle coverage challenge and invite your Gym Bros.</p>
            : <div className="space-y-2">{activeChallenges.map((c) => (
              <button key={c.id} onClick={() => go(`challenge/${c.id}`)} className="flex w-full items-center justify-between rounded-lg bg-carbon px-2.5 py-2 text-left">
                <div><p className="text-xs font-semibold">{c.name}</p><p className="text-[10px] text-steel">{c.startDate} → {c.endDate} · {c.participants.length} member(s)</p></div>
                <Icon name="right" size={15} className="text-steel" />
              </button>
            ))}</div>}
        </Card>
      </div>
      {unreadNotifs > 0 && <p className="text-center text-[11px] text-steel">You have {unreadNotifs} unread notification(s). Open the bell in the top bar.</p>}
    </div>
  );
}
