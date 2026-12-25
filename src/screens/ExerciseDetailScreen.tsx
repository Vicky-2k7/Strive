import { useMemo, useState } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Empty, Icon, LineChart, SectionTitle, Stat } from '../components/ui';
import { EXERCISE_BY_ID, EXERCISES, SAFE_ALTERNATIVES, expandMuscle } from '../data/metadata';
import { hasEquipment } from '../lib/fitness';
import { MUSCLES } from '../data/muscles';
import { buildStrength, dayKey, weeklyBestSeries } from '../lib/analytics';
import { formatWeight } from '../lib/fitness';
import { lessonsForExercise } from '../lib/academy';
import { useApp } from '../lib/store';

type Range = 'week' | 'month' | 'quarter' | 'year' | 'all';

export default function ExerciseDetailScreen({ id, go }: { id: string; go: Go }) {
  const s = useApp();
  const def = EXERCISE_BY_ID[id];
  const units = s.profile?.units ?? 'metric';
  const [range, setRange] = useState<Range>('month');
  const strength = useMemo(() => buildStrength(s.sessions)[id] ?? null, [s.sessions, id]);
  const lessons = lessonsForExercise(id);

  const alternatives = useMemo(() => {
    if (!def) return [];
    const eq = s.profile?.equipment?.length ? s.profile.equipment : ['bodyweight' as const];
    const primary = new Set(def.primary.flatMap((m) => expandMuscle(m)));
    const list = EXERCISES.filter((e) => e.id !== id && e.category !== 'cardio' && hasEquipment(e, eq) && e.primary.some((m) => expandMuscle(m).some((x) => primary.has(x)))).slice(0, 6);
    const safe = (s.profile?.limitations ?? []).flatMap((l) => SAFE_ALTERNATIVES[l] ?? []).map((x) => EXERCISE_BY_ID[x]).filter(Boolean).slice(0, 4);
    return Array.from(new Map([...list, ...safe, ...(def.substitution ? [EXERCISE_BY_ID[def.substitution]].filter(Boolean) : [])].map((e) => [e.id, e])).values()).slice(0, 6);
  }, [def, id, s.profile?.equipment, s.profile?.limitations]);
  if (!def) {
    return <Empty title="Exercise not found" text="This exercise is not in the library." action={<Btn onClick={() => go('exercises')}>Back to library</Btn>} />;
  }

  const points = useMemo(() => {
    if (!strength) return [];
    const now = new Date();
    const days = range === 'week' ? 7 : range === 'month' ? 30 : range === 'quarter' ? 90 : range === 'year' ? 365 : 3650;
    const cutoff = dayKey(new Date(now.getTime() - days * 86400000));
    return strength.points.filter((p) => p.date >= cutoff).map((p) => ({ label: p.date.slice(5), value: p.bestE1rm }));
  }, [strength, range]);
  const weightPoints = useMemo(() => {
    if (!strength) return [];
    const now = new Date();
    const days = range === 'week' ? 7 : range === 'month' ? 30 : range === 'quarter' ? 90 : range === 'year' ? 365 : 3650;
    const cutoff = dayKey(new Date(now.getTime() - days * 86400000));
    return strength.points.filter((p) => p.date >= cutoff).map((p) => ({ label: p.date.slice(5), value: p.topWeightKg }));
  }, [strength, range]);
  const weekly = useMemo(() => strength ? weeklyBestSeries(strength).map((w) => ({ label: w.label, value: w.e1rm, volume: w.volume })) : [], [strength]);
  const nextSession = useMemo(() => s.program?.days.some((d) => d.exercises.some((e) => e.exerciseId === id)) ?? false, [s.program, id]);

  return (
    <div className="space-y-4">
      <button onClick={() => go('exercises')} className="text-xs font-semibold text-lime">← Exercise library</button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lime">{def.category} · {def.pattern.replace(/_/g, ' ')}</p>
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide">{def.name}</h1>
          {def.alt?.length ? <p className="text-xs text-steel">Also called: {def.alt.join(', ')}</p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge>{def.difficulty === 1 ? 'Beginner' : def.difficulty === 2 ? 'Intermediate' : 'Advanced'}</Badge>
            <Badge>{def.equipment.join(', ')}</Badge>
            <Badge>{def.location.join(' / ')}</Badge>
            {nextSession ? <Badge tone="pro">In your plan</Badge> : null}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-steel">Recommended</p>
          <p className="font-semibold">{def.setsReps}</p>
          <p className="text-[11px] text-steel">Rest {def.rest}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <SectionTitle>How to do it</SectionTitle>
            <ol className="space-y-2 text-sm leading-relaxed text-silver">
              <li><span className="mr-1 font-bold text-lime">1.</span>{def.description}</li>
              <li><span className="mr-1 font-bold text-lime">2.</span><span className="font-semibold text-bone">Setup:</span> {def.setup}</li>
              <li><span className="mr-1 font-bold text-lime">3.</span><span className="font-semibold text-bone">Execution:</span> {def.execution}</li>
              <li><span className="mr-1 font-bold text-lime">4.</span><span className="font-semibold text-bone">Breathing:</span> {def.breathing}</li>
            </ol>
          </Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <SectionTitle>Common mistakes</SectionTitle>
              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-silver">{def.mistakes.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </Card>
            <Card>
              <SectionTitle>Safety</SectionTitle>
              <p className="text-xs leading-relaxed text-silver">{def.safety}</p>
              {def.beginnerAlt && <p className="mt-2 text-[11px] text-steel"><span className="font-semibold text-silver">Easier option:</span> {def.beginnerAlt}</p>}
              {def.advancedAlt && <p className="mt-1 text-[11px] text-steel"><span className="font-semibold text-silver">Harder option:</span> {def.advancedAlt}</p>}
              <p className="mt-2 text-[11px] text-warn">Stop if you feel sharp pain, joint pain or numbness. Get advice from a health professional if pain continues.</p>
            </Card>
          </div>
          <Card>
            <SectionTitle>Muscles worked</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {def.primary.map((m) => <button key={m} onClick={() => go('anatomy')} className="rounded-full border border-lime/40 bg-lime/10 px-2.5 py-1 text-[11px] font-semibold text-lime">{MUSCLES.find((x) => x.id === m)?.common ?? m.replace(/_/g, ' ')} · primary</button>)}
              {def.secondary.map((m) => <span key={m} className="rounded-full border border-line bg-carbon px-2.5 py-1 text-[11px] text-silver">{MUSCLES.find((x) => x.id === m)?.common ?? m.replace(/_/g, ' ')} · secondary</span>)}
              {(def.stabilizers ?? []).map((m) => <span key={m} className="rounded-full border border-line bg-carbon px-2.5 py-1 text-[11px] text-steel">{MUSCLES.find((x) => x.id === m)?.common ?? m.replace(/_/g, ' ')} · stabiliser</span>)}
            </div>
            <p className="mt-2 text-[11px] text-steel">Primary muscles count 1.0 effective set each, secondary 0.5, stabilisers 0.25. Open the Anatomy tab and pick a muscle to see its heatmap status.</p>
          </Card>
          {lessons.length > 0 && (
            <Card>
              <SectionTitle>Learn more</SectionTitle>
              <div className="flex flex-wrap gap-2">{lessons.map((l) => <button key={l.id} onClick={() => go('academy')} className="rounded-lg bg-carbon px-3 py-2 text-xs font-semibold text-silver hover:text-bone">{l.title} →</button>)}</div>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <SectionTitle>Your performance</SectionTitle>
            {!strength ? (
              <Empty title="No history yet" text="Save a workout with this exercise to track weight, reps, volume and estimated 1-rep max here. Your plan includes it." />
            ) : (
              <>
                <div className="mb-3 flex flex-wrap gap-1">{([['week', '1W'], ['month', '1M'], ['quarter', '3M'], ['year', '1Y'], ['all', 'All']] as [Range, string][]).map(([r, l]) => (
                  <button key={r} onClick={() => setRange(r)} aria-pressed={range === r} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${range === r ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>{l}</button>
                ))}</div>
                <div className="grid grid-cols-2 gap-2">
                  <Stat label="Starting weight" value={formatWeight(strength.firstWeightKg ?? undefined, units)} sub="Top set, first session" />
                  <Stat label="Current working" value={formatWeight(strength.currentWeightKg ?? undefined, units)} sub="Top set, latest session" />
                  <Stat label="Highest weight" value={formatWeight(strength.highestWeightKg ?? undefined, units)} sub="Recorded top set" />
                  <Stat label="Best e1RM" value={formatWeight(strength.bestE1rm ?? undefined, units)} sub="Epley estimate: weight × (1 + reps ÷ 30)" />
                  <Stat label="Improvement" value={strength.changePct !== null ? `${strength.changePct > 0 ? '+' : ''}${strength.changePct}%` : '—'} sub="Best e1RM vs first session" tone={(strength.changePct ?? 0) > 0 ? 'good' : undefined} />
                  <Stat label="Total" value={`${strength.totalSets} sets`} sub={`${strength.totalVolume.toLocaleString('en-IN')} kg volume · ${strength.sessionCount} sessions`} />
                </div>
                <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-steel">Estimated 1-rep max</p>
                <LineChart points={points} unit="kg e1RM" ariaLabel={`${def.name} estimated 1RM over ${range}`} />
                <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-steel">Top set weight</p>
                <LineChart points={weightPoints} color="#5F9A78" unit="kg" ariaLabel={`${def.name} top set weight over ${range}`} />
                <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-steel">Last 12 weeks (best e1RM)</p>
                <LineChart points={weekly.map((w) => ({ label: w.label, value: w.value }))} color="#D2A545" height={120} unit="kg e1RM" />
                {strength.plateau && <p className="mt-2 rounded-lg bg-warn/10 px-2.5 py-2 text-[11px] text-warn">Your best e1RM has not improved for 3 or more sessions. This is a plateau. Open the Coach for a suggested change.</p>}
                <p className="mt-2 text-[10px] leading-relaxed text-steel">A higher weight is not proof of more strength unless reps, effort and exercise conditions are similar. Bodyweight exercises use added load (0 = bodyweight). Compare dumbbell weight per hand with other dumbbell work only.</p>
              </>
            )}
          </Card>
          {strength && (
            <Card>
              <SectionTitle>Session notes</SectionTitle>
              {strength.recent.filter((r) => r.note).length === 0 ? <p className="text-xs text-steel">No notes for this exercise yet. Add notes when you finish a workout.</p> : (
                <div className="space-y-2">{strength.recent.filter((r) => r.note).map((r, i) => (
                  <div key={i} className="rounded-lg bg-carbon px-2.5 py-2"><p className="text-[10px] text-steel">{r.date} · {r.sets.map((x) => `${x.weightKg}×${x.reps}`).join(', ')}</p><p className="text-xs text-silver">{r.note}</p></div>
                ))}</div>
              )}
            </Card>
          )}
          <Card>
            <SectionTitle>Alternatives</SectionTitle>
            <div className="space-y-1.5">{alternatives.length === 0 ? <p className="text-xs text-steel">No close alternative found for your equipment.</p> : alternatives.map((e) => (
              <button key={e.id} onClick={() => go(`exercise/${e.id}`)} className="flex w-full items-center justify-between rounded-lg bg-carbon px-2.5 py-2 text-left">
                <div><p className="text-xs font-semibold">{e.name}</p><p className="text-[10px] text-steel">{e.setsReps} · {e.equipment.join(', ')}</p></div><Icon name="right" size={14} className="text-steel" />
              </button>
            ))}</div>
          </Card>
        </div>
      </div>
    </div>
  );
}
