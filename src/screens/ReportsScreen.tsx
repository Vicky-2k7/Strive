import { useMemo, useState } from 'react';
import type { Go } from '../App';
import { Badge, BarChart, Btn, Card, Empty, Icon, Notice, PageHeader, SectionTitle, Stat } from '../components/ui';
import { buildReport, dayKey, sessionSets, sessionVolume, HEAT_COLORS, HEAT_STATUS_LABEL } from '../lib/analytics';
import { EXERCISE_BY_ID } from '../data/metadata';
import { hasFeature, useApp } from '../lib/store';

export default function ReportsScreen({ go }: { go: Go }) {
  const s = useApp();
  const now = useMemo(() => new Date(), []);
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [openSession, setOpenSession] = useState<string | null>(null);
  const report = useMemo(() => buildReport(s.sessions, s.profile, s.program, { weights: s.weights, nutrition: s.nutrition, recovery: s.recovery, now, period }), [s.sessions, s.profile, s.program, s.weights, s.nutrition, s.recovery, now, period]);
  const pro = hasFeature('advanced_reports');
  const prs = pro ? report.prs : [];
  const delta = (cur: number, prev: number) => (prev === 0 ? (cur === 1 ? '+100%' : '—') : `${cur - prev >= 0 ? '+' : ''}${Math.round(((cur - prev) / prev) * 100)}%`);

  return (
    <div className="space-y-4">
      <PageHeader title="Weekly & Monthly Reports" sub="Generated automatically from your saved workouts, body weight logs, nutrition and recovery check-ins."
        action={<div className="flex gap-1">{[['week', 'This week'], ['month', 'This month']].map(([k, l]) => <button key={k} onClick={() => setPeriod(k as 'week' | 'month')} className={`rounded-lg px-3 py-2 text-xs font-semibold ${period === k ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>{l}</button>)}</div>} />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-steel">
        <span>{report.label}: {report.fromKey} → {report.toKey}</span>
        <span>Planned rest days: {report.restDays === 0 ? 'none in plan' : `${report.restDays} per week`} — rest days never count as missed.</span>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">
        <Stat label="Planned" value={`${report.planned}`} sub="Sessions this period" />
        <Stat label="Completed" value={`${report.completed}`} sub={`${report.completed - report.dayBreakdown.reduce((t, d) => t + d.completed, 0)} extra session(s)`} tone={report.completed > 0 ? 'good' : undefined} />
        <Stat label="Missed" value={`${report.missed}`} sub="Elapsed planned days only" tone={report.missed > 0 ? 'warn' : undefined} />
        <Stat label="Consistency" value={`${report.consistentPct}%`} sub="Completed ÷ elapsed planned" tone={report.consistentPct >= 80 ? 'good' : report.consistentPct < 50 ? 'bad' : 'warn'} />
        <Stat label="Duration" value={`${report.durationMin} min`} sub="Total training time" />
        <Stat label="Volume" value={`${report.volumeKg.toLocaleString('en-IN')} kg`} sub={`${report.totalSets} completed sets`} />
      </div>

      {report.completed === 0 && report.missed === 0 && report.planned === 0 && (
        <Empty title="Nothing recorded for this period yet" text="When you save workouts, this report fills with planned vs completed sessions, muscle coverage, records, body weight change and recommendations." action={<Btn onClick={() => go('train')}>Open planner</Btn>} />
      )}

      <Card>
        <SectionTitle>What your records show</SectionTitle>
        {report.analysis.length === 0 ? <p className="text-xs text-steel">No findings yet. Save workouts and the analysis builds automatically.</p> : (
          <ul className="space-y-2">{report.analysis.map((a, i) => (
            <li key={i} className={`rounded-xl border px-3 py-2.5 ${a.kind === 'warn' ? 'border-warn/40 bg-warn/10' : a.kind === 'good' ? 'border-success/40 bg-success/10' : 'border-line/60 bg-carbon'}`}>
              <p className="text-sm font-semibold text-bone">{a.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-silver">{a.detail}</p>
            </li>
          ))}</ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle>Planned vs completed by session type</SectionTitle>
          {report.dayBreakdown.length === 0 ? <p className="text-xs text-steel">No plan sessions fall in this period.</p> : (
            <div className="space-y-1.5">{report.dayBreakdown.map((d) => (
              <div key={d.group} className="flex items-center justify-between gap-2 rounded-xl bg-carbon px-3 py-2 text-xs">
                <span className="font-semibold capitalize">{d.name}</span>
                <span className="tnum flex gap-3 text-steel">
                  <span>Planned <strong className="text-bone">{d.planned}</strong></span>
                  <span>Done <strong className="text-success">{d.completed}</strong></span>
                  <span>Missed <strong className={d.missed ? 'text-error' : 'text-bone'}>{d.missed}</strong></span>
                </span>
              </div>
            ))}</div>
          )}
          <p className="mt-2 text-[11px] text-steel">Biceps and other helper muscles receive indirect work on push days and direct work on pull days. If pull days are missed, the heatmap shows weak back and biceps coverage.</p>
        </Card>
        <Card>
          <SectionTitle>Comparison with previous period</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Completed" value={`${report.comparison.completed}`} sub={`Previous: ${report.comparison.prevCompleted} (${delta(report.comparison.completed, report.comparison.prevCompleted)})`} />
            <Stat label="Volume" value={`${report.comparison.volumeKg.toLocaleString('en-IN')} kg`} sub={`Previous: ${report.comparison.prevVolumeKg.toLocaleString('en-IN')} kg (${delta(report.comparison.volumeKg, report.comparison.prevVolumeKg)})`} />
            <Stat label="Consistency" value={`${report.comparison.consistentPct}%`} sub={`Previous: ${report.comparison.prevConsistentPct}%`} />
            <Stat label="Duration" value={`${report.comparison.durationMin} min`} sub="Total this period" />
          </div>
          {report.comparison.prevCompleted === 0 && report.comparison.completed === 0 && <p className="mt-2 text-[11px] text-steel">No sessions in either period yet.</p>}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle>Muscle coverage</SectionTitle>
          {report.topMuscles.length === 0 ? <p className="text-xs text-steel">No working sets recorded in this period.</p> : (
            <>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-steel">Most trained (effective sets)</p>
              <BarChart items={report.topMuscles.map((m) => ({ label: m.common.split(' ')[0], value: m.effective }))} unit="effective sets" ariaLabel="Most trained muscles" />
            </>
          )}
          {report.neglected.length > 0 && (
            <>
              <p className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-steel">Neglected planned muscles</p>
              <div className="space-y-1.5">{report.neglected.slice(0, 6).map((m) => (
                <div key={m.id} className="flex items-start gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: HEAT_COLORS.neglected }} />
                  <div><p className="font-semibold">{m.common} <span className="font-normal text-steel">· {m.effective}/{m.target} sets</span></p><p className="text-[11px] leading-snug text-steel">{m.reason}</p></div>
                </div>
              ))}</div>
            </>
          )}
          <div className="mt-3 flex flex-wrap gap-2"><Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => go('anatomy')}>View muscle heatmap</Btn><Btn variant="subtle" className="px-3 py-2 text-xs" onClick={() => go('muscle-intel')}>Muscle intelligence</Btn></div>
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionTitle action={!pro ? <Badge tone="pro">Pro detail</Badge> : undefined}>Records and progression</SectionTitle>
            {pro ? (
              <>
                {report.prs.length === 0 ? <p className="text-xs text-steel">No new personal records in this period.</p> : (
                  <div className="mb-2 space-y-1.5">{report.prs.slice(0, 6).map((p, i) => (
                    <div key={i} className="flex items-center justify-between rounded-lg bg-carbon px-3 py-1.5 text-xs"><span className="truncate font-semibold">{p.name}</span><span className="tnum ml-2 shrink-0 text-lime">{p.weightKg} kg × {p.reps} <span className="font-normal text-steel">· {p.date}</span></span></div>
                  ))}</div>
                )}
                {report.progression.length === 0 ? <p className="text-xs text-steel">At least two sessions of an exercise in a period show its progression here.</p> : (
                  <>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-steel">Exercise progression (e1RM, first → last session in period)</p>
                    <div className="space-y-1.5">{report.progression.slice(0, 6).map((p, i) => (
                      <div key={i} className="flex items-center justify-between rounded-lg bg-carbon px-3 py-1.5 text-xs"><span className="truncate font-semibold">{p.name}</span><span className="tnum ml-2 shrink-0">{p.first} → {p.current} kg <span className={(p.changePct ?? 0) > 0 ? 'text-success' : 'text-steel'}>({p.changePct !== null ? `${p.changePct > 0 ? '+' : ''}${p.changePct}%` : '—'})</span></span></div>
                    ))}</div>
                  </>
                )}
              </>
            ) : <p className="text-xs leading-relaxed text-steel">Detailed progression tables, plateau detection and record timelines are part of STRIVE Pro. Your records still count for challenges and the dashboard.</p>}
          </Card>
          <Card>
            <SectionTitle>Body, nutrition and recovery</SectionTitle>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Body weight change" value={report.weightChangeKg !== null ? `${report.weightChangeKg > 0 ? '+' : ''}${report.weightChangeKg} kg` : '—'} sub={report.weightStartKg !== null ? `${report.weightStartKg} → ${report.weightEndKg} kg` : 'No logs in period'} />
              <Stat label="Nutrition logged" value={`${report.nutrition.daysLogged} day(s)`} sub={report.nutrition.avgCalories ? `Avg ${report.nutrition.avgCalories} / ${report.nutrition.targetCalories ?? '—'} kcal · ${report.nutrition.adherencePct ?? '—'}% within target` : 'No meals logged'} />
              <Stat label="Recovery score" value={report.recovery.avgScore !== null ? `${report.recovery.avgScore}/100` : '—'} sub={`${report.recovery.entries} check-in(s) · avg sleep ${report.recovery.avgSleep ?? '—'} h`} />
              <Stat label="Top muscle" value={report.topMuscles[0]?.common ?? '—'} sub={report.topMuscles[0] ? `${report.topMuscles[0].effective} effective sets` : 'No data'} />
            </div>
            <p className="mt-2 text-[10px] text-steel">Recovery and calorie figures are estimates from your own inputs and training records. They are not medical measurements.</p>
          </Card>
        </div>
      </div>

      <Card>
        <SectionTitle>Underlying workout records ({report.records.length})</SectionTitle>
        {report.records.length === 0 ? <p className="text-xs text-steel">No saved workouts in this period.</p> : (
          <div className="space-y-1.5">{report.records.map((w) => (
            <div key={w.id} className="rounded-xl bg-carbon">
              <button className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left" onClick={() => setOpenSession(openSession === w.id ? null : w.id)} aria-expanded={openSession === w.id}>
                <div><p className="text-sm font-semibold">{w.name} <span className="text-[11px] font-normal text-steel">· {dayKey(w.startedAt)}</span></p><p className="text-[11px] text-steel">{sessionSets(w)} set(s) · {Math.round(sessionVolume(w)).toLocaleString('en-IN')} kg · {w.durationMin ?? '—'} min</p></div>
                <span className="flex items-center gap-2 text-[11px] text-steel">{w.exercises.filter((e) => e.status === 'skipped').length > 0 && <Badge tone="bad">{w.exercises.filter((e) => e.status === 'skipped').length} skipped</Badge>}<Icon name={openSession === w.id ? 'x' : 'right'} size={14} /></span>
              </button>
              {openSession === w.id && (
                <div className="border-t border-line/60 px-3 py-2">
                  {w.exercises.map((e) => (
                    <div key={e.id} className="flex items-start justify-between gap-2 py-1 text-[11px]">
                      <div><span className="font-semibold text-silver">{EXERCISE_BY_ID[e.exerciseId]?.name ?? e.exerciseId}</span><span className="ml-2 text-steel">{e.status}</span>{e.skipReason && <span className="text-error"> · {e.skipReason}</span>}{e.replacedFrom && <span className="text-steel"> · replaced {EXERCISE_BY_ID[e.replacedFrom]?.name}</span>}</div>
                      <span className="tnum shrink-0 text-steel">{e.sets.filter((x) => x.done).map((x) => `${x.weightKg}×${x.reps}`).join(', ') || '—'}</span>
                    </div>
                  ))}
                  {w.notes && <p className="mt-1 text-[11px] text-steel">Notes: {w.notes}</p>}
                </div>
              )}
            </div>
          ))}</div>
        )}
      </Card>
      {report.neglected.length > 0 && <Notice tone="warn">A neglected muscle is not a diagnosis. The fix is usually simple: keep the planned pull, leg or accessory work in your next sessions.</Notice>}
      <p className="text-[10px] text-steel">Heatmap legend used in reports: {(['none', 'neglected', 'below', 'onTarget', 'above'] as const).map((k) => `${HEAT_STATUS_LABEL[k]}`).join(' · ')}.</p>
    </div>
  );
}
