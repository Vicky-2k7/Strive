import { useMemo, useState } from 'react';
import { Btn, Card, Empty, Field, inputCls, SectionTitle, Stat } from '../components/ui';
import { EXERCISE_BY_ID, expandMuscle } from '../data/metadata';
import { REGION_LABELS } from '../data/muscles';
import { REGIONS } from '../data/muscles';
import { calcMetrics, formatWeight, kgToLb, lbToKg, sessionVolume, weekStart } from '../lib/fitness';
import { setState, uid, useApp } from '../lib/store';

export default function ProgressScreen() {
  const s = useApp();
  const p = s.profile;
  const units = p?.units ?? 'metric';
  const [monthOffset, setMonthOffset] = useState(0);
  const [range, setRange] = useState<7 | 30>(7);
  const [showMeasureForm, setShowMeasureForm] = useState(false);

  const now = new Date();
  const ws = weekStart(now);
  const finished = s.history.filter((h) => h.finishedAt);
  const weekFinished = finished.filter((h) => new Date(h.startedAt) >= ws);

  // Consistency over last 4 weeks: completed / planned (rest days excluded)
  const consistency = useMemo(() => {
    if (!p) return { done: 0, planned: 0, pct: 0 };
    let done = 0;
    for (let w = 0; w < 4; w++) {
      const start = new Date(ws); start.setDate(start.getDate() - w * 7);
      const end = new Date(start); end.setDate(end.getDate() + 7);
      done += finished.filter((h) => { const d = new Date(h.startedAt); return d >= start && d < end; }).length;
    }
    const planned = p.daysPerWeek * 4;
    return { done, planned, pct: planned > 0 ? Math.round((done / planned) * 100) : 0 };
  }, [finished, p, ws]);

  const totalVolume = finished.reduce((t, h) => t + sessionVolume(h.exercises), 0);
  const totalMinutes = finished.reduce((t, h) => t + Math.max(0, (new Date(h.finishedAt!).getTime() - new Date(h.startedAt).getTime()) / 60000), 0);
  const cardioMinutes = s.cardio.reduce((t, c) => t + c.minutes, 0);
  const cardioKm = s.cardio.reduce((t, c) => t + (c.distanceKm ?? 0), 0);

  // Personal records by estimated 1RM
  const prs = useMemo(() => {
    const map: Record<string, { kg: number; reps: number; date: string }> = {};
    for (const h of finished) {
      for (const e of h.exercises) {
        for (const set of e.sets) {
          if (!set.done || set.weightKg <= 0 || set.reps <= 0) continue;
          const est = set.weightKg * (1 + set.reps / 30);
          if (!map[e.exerciseId] || est > map[e.exerciseId].kg * (1 + map[e.exerciseId].reps / 30)) {
            map[e.exerciseId] = { kg: set.weightKg, reps: set.reps, date: h.startedAt };
          }
        }
      }
    }
    return Object.entries(map).sort((a, b) => (b[1].kg * (1 + b[1].reps / 30)) - (a[1].kg * (1 + a[1].reps / 30))).slice(0, 12);
  }, [finished]);

  // Muscle distribution
  const dist = useMemo(() => {
    const since = new Date(); since.setDate(since.getDate() - range);
    const byMuscle: Record<string, number> = {};
    for (const h of finished) {
      if (new Date(h.startedAt) < since) continue;
      for (const e of h.exercises) {
        const def = EXERCISE_BY_ID[e.exerciseId];
        const sets = e.sets.filter((x) => x.done).length;
        if (!def || sets === 0) continue;
        def.primary.forEach((m) => expandMuscle(m).forEach((id) => { byMuscle[id] = (byMuscle[id] ?? 0) + sets; }));
        def.secondary.forEach((m) => expandMuscle(m).forEach((id) => { byMuscle[id] = (byMuscle[id] ?? 0) + sets * 0.5; }));
      }
    }
    const byRegion: Record<string, number> = {};
    // muscle -> region lookup
    const regionOf: Record<string, string> = {};
    MUSCLE_REGION_LOOKUP.forEach(([id, r]) => { regionOf[id] = r; });
    Object.entries(byMuscle).forEach(([id, v]) => { const r = regionOf[id] ?? 'other'; byRegion[r] = (byRegion[r] ?? 0) + v; });
    return { byRegion, byMuscle, max: Math.max(1, ...Object.values(byRegion)) };
  }, [finished, range]);

  // Calendar
  const cal = useMemo(() => {
    const base = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const first = (base.getDay() + 6) % 7;
    const daysInMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const cells: { day: number | null; status: 'done' | 'planned' | 'rest' | 'missed' | 'none' | 'today'; label?: string }[] = [];
    for (let i = 0; i < first; i++) cells.push({ day: null, status: 'none' });
    const today = new Date();
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(base.getFullYear(), base.getMonth(), d);
      const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const done = finished.find((h) => localISO(new Date(h.startedAt)) === iso);
      const idx = (date.getDay() + 6) % 7;
      const isRest = s.program?.restDays.includes(idx) ?? false;
      let status: 'done' | 'planned' | 'rest' | 'missed' | 'none' | 'today' = 'none';
      if (done) status = 'done';
      else if (isRest) status = 'rest';
      else if (s.program && date < today && date >= new Date(new Date(s.program.createdAt).setHours(0, 0, 0, 0))) status = 'missed';
      else if (s.program && date >= today) status = 'planned';
      if (date.toDateString() === today.toDateString()) status = done ? 'done' : status === 'rest' ? 'rest' : 'today';
      cells.push({ day: d, status, label: done?.name });
    }
    return { base, cells };
  }, [monthOffset, finished, s.program, now]);

  const metrics = p ? calcMetrics(p) : null;
  const sortedMeas = [...s.measurements].sort((a, b) => a.date.localeCompare(b.date));
  const weightSeries = sortedMeas.filter((m) => m.weightKg !== undefined);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-6 pt-3">
      <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-bone">Progress</h1>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Workouts completed" value={`${finished.length}`} sub="All recorded sessions" />
        <Stat label="This week" value={`${weekFinished.length}/${p?.daysPerWeek ?? '—'}`} sub="Completed / planned" />
        <Stat label="Consistency (4 weeks)" value={`${consistency.pct}%`} sub={`${consistency.done} of ${consistency.planned} planned sessions`} />
        <Stat label="Total training volume" value={`${(totalVolume / 1000).toFixed(1)} t`} sub="Weight × reps for completed sets" />
        <Stat label="Training time" value={`${Math.round(totalMinutes)} min`} sub="Recorded workout time" />
        <Stat label="Cardio" value={`${cardioMinutes} min`} sub={cardioKm > 0 ? `${cardioKm.toFixed(1)} km recorded` : 'Treadmill, cycling, outdoor'} />
      </div>

      {finished.length === 0 && <Empty title="No statistics yet" text="STRIVE only shows real data from your workouts. Complete a session and your progress will appear here." />}

      <Card>
        <SectionTitle>Calendar</SectionTitle>
        <div className="mb-2 flex items-center justify-between">
          <button className="rounded-md bg-charcoal px-2.5 py-1 text-xs text-silver" onClick={() => setMonthOffset((m) => m - 1)}>←</button>
          <p className="text-sm font-semibold text-bone">{cal.base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
          <button className="rounded-md bg-charcoal px-2.5 py-1 text-xs text-silver" onClick={() => setMonthOffset((m) => m + 1)}>→</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="text-[10px] text-steel">{d}</span>)}
          {cal.cells.map((c, i) => (
            <div key={i} title={c.label} className={`flex h-9 items-center justify-center rounded-md text-[11px] ${cellCls(c.status)}`}>
              {c.day ?? ''}
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-steel">
          <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-lime" />Completed</span>
          <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-lime/30" />Planned</span>
          <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-charcoal" />Rest</span>
          <span><i className="mr-1 inline-block h-2 w-2 rounded-sm border border-error" />Missed planned day</span>
        </div>
      </Card>

      <Card>
        <SectionTitle action={
          <div className="flex gap-1">
            <button className={`rounded-md px-2 py-1 text-[10px] ${range === 7 ? 'bg-lime text-ink' : 'bg-charcoal text-silver'}`} onClick={() => setRange(7)}>7 days</button>
            <button className={`rounded-md px-2 py-1 text-[10px] ${range === 30 ? 'bg-lime text-ink' : 'bg-charcoal text-silver'}`} onClick={() => setRange(30)}>30 days</button>
          </div>
        }>Muscles trained</SectionTitle>
        <div className="space-y-1.5">
          {REGIONS.map((r) => {
            const v = dist.byRegion[r] ?? 0;
            return (
              <div key={r} className="flex items-center gap-2">
                <span className="w-28 shrink-0 truncate text-[11px] text-silver">{REGION_LABELS[r].replace('&', '/')}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-carbon">
                  <div className="h-full rounded-full bg-lime" style={{ width: `${(v / dist.max) * 100}%` }} />
                </div>
                <span className="tnum w-7 text-right text-[10px] text-steel">{Math.round(v)}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-steel">Bars show completed sets linked to each muscle group. Main muscles count as 1 set and secondary muscles as 0.5 set. This is an estimate from your workout log. It does not measure actual recovery or muscle growth.</p>
      </Card>

      <Card>
        <SectionTitle action={<Btn variant="outline" className="px-2.5 py-1.5 text-[11px]" onClick={() => setShowMeasureForm((x) => !x)}>{showMeasureForm ? 'Close' : '+ Add'}</Btn>}>Body measurements</SectionTitle>
        {p && (
          <div className="mb-3 grid grid-cols-2 gap-2">
            <Stat label="Weight" value={formatWeight(p.weightKg, units)} />
            <Stat label="Maintenance estimate" value={metrics?.tdee ? `${metrics.tdee} kcal` : '—'} sub={metrics?.missing.length ? 'Add age, sex, height and weight for estimates' : 'General estimate only'} />
          </div>
        )}
        {showMeasureForm && <MeasureForm onSaved={() => setShowMeasureForm(false)} />}
        {weightSeries.length >= 2 && <Sparkline values={weightSeries.map((m) => m.weightKg!)} labels={weightSeries.map((m) => new Date(m.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))} convert={(v) => units === 'metric' ? v : kgToLb(v)} unit={units === 'metric' ? 'kg' : 'lb'} />}
        {sortedMeas.length === 0 ? (
          <p className="text-xs text-steel">No measurements recorded. Measure at the same time of day, with the same tape tension, and note the date. This makes changes easier to compare.</p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {[...sortedMeas].reverse().slice(0, 8).map((m) => (
              <div key={m.id} className="rounded-lg border border-line bg-carbon px-3 py-2">
                <p className="text-[10px] text-steel">{new Date(m.date).toLocaleDateString()}</p>
                <p className="mt-0.5 text-[11px] text-silver">
                  {m.weightKg !== undefined && <>Weight {formatWeight(m.weightKg, units)} </>}
                  {m.chest !== undefined && <>· Chest {m.chest} cm </>}
                  {m.waist !== undefined && <>· Waist {m.waist} cm </>}
                  {m.hips !== undefined && <>· Hips {m.hips} cm </>}
                  {m.arm !== undefined && <>· Arm {m.arm} cm </>}
                  {m.thigh !== undefined && <>· Thigh {m.thigh} cm </>}
                  {m.calf !== undefined && <>· Calf {m.calf} cm </>}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle>Personal records</SectionTitle>
        {prs.length === 0 ? (
          <p className="text-xs text-steel">Add the weight you used in a set and STRIVE will track your best lifts. Records use an estimate from weight and reps, not a tested one-rep max.</p>
        ) : (
          <div className="space-y-1.5">
            {prs.map(([id, pr]) => (
              <div key={id} className="flex items-center justify-between rounded-lg border border-line bg-carbon px-3 py-2 text-xs">
                <span className="text-bone">{EXERCISE_BY_ID[id]?.name ?? id}</span>
                <span className="tnum text-lime">{formatWeight(pr.kg, units)} × {pr.reps}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {(s.checkins.length > 0 || s.skips.length > 0) && (
        <Card>
          <SectionTitle>Recovery & discipline</SectionTitle>
          {s.checkins.length > 0 && (
            <p className="text-xs text-silver">Last check-in: energy {s.checkins[0].energy}/5, motivation {s.checkins[0].motivation}/5{s.checkins[0].discomfort ? ', discomfort reported' : ''}.</p>
          )}
          {s.checkins.length >= 3 && (
            <p className="mt-1 text-xs text-silver">Average energy over last {Math.min(7, s.checkins.length)} check-ins: {(s.checkins.slice(0, 7).reduce((t, c) => t + c.energy, 0) / Math.min(7, s.checkins.length)).toFixed(1)}/5.</p>
          )}
          {s.skips.length > 0 && (
            <div className="mt-2">
              <p className="text-[11px] font-semibold text-bone">Recent skipped workouts</p>
              <p className="mt-0.5 text-[11px] text-steel">{mostCommon(s.skips.map((x) => x.reason))} is your most common reason ({s.skips.length} skipped).</p>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

const MUSCLE_REGION_LOOKUP: [string, string][] = [
  ['sternocleidomastoid', 'head-neck'], ['splenius_capitis', 'head-neck'], ['levator_scapulae', 'head-neck'], ['scalenes', 'head-neck'],
  ['pectoralis_major', 'chest'], ['pectoralis_minor', 'chest'], ['serratus_anterior', 'chest'],
  ['trapezius', 'back'], ['latissimus_dorsi', 'back'], ['rhomboid_major', 'back'], ['rhomboid_minor', 'back'], ['teres_major', 'back'], ['erector_spinae', 'back'],
  ['infraspinatus', 'shoulders'], ['supraspinatus', 'shoulders'], ['teres_minor', 'shoulders'], ['subscapularis', 'shoulders'], ['deltoid_anterior', 'shoulders'], ['deltoid_lateral', 'shoulders'], ['deltoid_posterior', 'shoulders'],
  ['biceps_brachii', 'upper-arms'], ['brachialis', 'upper-arms'], ['coracobrachialis', 'upper-arms'], ['triceps_brachii', 'upper-arms'], ['anconeus', 'upper-arms'],
  ['brachioradialis', 'forearms'], ['forearm_flexors', 'forearms'], ['forearm_extensors', 'forearms'], ['pronator_teres', 'forearms'],
  ['rectus_abdominis', 'core'], ['external_oblique', 'core'], ['internal_oblique', 'core'], ['transversus_abdominis', 'core'], ['quadratus_lumborum', 'core'],
  ['gluteus_maximus', 'hips-glutes'], ['gluteus_medius', 'hips-glutes'], ['gluteus_minimus', 'hips-glutes'], ['tensor_fasciae_latae', 'hips-glutes'], ['iliopsoas', 'hips-glutes'], ['piriformis', 'hips-glutes'], ['hip_adductors', 'hips-glutes'],
  ['rectus_femoris', 'quadriceps'], ['vastus_lateralis', 'quadriceps'], ['vastus_medialis', 'quadriceps'], ['vastus_intermedius', 'quadriceps'],
  ['biceps_femoris', 'hamstrings'], ['semitendinosus', 'hamstrings'], ['semimembranosus', 'hamstrings'],
  ['gastrocnemius_medial', 'lower-legs'], ['gastrocnemius_lateral', 'lower-legs'], ['soleus', 'lower-legs'], ['tibialis_anterior', 'lower-legs'], ['fibularis_longus', 'lower-legs'], ['fibularis_brevis', 'lower-legs'], ['tibialis_posterior', 'lower-legs'],
];

function cellCls(status: string) {
  switch (status) {
    case 'done': return 'bg-lime text-ink font-bold';
    case 'planned': return 'bg-lime/25 text-bone';
    case 'rest': return 'bg-charcoal text-steel';
    case 'missed': return 'border border-error/60 text-error';
    case 'today': return 'border border-lime text-bone';
    default: return 'text-steel';
  }
}

function localISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function mostCommon(arr: string[]) {
  const c: Record<string, number> = {};
  arr.forEach((x) => { c[x] = (c[x] ?? 0) + 1; });
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]?.replace(/-/g, ' ') ?? 'Time';
}

function Sparkline({ values, labels, convert, unit }: { values: number[]; labels: string[]; convert: (v: number) => number; unit: string }) {
  const w = 300, h = 80, pad = 10;
  const vals = values.map(convert);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = Math.max(0.1, max - min);
  const pts = vals.map((v, i) => `${pad + (i / Math.max(1, vals.length - 1)) * (w - 2 * pad)},${h - pad - ((v - min) / span) * (h - 2 * pad)}`).join(' ');
  return (
    <div className="mb-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full" role="img" aria-label={`Weight trend from ${vals[0].toFixed(1)} to ${vals[vals.length - 1].toFixed(1)} ${unit}`}>
        <polyline fill="none" stroke="#C8F04B" strokeWidth="2" points={pts} />
        {vals.map((v, i) => <circle key={i} cx={pad + (i / Math.max(1, vals.length - 1)) * (w - 2 * pad)} cy={h - pad - ((v - min) / span) * (h - 2 * pad)} r="2.5" fill="#C8F04B" />)}
      </svg>
      <div className="flex justify-between text-[10px] text-steel"><span>{labels[0]}: {vals[0].toFixed(1)} {unit}</span><span>{labels[labels.length - 1]}: {vals[vals.length - 1].toFixed(1)} {unit}</span></div>
    </div>
  );
}

function MeasureForm({ onSaved }: { onSaved: () => void }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [weight, setWeight] = useState('');
  const [chest, setChest] = useState('');
  const [waist, setWaist] = useState('');
  const [hips, setHips] = useState('');
  const [arm, setArm] = useState('');
  const [thigh, setThigh] = useState('');
  const [calf, setCalf] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
  const save = () => {
    const vals = [weight, chest, waist, hips, arm, thigh, calf].map(num);
    if (vals.some((v) => v !== undefined && (isNaN(v) || v <= 0 || v > 500))) { setErr('Enter positive numbers only. Check the values.'); return; }
    if (vals.every((v) => v === undefined)) { setErr('Enter at least one measurement.'); return; }
    const item = { id: uid('meas'), date: new Date(date + 'T12:00:00').toISOString(), weightKg: vals[0], chest: vals[1], waist: vals[2], hips: vals[3], arm: vals[4], thigh: vals[5], calf: vals[6] };
    setState((st) => ({ measurements: [item, ...st.measurements] }));
    onSaved();
  };
  return (
    <div className="mb-3 space-y-2 rounded-lg border border-line bg-carbon p-3">
      <Field label="Date"><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Weight (kg)"><input className={inputCls} type="number" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field>
        <Field label="Chest (cm)"><input className={inputCls} type="number" inputMode="decimal" value={chest} onChange={(e) => setChest(e.target.value)} /></Field>
        <Field label="Waist (cm)"><input className={inputCls} type="number" inputMode="decimal" value={waist} onChange={(e) => setWaist(e.target.value)} /></Field>
        <Field label="Hips (cm)"><input className={inputCls} type="number" inputMode="decimal" value={hips} onChange={(e) => setHips(e.target.value)} /></Field>
        <Field label="Upper arm (cm)"><input className={inputCls} type="number" inputMode="decimal" value={arm} onChange={(e) => setArm(e.target.value)} /></Field>
        <Field label="Thigh (cm)"><input className={inputCls} type="number" inputMode="decimal" value={thigh} onChange={(e) => setThigh(e.target.value)} /></Field>
        <Field label="Calf (cm)"><input className={inputCls} type="number" inputMode="decimal" value={calf} onChange={(e) => setCalf(e.target.value)} /></Field>
      </div>
      {err && <p className="text-xs text-error">{err}</p>}
      <p className="text-[10px] leading-relaxed text-steel">Measure in the morning where possible, after using the toilet and before eating. Use a soft tape, keep it level and do not pull it tight. All values are optional.</p>
      <Btn className="w-full" onClick={save}>Save measurement</Btn>
    </div>
  );
}
