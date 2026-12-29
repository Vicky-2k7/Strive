import { useMemo, useState } from 'react';
import type { Go } from '../App';
import { Badge, BarChart, Btn, Card, Empty, Icon, PageHeader, SectionTitle, Stat } from '../components/ui';
import { EXERCISE_BY_ID } from '../data/metadata';
import { buildStrength, startOfWeek, addDays, dayKey, parseDay, weekConsistency, muscleStats, HEAT_COLORS } from '../lib/analytics';
import { formatWeight } from '../lib/fitness';
import { hasFeature, useApp } from '../lib/store';

export default function StrengthScreen({ go }: { go: Go }) {
  const s = useApp();
  const units = s.profile?.units ?? 'metric';
  const [sort, setSort] = useState<'volume' | 'recent' | 'progress'>('recent');
  const strength = useMemo(() => buildStrength(s.sessions), [s.sessions]);
  const rows = useMemo(() => {
    const list = Object.values(strength);
    if (sort === 'volume') return [...list].sort((a, b) => b.totalVolume - a.totalVolume);
    if (sort === 'progress') return [...list].sort((a, b) => (b.changePct ?? -999) - (a.changePct ?? -999));
    return [...list].sort((a, b) => (b.lastDate ?? '').localeCompare(a.lastDate ?? ''));
  }, [strength, sort]);
  const now = new Date();
  const ws = startOfWeek(now);
  const volumeBars = useMemo(() => {
    return Array.from({ length: 10 }, (_, i) => {
      const from = addDays(ws, -7 * (9 - i)); const to = addDays(from, 7);
      const list = s.sessions.filter((x) => x.status !== 'abandoned' && parseDay(dayKey(x.startedAt)) >= from && parseDay(dayKey(x.startedAt)) < to);
      const vol = list.reduce((t, x) => t + x.exercises.reduce((a, e) => a + (e.status === 'skipped' ? 0 : e.sets.filter((st) => st.done).reduce((q, st) => q + st.weightKg * st.reps, 0)), 0), 0);
      return { label: dayKey(from).slice(5, 10), value: Math.round(vol / 100) / 10 };
    });
  }, [s.sessions, ws]);
  // Weighted exercises record weight PRs. Bodyweight, band and timed exercises record rep PRs instead of 0 kg.
  const allPRs = useMemo(() => {
    const out: { exerciseId: string; date: string; weightKg: number | null; reps: number; e1rm: number | null }[] = [];
    for (const st of Object.values(strength)) {
      if (st.loadType === 'weighted') for (const p of st.prs) out.push({ exerciseId: st.exerciseId, date: p.date, weightKg: p.weightKg, reps: p.reps, e1rm: p.e1rm });
      else for (const p of st.prsReps) out.push({ exerciseId: st.exerciseId, date: p.date, weightKg: null, reps: p.reps, e1rm: null });
    }
    return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  }, [strength]);
  const plateauCount = rows.filter((r) => r.plateau).length;
  const cons = weekConsistency(s.program, s.sessions, now);
  const ms = muscleStats(s.sessions, s.profile, s.program, { now });
  const imbalanced = ms.stats.filter((m) => m.status === 'neglected' && m.planned).slice(0, 3);
  void cons;

  const exportCsv = () => {
    const lines = [['exercise', 'load_type', 'date', 'top_weight_kg', 'top_reps', 'best_e1rm_kg', 'volume_kg', 'sets'].join(',')];
    for (const st of rows) for (const p of st.points) lines.push([st.exerciseId, st.loadType, p.date, st.loadType === 'weighted' ? p.topWeightKg : '', p.topReps, st.loadType === 'weighted' ? p.bestE1rm : '', Math.round(p.volume), p.sets].join(','));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'strive-strength-history.csv'; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Strength & Lifts" sub="Every exercise keeps its own history: starting weight, current working weight, highest weight, estimated 1-rep max, volume, records and plateaus."
        action={rows.length > 0 ? <Btn variant="outline" className="px-3 py-2 text-xs" onClick={exportCsv}>Export history (CSV)</Btn> : undefined} />

      {rows.length === 0 ? (
        <Empty title="No strength records yet" text="Finish a workout with weights and reps. Each exercise then gets its own charts, personal records and progress percentage here." action={<Btn onClick={() => go('train')}>Open planner</Btn>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Stat label="Exercises tracked" value={`${rows.length}`} sub="With at least one saved set" />
            <Stat label="Personal records" value={`${allPRs.length ? Object.values(strength).reduce((t, st) => t + st.prs.length, 0) : 0}`} sub="All recorded PRs" tone="good" />
            <Stat label="Plateaus" value={`${plateauCount}`} sub="No e1RM gain in 3+ sessions, 14+ days" tone={plateauCount > 0 ? 'warn' : undefined} />
            <Stat label="Total volume" value={`${Math.round(Object.values(strength).reduce((t, st) => t + st.totalVolume, 0)).toLocaleString('en-IN')} kg`} sub="Weighted sets only" />
          </div>
          {imbalanced.length > 0 && (
            <Card className="border-warn/30">
              <p className="text-sm font-semibold">Balance check</p>
              <p className="mt-1 text-xs text-silver">Strength gains matter most inside your actual plan. This week these planned muscles are neglected: {imbalanced.map((m) => `${m.common} (${m.effective}/${m.target} sets)`).join(', ')}. Adding volume where it is missing keeps your progress balanced.</p>
              <Btn variant="ghost" className="mt-2 px-0 py-1 text-xs text-lime" onClick={() => go('coach')}>Open Coach →</Btn>
            </Card>
          )}

          <Card>
            <SectionTitle>Weekly training volume (hundreds of kg)</SectionTitle>
            <BarChart items={volumeBars} unit="×100 kg" ariaLabel="Weekly training volume" />
            <p className="mt-2 text-[11px] text-steel">Volume = weight × reps for every completed set. It is a rough measure of total work, not a score of how good a workout was.</p>
          </Card>

          <Card>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <SectionTitle>Your exercises</SectionTitle>
              <div className="flex gap-1">{([['recent', 'Recent'], ['volume', 'Volume'], ['progress', 'Progress']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setSort(k)} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${sort === k ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>{l}</button>
              ))}</div>
            </div>
            <div className="space-y-2">
              {rows.map((st) => (
                <button key={st.exerciseId} onClick={() => go(`exercise/${st.exerciseId}`)} className="flex w-full items-center justify-between gap-2 rounded-xl bg-carbon px-3 py-2.5 text-left hover:bg-charcoal">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{EXERCISE_BY_ID[st.exerciseId]?.name ?? st.exerciseId} {st.plateau && <Badge tone="warn">Plateau</Badge>}</p>
                    {st.loadType === 'weighted' ? (
                      <p className="text-[11px] text-steel">Start {st.firstWeightKg != null ? formatWeight(st.firstWeightKg, units) : '—'} → now {st.currentWeightKg != null ? formatWeight(st.currentWeightKg, units) : '—'} · best e1RM {st.bestE1rm != null ? formatWeight(st.bestE1rm, units) : '—'} · {st.sessionCount} sessions</p>
                    ) : (
                      <p className="text-[11px] text-steel">{st.loadType === 'band' ? 'Band' : st.loadType === 'timed' ? 'Timed' : 'Bodyweight'} · start {st.firstReps ?? '—'} → best {st.bestReps} reps · {st.totalReps} total reps · {st.sessionCount} sessions</p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    {st.loadType === 'weighted' ? (
                      <>
                        <p className={`tnum text-sm font-bold ${(st.changePct ?? 0) > 0 ? 'text-success' : 'text-steel'}`}>{st.changePct !== null ? `${st.changePct > 0 ? '+' : ''}${st.changePct}%` : '—'}</p>
                        <p className="text-[10px] text-steel">28d: {st.e1rmChangePct28 !== null ? `${st.e1rmChangePct28 > 0 ? '+' : ''}${st.e1rmChangePct28}%` : '—'}</p>
                      </>
                    ) : (
                      <>
                        <p className={`tnum text-sm font-bold ${(st.repsChangePct ?? 0) > 0 ? 'text-success' : 'text-steel'}`}>{st.repsChangePct !== null ? `${st.repsChangePct > 0 ? '+' : ''}${st.repsChangePct}%` : '—'}</p>
                        <p className="text-[10px] text-steel">reps change</p>
                      </>
                    )}
                  </div>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-steel">Estimated 1-rep max uses the Epley formula (weight × (1 + reps ÷ 30)) and is an estimate, not a tested maximum. Skip single-rep max attempts. Bodyweight, band and timed exercises show rep progress, not 0 kg. {!hasFeature('strength_analytics') && 'Detailed progression analysis and plateau detection are part of STRIVE Pro; the free view shows basic charts.'}</p>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <SectionTitle>Recent personal records</SectionTitle>
              <div className="space-y-1.5">{allPRs.map((p, i) => (
                <div key={i} className="flex items-center justify-between rounded-lg bg-carbon px-3 py-2 text-xs">
                  <span className="truncate font-semibold">{EXERCISE_BY_ID[p.exerciseId]?.name ?? p.exerciseId} <span className="font-normal text-steel">· {p.date}</span></span>
                  <span className="tnum ml-2 shrink-0 font-bold text-lime">{p.weightKg != null ? `${formatWeight(p.weightKg, units)} × ${p.reps}` : `Bodyweight × ${p.reps}`} {p.e1rm != null && <span className="font-normal text-steel">e1RM {formatWeight(p.e1rm, units)}</span>}</span>
                </div>
              ))}</div>
            </Card>
            <Card>
              <SectionTitle>Muscle group summary</SectionTitle>
              <div className="space-y-1.5">{ms.stats.filter((m) => m.effective > 0).sort((a, b) => b.effective - a.effective).slice(0, 8).map((m) => (
                <div key={m.id} className="flex items-center gap-2 text-xs">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: HEAT_COLORS[m.status] }} />
                  <span className="w-28 truncate font-medium">{m.common}</span>
                  <span className="tnum text-steel">{m.effective}/{m.target} sets</span>
                  <span className="tnum ml-auto text-steel">{m.volume.toLocaleString('en-IN')} kg</span>
                </div>
              ))}</div>
              {ms.stats.every((m) => m.effective === 0) && <p className="text-xs text-steel">No muscle volume recorded in the last 7 days.</p>}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
