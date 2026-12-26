import { useMemo, useState } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Field, LineChart, Notice, PageHeader, SectionTitle, Stat, inputCls } from '../components/ui';
import { addDays, dayKey, recoveryScore } from '../lib/analytics';
import { saveRecovery, toast, useApp, hasFeature } from '../lib/store';

export default function RecoveryScreen({ go }: { go: Go }) {
  const s = useApp();
  const now = useMemo(() => new Date(), []);
  const today = dayKey(now);
  const existing = s.recovery.find((r) => r.date === today);
  const [date, setDate] = useState(today);
  const [sleepHours, setSleepHours] = useState(String(existing?.sleepHours ?? 7));
  const [sleepQuality, setSleepQuality] = useState(existing?.sleepQuality ?? 3);
  const [soreness, setSoreness] = useState(existing?.soreness ?? 3);
  const [fatigue, setFatigue] = useState(existing?.fatigue ?? 3);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const pro = hasFeature('recovery_trends');
  const logs = useMemo(() => [...s.recovery].sort((a, b) => b.date.localeCompare(a.date)), [s.recovery]);
  const latest = logs[0];
  const latestScore = latest ? recoveryScore(latest) : null;
  const scores = logs.filter((r) => r.date >= dayKey(addDays(now, -13)) && recoveryScore(r) !== null);
  const series = useMemo(() => {
    const out: { label: string; value: number | null }[] = [];
    for (let i = 13; i >= 0; i--) {
      const k = dayKey(addDays(now, -i));
      const r = s.recovery.find((x) => x.date === k);
      out.push({ label: k.slice(5), value: r ? recoveryScore(r) : null });
    }
    return out;
  }, [s.recovery, now]);
  const avg7 = scores.length ? Math.round(scores.slice(0, 7).reduce((t, r) => t + (recoveryScore(r) ?? 0), 0) / Math.min(7, scores.length)) : null;
  const avgSleep7 = (() => { const list = logs.slice(0, 7).map((r) => r.sleepHours).filter((x): x is number => typeof x === 'number'); return list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null; })();

  const submit = async () => {
    const hours = Number(sleepHours);
    if (!Number.isFinite(hours) || hours < 0 || hours > 16) { toast('Enter sleep between 0 and 16 hours.'); return; }
    setBusy(true);
    try {
      await saveRecovery({ date, sleepHours: hours, sleepQuality, soreness, fatigue, notes: notes.trim() || undefined });
      toast('Check-in saved. Recovery estimate updated.');
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not save the check-in.'); }
    finally { setBusy(false); }
  };

  const Slider = ({ label, value, set, min, max, low, high }: { label: string; value: number; set: (n: number) => void; min: number; max: number; low: string; high: string }) => (
    <Field label={`${label}: ${value}`}>
      <input type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} className="w-full accent-[#C8F04B]" />
      <span className="mt-0.5 flex justify-between text-[10px] text-steel"><span>{low}</span><span>{high}</span></span>
    </Field>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="Recovery Centre" sub="Log sleep, soreness and fatigue. STRIVE turns your own inputs into a simple recovery estimate and training adjustments." />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <SectionTitle>Daily check-in</SectionTitle>
          <div className="space-y-2.5">
            <Field label="Date"><input type="date" className={inputCls} value={date} max={today} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Sleep (hours)"><input type="number" inputMode="decimal" step="0.5" min="0" max="16" className={inputCls} value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} /></Field>
            <Slider label="Sleep quality" value={sleepQuality} set={setSleepQuality} min={1} max={5} low="Very poor" high="Excellent" />
            <Slider label="Muscle soreness" value={soreness} set={setSoreness} min={0} max={10} low="None" high="Severe" />
            <Slider label="Fatigue" value={fatigue} set={setFatigue} min={0} max={10} low="Fresh" high="Exhausted" />
            <Field label="Notes (optional)"><input className={inputCls} value={notes} maxLength={200} onChange={(e) => setNotes(e.target.value)} placeholder="Long walk, late night…" /></Field>
            <Btn className="w-full" onClick={() => void submit()} disabled={busy}>Save check-in</Btn>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Latest score" value={latestScore !== null ? `${latestScore}/100` : '—'} sub={latest ? latest.date : 'No check-in yet'} tone={latestScore !== null && latestScore >= 70 ? 'good' : latestScore !== null && latestScore < 45 ? 'bad' : undefined} />
            <Stat label="7-day average" value={avg7 !== null ? `${avg7}/100` : '—'} sub={`${scores.length} check-in(s)`} />
            <Stat label="Average sleep" value={avgSleep7 !== null ? `${avgSleep7} h` : '—'} sub="Last 7 check-ins" />
            <Stat label="Streak" value={`${logs.length}`} sub="Total check-ins" />
          </div>

          {!pro && (
            <Notice tone="info">
              <strong>STRIVE Pro:</strong> the 14-day recovery trend and detailed recovery history are part of Pro. Your latest score and today's training adjustments stay free. <button className="font-semibold text-lime underline" onClick={() => go('subscription')}>See Pro</button>
            </Notice>
          )}

          <Card>
            <SectionTitle action={!pro ? <Badge tone="pro">Pro</Badge> : undefined}>Recovery score, last 14 days</SectionTitle>
            {pro
              ? <LineChart points={series.map((p) => ({ label: p.label, value: p.value }))} unit="/100" yMin={0} yMax={100} ariaLabel="Recovery score for the last 14 days" />
              : <p className="text-xs leading-relaxed text-steel">Unlock the trend line with STRIVE Pro to see how sleep, soreness and fatigue change across two weeks.</p>}
            <p className="mt-2 text-[10px] leading-relaxed text-steel">The score is a simple average of your reported sleep length, sleep quality, soreness and fatigue. It is an estimate from your inputs, not a medical measurement.</p>
          </Card>

          <Card>
            <SectionTitle>Recent check-ins</SectionTitle>
            {logs.length === 0 ? <p className="text-xs text-steel">No check-ins yet. Log your first one to see your recovery estimate.</p> : (
              <div className="space-y-1.5">{logs.slice(0, pro ? 14 : 3).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                  <div><p className="font-semibold">{r.date}</p><p className="text-[10px] text-steel">Sleep {r.sleepHours ?? '—'} h · quality {r.sleepQuality ?? '—'}/5 · soreness {r.soreness ?? '—'}/10 · fatigue {r.fatigue ?? '—'}/10</p>{r.notes && <p className="text-[10px] text-steel">“{r.notes}”</p>}</div>
                  <span className="tnum shrink-0 font-bold text-lime">{recoveryScore(r) ?? '—'}</span>
                </div>
              ))}</div>
            )}
          </Card>
        </div>
      </div>

      <Notice tone="warn">High soreness or fatigue that does not improve after a rest day, sharp pain, pain in a joint, or trouble sleeping for weeks needs advice from a doctor or physiotherapist. STRIVE does not diagnose or treat any condition.</Notice>
      <div className="flex flex-wrap gap-2">
        <Btn variant="outline" onClick={() => go('coach')}>Get training advice</Btn>
        <Btn variant="subtle" onClick={() => go('academy')}>Read: Sleep and recovery</Btn>
      </div>
    </div>
  );
}
