import { useEffect, useMemo, useState } from 'react';
import type { Go } from '../App';
import { Badge, Btn, Card, Empty, Field, Icon, LineChart, Notice, PageHeader, ProgressBar, SectionTitle, Stat, inputCls } from '../components/ui';
import { dayKey, weightTrend, calorieTarget } from '../lib/analytics';
import { formatWeight } from '../lib/fitness';
import { ApiError, deletePhoto, fetchPhotoData, hasFeature, logMeasurement, logWeight, toast, uploadPhoto, useApp } from '../lib/store';

async function fileToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 900; const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Could not read the image.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.78);
}

export default function PhysiqueScreen({ go }: { go: Go }) {
  const s = useApp();
  const pro = hasFeature('progress_photos');
  const units = s.profile?.units ?? 'metric';
  const now = new Date();
  const [date, setDate] = useState(dayKey(now));
  const [weight, setWeight] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState<30 | 90 | 3650>(90);
  const [mDate, setMDate] = useState(dayKey(now));
  const [m, setM] = useState<Record<string, string>>({});
  const [photoDate, setPhotoDate] = useState(dayKey(now));
  const [photoLabel, setPhotoLabel] = useState('');
  const [viewing, setViewing] = useState<Record<string, string>>({});
  const [viewId, setViewId] = useState<string | null>(null);
  const trend = useMemo(() => weightTrend(s.weights, s.profile, now), [s.weights, s.profile, now]);
  const calTarget = calorieTarget(s.profile);

  const shownSeries = useMemo(() => {
    const cutoff = dayKey(new Date(now.getTime() - range * 86400000));
    return trend.series.filter((p) => p.date >= cutoff).map((p) => ({ label: p.date.slice(5), value: p.weightKg }));
  }, [trend.series, range, now]);

  useEffect(() => {
    if (viewId && viewing[viewId] === undefined) {
      void fetchPhotoData(viewId).then((url) => setViewing((v) => ({ ...v, [viewId]: url }))).catch(() => toast('Could not load this private photo.'));
    }
  }, [viewId, viewing]);

  const submitWeight = async () => {
    const kg = Number(weight);
    if (!Number.isFinite(kg) || kg < 20 || kg > 400) { toast('Enter a body weight between 20 and 400 kg.'); return; }
    setBusy(true);
    try { await logWeight(date, kg, note || undefined); setWeight(''); setNote(''); toast('Body weight saved. Trend and nutrition advice updated.'); }
    catch (err) { toast(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save.'); }
    finally { setBusy(false); }
  };
  const submitMeasure = async () => {
    const parsed: Record<string, number | string> = {};
    for (const [k, v] of Object.entries(m)) if (v !== '' && Number.isFinite(Number(v))) parsed[k] = Number(v);
    if (Object.keys(parsed).length === 0) { toast('Enter at least one measurement in cm.'); return; }
    setBusy(true);
    try { await logMeasurement(mDate, parsed); setM({}); toast('Measurements saved privately.'); } catch (err) { toast(err instanceof Error ? err.message : 'Could not save.'); }
    finally { setBusy(false); }
  };
  const onPhoto = async (file: File | null) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { toast('Photo is too large. Use a photo under 8 MB.'); return; }
    setBusy(true);
    try { const dataUrl = await fileToDataUrl(file); await uploadPhoto(photoDate, dataUrl, photoLabel || undefined); setPhotoLabel(''); toast('Progress photo saved. It is private to your account.'); }
    catch (err) { toast(err instanceof ApiError || err instanceof Error ? err.message : 'Could not upload the photo.'); }
    finally { setBusy(false); }
  };

  const goal = s.profile?.primaryGoal;
  let advice: string | null = null;
  if (trend.weeklyRateKg !== null && calTarget) {
    if ((goal === 'muscle-gain' || goal === 'lean-bulk') && trend.weeklyRateKg < -0.1) advice = `Your weight is falling by ${Math.abs(trend.weeklyRateKg)} kg per week while your goal is ${goal.replace('-', ' ')}. Your estimated target is ${calTarget} kcal per day. Check that you eat enough protein (about ${Math.round((s.profile?.weightKg ?? 0) * 1.6)} g/day) before adding calories.`;
    else if ((goal === 'fat-loss' || goal === 'weight-loss') && trend.weeklyRateKg > 0.1 && trend.series.length >= 3) advice = `Your weight is rising by ${trend.weeklyRateKg} kg per week while your goal is fat loss. Review portion sizes and logged meals first. Your estimated target is ${calTarget} kcal per day.`;
    else if ((goal === 'fat-loss' || goal === 'weight-loss') && trend.weeklyRateKg < -0.9) advice = `You are losing about ${Math.abs(trend.weeklyRateKg)} kg per week. That is fast. A rate of 0.3–0.7 kg per week is easier to keep and protects muscle.`;
    else if (goal === 'fat-loss' || goal === 'weight-loss') advice = `Your trend is moving in the right direction for fat loss at ${Math.abs(trend.weeklyRateKg)} kg per week. Estimated target: ${calTarget} kcal per day.`;
    else if (goal === 'muscle-gain' || goal === 'lean-bulk') advice = `Your weight trend suits muscle gain at ${trend.weeklyRateKg > 0 ? '+' : ''}${trend.weeklyRateKg} kg per week. Estimated target: ${calTarget} kcal per day.`;
  }
  void go;

  return (
    <div className="space-y-4">
      <PageHeader title="Body & Physique" sub="Log daily body weight, track weekly and monthly trends, record optional measurements and keep private progress photos. Weight, measurements and photos are visible only to you." />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <SectionTitle>Log body weight</SectionTitle>
          <div className="space-y-2.5">
            <Field label="Date"><input type="date" className={inputCls} value={date} max={dayKey(now)} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label={`Weight (${units === 'imperial' ? 'kg, shown in lb on Home' : 'kg'})`}><input type="number" inputMode="decimal" step="0.1" min="20" max="400" className={inputCls} value={weight} onChange={(e) => setWeight(e.target.value)} placeholder={trend.latestKg ? `Last: ${trend.latestKg}` : 'e.g. 68.4'} /></Field>
            <Field label="Note (optional)"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} placeholder="Morning, after sleep…" /></Field>
            <Btn className="w-full" onClick={() => void submitWeight()} disabled={busy}>Save weight</Btn>
            <p className="text-[10px] text-steel">Log at the same time of day, ideally in the morning before food. Daily weight moves with water and food; look at the weekly average.</p>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Latest" value={formatWeight(trend.latestKg ?? undefined, units)} sub={trend.series.length ? `Last log ${trend.series[trend.series.length - 1].date}` : 'No logs yet'} />
            <Stat label="Weekly average" value={formatWeight(trend.weeklyAvgKg ?? undefined, units)} sub={trend.weeklyAvgPrevKg !== null ? `Last week ${formatWeight(trend.weeklyAvgPrevKg, units)}` : 'This week'} />
            <Stat label="Change" value={trend.changeKg !== null ? `${trend.changeKg > 0 ? '+' : ''}${trend.changeKg} kg` : '—'} sub={trend.weeklyRateKg !== null ? `${trend.weeklyRateKg > 0 ? '+' : ''}${trend.weeklyRateKg} kg/week` : 'Needs 5+ days of logs'} />
            <Stat label="To target" value={trend.toGoKg !== null ? `${trend.toGoKg > 0 ? '+' : ''}${trend.toGoKg} kg` : '—'} sub={trend.targetKg !== null ? `Target ${formatWeight(trend.targetKg, units)}` : 'Set a target in profile'} tone={trend.toGoKg !== null && Math.abs(trend.toGoKg) < 0.5 ? 'good' : undefined} />
          </div>
          {trend.targetKg !== null && trend.goalPct !== null && (
            <Card>
              <div className="mb-1 flex justify-between text-xs"><span className="text-steel">Goal progress (from first log toward target)</span><span className="tnum font-semibold">{trend.goalPct}%</span></div>
              <ProgressBar value={trend.goalPct} max={100} />
              {trend.projectionWeeks !== null && <p className="mt-1.5 text-[11px] text-steel">At the current rate, you would reach your target in about {trend.projectionWeeks} week(s). This is a straight-line estimate and will change.</p>}
            </Card>
          )}
          <Card>
            <div className="mb-1 flex items-center justify-between">
              <SectionTitle>Body weight history</SectionTitle>
              <div className="flex gap-1">{([[30, '30D'], [90, '90D'], [3650, 'All']] as [30 | 90 | 3650, string][]).map(([r, l]) => (
                <button key={r} onClick={() => setRange(r)} className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${range === r ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>{l}</button>
              ))}</div>
            </div>
            <LineChart points={shownSeries} unit="kg" color="#5F9A78" ariaLabel="Body weight history" />
            <p className="mt-2 mb-1 text-[11px] font-semibold uppercase tracking-wide text-steel">Weekly averages (last 8 weeks)</p>
            <div className="flex items-end gap-1.5" style={{ height: 90 }}>
              {trend.weeklySeries.map((w) => {
                const vals = trend.weeklySeries.map((x) => x.avgKg).filter((x): x is number => x !== null);
                const lo = vals.length ? Math.min(...vals) - 0.5 : 0; const hi = vals.length ? Math.max(...vals) + 0.5 : 1;
                const h = w.avgKg === null ? 2 : Math.max(6, ((w.avgKg - lo) / Math.max(0.1, hi - lo)) * 62);
                return (
                  <div key={w.label} className="flex flex-1 flex-col items-center gap-1" title={w.avgKg === null ? 'No logs' : `${w.avgKg} kg`}>
                    <span className="tnum text-[9px] text-steel">{w.avgKg !== null ? w.avgKg.toFixed(1) : ''}</span>
                    <div className="w-full max-w-[30px] rounded-t bg-accent" style={{ height: h, opacity: w.avgKg === null ? 0.25 : 1 }} />
                    <span className="text-[9px] text-steel">{w.label}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      {advice && <Notice tone="info"><strong>Nutrition adjustment:</strong> {advice}</Notice>}
      <Notice tone="warn">Body weight changes reflect food, water and glycogen, not only fat or muscle. Photos and tape measurements cannot give clinically accurate body-fat or muscle-mass values. STRIVE does not estimate body-fat percentage from them.</Notice>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle>Body measurements (optional, cm)</SectionTitle>
          <div className="mb-2"><Field label="Date"><input type="date" className={inputCls} value={mDate} max={dayKey(now)} onChange={(e) => setMDate(e.target.value)} /></Field></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {([['chest', 'Chest'], ['waist', 'Waist'], ['hips', 'Hips'], ['shoulders', 'Shoulders'], ['arm', 'Arm'], ['thigh', 'Thigh'], ['calf', 'Calf']] as const).map(([k, label]) => (
              <label key={k} className="block"><span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-steel">{label}</span><input type="number" inputMode="decimal" step="0.1" min="10" max="250" className={inputCls} value={m[k] ?? ''} onChange={(e) => setM((cur) => ({ ...cur, [k]: e.target.value }))} /></label>
            ))}
          </div>
          <Btn className="mt-3 w-full" onClick={() => void submitMeasure()} disabled={busy}>Save measurements</Btn>
          {s.measurements.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead><tr className="text-steel"><th className="py-1 pr-2">Date</th><th className="pr-2">Chest</th><th className="pr-2">Waist</th><th className="pr-2">Hips</th><th className="pr-2">Arm</th><th className="pr-2">Thigh</th><th>Shoulder</th></tr></thead>
                <tbody>{s.measurements.slice(0, 8).map((row) => (
                  <tr key={row.id} className="border-t border-line/50"><td className="py-1 pr-2 text-silver">{row.date}</td><td className="pr-2">{row.chest ?? '—'}</td><td className="pr-2">{row.waist ?? '—'}</td><td className="pr-2">{row.hips ?? '—'}</td><td className="pr-2">{row.arm ?? '—'}</td><td className="pr-2">{row.thigh ?? '—'}</td><td>{row.shoulders ?? '—'}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle action={!pro ? <Badge tone="pro">Pro</Badge> : undefined}>Progress photos (private)</SectionTitle>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Date"><input type="date" className={inputCls} value={photoDate} max={dayKey(now)} onChange={(e) => setPhotoDate(e.target.value)} /></Field>
            <Field label="Label (optional)"><input className={inputCls} value={photoLabel} onChange={(e) => setPhotoLabel(e.target.value.slice(0, 40))} placeholder="Front relaxed, morning" /></Field>
          </div>
          <label className={`mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line px-3 py-3 text-xs font-semibold text-silver hover:border-accent ${!pro ? 'opacity-60' : ''}`}>
            <Icon name="camera" size={16} /> {pro ? 'Choose a photo to upload' : 'Photo uploads are part of STRIVE Pro'}
            <input type="file" accept="image/*" className="hidden" disabled={!pro || busy} onChange={(e) => { void onPhoto(e.target.files?.[0] ?? null); e.target.value = ''; }} aria-label="Upload progress photo" />
          </label>
          {s.photos.length === 0 ? <p className="mt-2 text-[11px] text-steel">No photos yet. Photos are stored privately and are never shared with friends or included in public data.</p> : (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[...s.photos].sort((a, b) => b.date.localeCompare(a.date)).map((ph) => (
                <button key={ph.id} onClick={() => setViewId(ph.id)} className="rounded-lg border border-line bg-carbon p-1.5 text-left">
                  <div className="flex h-16 items-center justify-center rounded bg-charcoal text-steel"><Icon name="camera" size={18} /></div>
                  <p className="mt-1 text-[10px] font-semibold text-silver">{ph.date}</p>
                  <p className="truncate text-[9px] text-steel">{ph.label ?? ph.mime}</p>
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-[10px] leading-relaxed text-steel">Stored encrypted-in-transit on your account and served only to you after a login check. Use the compare view: open two photos with the same pose and light for a fair date comparison.</p>
        </Card>
      </div>

      {viewId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Progress photo">
          <button className="absolute inset-0" aria-label="Close photo" onClick={() => setViewId(null)} />
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-graphite p-4">
            {(() => { const ph = s.photos.find((p) => p.id === viewId); return ph ? (
              <>
                <div className="flex items-center justify-between"><p className="font-semibold">{ph.date} {ph.label ? `· ${ph.label}` : ''}</p><button aria-label="Close photo" onClick={() => setViewId(null)} className="text-steel"><Icon name="x" size={18} /></button></div>
                <div className="mt-2">{viewing[viewId] ? <img src={viewing[viewId]} alt={`Progress photo ${ph.date}`} className="w-full rounded-xl" /> : <div className="skeleton h-64 w-full" />}</div>
                <div className="mt-3 flex justify-between"><span className="text-[10px] text-steel">Private. Only you can open this photo.</span><Btn variant="danger" className="px-3 py-1.5 text-xs" onClick={() => { if (window.confirm('Delete this photo permanently?')) void deletePhoto(ph.id).then(() => setViewId(null)); }}>Delete photo</Btn></div>
              </>
            ) : null; })()}
          </div>
        </div>
      )}
    </div>
  );
}
