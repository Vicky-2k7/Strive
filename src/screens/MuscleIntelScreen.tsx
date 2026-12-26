import { useMemo, useState } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Empty, Icon, PageHeader, ProgressBar, SectionTitle, Stat } from '../components/ui';
import { HEAT_COLORS, HEAT_STATUS_LABEL, buildHeatmap, buildStrength, muscleStats, weeklyTargets, type HeatStatus } from '../lib/analytics';
import { hasFeature, useApp } from '../lib/store';

const FILTERS: { id: 'all' | HeatStatus; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'neglected', label: 'Neglected' }, { id: 'below', label: 'Below target' }, { id: 'onTarget', label: 'On target' }, { id: 'above', label: 'Above' }, { id: 'none', label: 'No data' },
];

export default function MuscleIntelScreen({ go }: { go: Go }) {
  const s = useApp();
  const now = useMemo(() => new Date(), []);
  const [range, setRange] = useState<7 | 30>(7);
  const [filter, setFilter] = useState<'all' | HeatStatus>('all');
  const [sortBy, setSortBy] = useState<'status' | 'effective' | 'volume' | 'recovery'>('status');
  const ms = useMemo(() => muscleStats(s.sessions, s.profile, s.program, { now, rangeDays: range }), [s.sessions, s.profile, s.program, range, now]);
  const heat = useMemo(() => buildHeatmap(range === 7 ? 'weekly' : 'monthly', s.sessions, s.profile, s.program, now), [s.sessions, s.profile, s.program, range, now]);
  const targets = useMemo(() => weeklyTargets(s.profile), [s.profile]);
  const strength = useMemo(() => buildStrength(s.sessions), [s.sessions]);
  const planned = ms.stats.filter((m) => m.planned);
  const order: Record<HeatStatus, number> = { neglected: 0, below: 1, above: 2, onTarget: 3, none: 4 };
  const rows = useMemo(() => {
    let list = [...ms.stats];
    if (filter !== 'all') list = list.filter((m) => m.status === filter);
    if (sortBy === 'status') list.sort((a, b) => order[a.status] - order[b.status] || b.effective - a.effective);
    else if (sortBy === 'effective') list.sort((a, b) => b.effective - a.effective);
    else if (sortBy === 'volume') list.sort((a, b) => b.volume - a.volume);
    else list.sort((a, b) => a.recoveryPct - b.recoveryPct);
    return list;
  }, [ms.stats, filter, sortBy]);

  if (!hasFeature('muscle_intel')) {
    return (
      <div className="space-y-4">
        <PageHeader title="Muscle Intelligence" sub="See exactly which muscles you train, which you neglect, and how your plan compares with your real training." />
        <Card className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-lime/15 text-lime"><Icon name="strength" size={24} /></div>
          <h2 className="mt-3 font-display text-2xl font-extrabold uppercase tracking-wide">Advanced muscle intelligence is Pro</h2>
          <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-silver">Pro shows effective sets per muscle against a personal target, direct and indirect workload, training frequency, repeatedly skipped muscles, recovery estimates and strength trends for every muscle.</p>
          <div className="mx-auto mt-3 grid max-w-md gap-2 text-left text-xs text-silver">
            <p>• Weekly and 30-day muscle coverage tables</p>
            <p>• Neglect detection against your own plan</p>
            <p>• Recovery estimates and plateaus per muscle</p>
            <p>• 3D heatmaps for all eight visual layers</p>
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2"><Btn onClick={() => go('subscription')}>See STRIVE Pro</Btn><Btn variant="outline" onClick={() => go('anatomy')}>Free anatomy view</Btn></div>
        </Card>
        <Card>
          <SectionTitle>Free preview: this week</SectionTitle>
          <div className="grid gap-1.5 sm:grid-cols-2">{planned.slice(0, 8).map((m) => (
            <div key={m.id} className="flex items-center gap-2 rounded-lg bg-carbon px-2.5 py-2 text-xs">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: HEAT_COLORS[m.status] }} />
              <span className="flex-1 truncate font-medium">{m.common}</span>
              <span className="tnum text-steel">{m.effective}/{m.target} sets</span>
            </div>
          ))}</div>
        </Card>
      </div>
    );
  }

  const statusCounts = (['neglected', 'below', 'onTarget', 'above'] as HeatStatus[]).map((st) => ({ st, n: ms.stats.filter((m) => m.status === st).length }));
  const top = [...ms.stats].sort((a, b) => b.effective - a.effective)[0];
  const neglected = ms.stats.filter((m) => m.status === 'neglected');
  const planMuscles = planned.length;
  const covered = planned.filter((m) => m.effective >= m.target * 0.85).length;

  return (
    <div className="space-y-4">
      <PageHeader title="Muscle Intelligence" sub="Effective sets per muscle against your personal targets. Primary muscle sets count 1.0, secondary 0.5, stabiliser 0.25. Targets scale with your experience, goal and muscle size."
        action={<div className="flex gap-1">{[7, 30].map((d) => <button key={d} onClick={() => setRange(d as 7 | 30)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${range === d ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>{d === 7 ? '7 days' : '30 days'}</button>)}</div>} />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Plan muscles on target" value={`${covered}/${planMuscles}`} sub="Within 85% of target (last 7d)" tone={planMuscles > 0 && covered === planMuscles ? 'good' : covered < planMuscles / 2 ? 'warn' : undefined} />
        <Stat label="Neglected" value={`${statusCounts[0].n}`} sub="In your plan, little or no recent work" tone={statusCounts[0].n > 0 ? 'bad' : 'good'} />
        <Stat label="Most trained" value={top?.effective ? top.common : '—'} sub={top?.effective ? `${top.effective} effective sets (7d)` : 'No training recorded'} />
        <Stat label="Furthest below target" value={neglected.length ? neglected.sort((a, b) => a.effective / a.target - b.effective / b.target)[0].common : '—'} sub={neglected.length ? neglected[0].reason.slice(0, 60) : 'All plan muscles have recent work'} />
      </div>

      {sessionsEmpty(s.sessions) && <Empty title="No workout records yet" text="Muscle intelligence uses your saved workouts. Finish a workout and the table, heatmap and alerts fill with real data. Nothing here is estimated or made up." action={<Btn onClick={() => go('train')}>Start a workout</Btn>} />}

      {!sessionsEmpty(s.sessions) && (
        <Card>
          <SectionTitle>Training balance (7 days)</SectionTitle>
          <div className="mb-2 grid grid-cols-4 gap-1.5">
            {statusCounts.map(({ st, n }) => (
              <div key={st} className="rounded-lg bg-carbon px-2.5 py-2">
                <div className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: HEAT_COLORS[st] }} /><span className="text-[10px] font-semibold uppercase tracking-wide text-steel">{HEAT_STATUS_LABEL[st]}</span></div>
                <p className="tnum mt-0.5 text-lg font-bold">{n}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-steel">A muscle is marked <strong className="text-silver">neglected</strong> when it is in your plan and you did almost no effective work for it (zero sets, or under 60% of the previous period while well below target). High volume alone is not labelled overtraining. Check effort, soreness and recovery.</p>
        </Card>
      )}

      <Card>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <SectionTitle>{range === 7 ? 'This week' : 'Last 30 days'} by muscle</SectionTitle>
          <select className="rounded-lg border border-line bg-carbon px-2 py-1.5 text-[11px] text-silver" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="Sort muscles">
            <option value="status">Sort: status</option><option value="effective">Sort: effective sets</option><option value="volume">Sort: volume</option><option value="recovery">Sort: lowest recovery</option>
          </select>
        </div>
        <div className="mb-2 flex flex-wrap gap-1">{FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)} className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${filter === f.id ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>{f.label}</button>
        ))}</div>
        <div className="space-y-1.5">
          {rows.map((m) => (
            <button key={m.id} onClick={() => go('anatomy')} className="grid w-full grid-cols-[1fr_auto] items-center gap-2 rounded-xl bg-carbon px-3 py-2 text-left sm:grid-cols-[180px_1fr_auto]">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: HEAT_COLORS[m.status] }} />
                <div className="min-w-0"><p className="truncate text-xs font-semibold">{m.common}</p><p className="text-[10px] text-steel">{m.planned ? 'Planned' : 'Not in plan'} · {m.frequency} day(s) · rec. {m.recoveryPct}%</p></div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <ProgressBar value={m.effective} max={Math.max(m.target, 1)} color={HEAT_COLORS[m.status]} />
                <p className="mt-0.5 text-[10px] text-steel">{m.effective} / {m.target} effective sets · {m.volume.toLocaleString('en-IN')} kg{m.trendPct !== null ? ` · ${m.trendPct > 0 ? '+' : ''}${m.trendPct}% vs previous` : ''}</p>
              </div>
              <Badge tone={m.status === 'onTarget' ? 'good' : m.status === 'neglected' ? 'bad' : m.status === 'below' || m.status === 'above' ? 'warn' : 'neutral'}>{HEAT_STATUS_LABEL[m.status]}</Badge>
            </button>
          ))}
          {rows.length === 0 && <p className="text-xs text-steel">No muscles in this filter.</p>}
        </div>
        {heat.legend.length > 0 && (
          <div className="mt-3 border-t border-line/60 pt-2">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-steel">{range === 7 ? 'Weekly' : 'Monthly'} heatmap legend (3D model)</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1">{heat.legend.map((l, i) => <span key={i} className="flex items-center gap-1.5 text-[10px] text-steel"><span className="h-2 w-2 rounded-sm" style={{ background: l.color }} />{l.label}</span>)}</div>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2"><Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => go('anatomy')}>Open 3D heatmap</Btn><Btn variant="subtle" className="px-3 py-2 text-xs" onClick={() => go('coach')}>Apply a coach suggestion</Btn></div>
      </Card>
      {void targets}{void strength}
    </div>
  );
}

function sessionsEmpty(sessions: unknown[]) { return sessions.length === 0; }
