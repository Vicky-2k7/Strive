import { useRef, useState } from 'react';
import type { Equipment, Profile } from '../types';
import { Btn, Card, Chip, Field, inputCls, Notice, SectionTitle } from '../components/ui';
import { EQUIPMENT_OPTIONS, EXPERIENCE_LABELS, EXPERIENCE_ORDER, GOALS, LIMITATIONS } from '../data/metadata';
import { cmToFeetIn, feetInToCm, generateProgram, kgToLb, lbToKg } from '../lib/fitness';
import { deleteAccount, exportData, importData, setState, signOut, useApp } from '../lib/store';

export default function ProfileScreen({ onPersonalize }: { onPersonalize: () => void }) {
  const s = useApp();
  const p = s.profile;
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!p) return null;
  const update = (patch: Partial<Profile>) => setState({ profile: { ...p, ...patch } });
  const toggle = <T,>(arr: T[], v: T): T[] => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const download = () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `strive-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Data exported as a JSON file.');
  };

  const onImport = async (file: File) => {
    const text = await file.text();
    const res = importData(text);
    setMsg(res.ok ? 'Data imported.' : res.error ?? 'Import failed.');
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-6 pt-3">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-bone">Profile</h1>
        <span className="rounded-full border border-line px-2.5 py-1 text-[10px] text-steel">{s.user?.kind === 'guest' ? 'Guest · saved on this device' : 'Local account · saved on this device'}</span>
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-steel">Signed in as</p>
            <p className="font-display text-xl font-bold uppercase text-bone">{s.user?.name ?? p.name}</p>
            {s.user?.email && <p className="text-xs text-steel">{s.user.email}</p>}
          </div>
          <Btn variant="outline" className="px-3 py-1.5 text-xs" onClick={() => setEditing((x) => !x)}>{editing ? 'Close' : 'Edit'}</Btn>
        </div>

        {editing ? (
          <div className="mt-3 space-y-3">
            <Field label="Name"><input className={inputCls} value={p.name} onChange={(e) => update({ name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Age"><input className={inputCls} type="number" min={13} max={100} value={p.age ?? ''} onChange={(e) => update({ age: e.target.value ? Number(e.target.value) : undefined })} /></Field>
              <Field label="Sex (for energy estimates)">
                <select className={inputCls} value={p.gender ?? ''} onChange={(e) => update({ gender: (e.target.value || undefined) as Profile['gender'] })}>
                  <option value="">Prefer not to say</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
                </select>
              </Field>
            </div>
            <Field label="Units">
              <div className="flex gap-2">
                <Chip active={p.units === 'metric'} onClick={() => update({ units: 'metric' })}>kg / cm</Chip>
                <Chip active={p.units === 'imperial'} onClick={() => update({ units: 'imperial' })}>lb / ft, in</Chip>
              </div>
            </Field>
            {p.units === 'metric' ? (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Height (cm)"><input className={inputCls} type="number" value={p.heightCm ?? ''} onChange={(e) => update({ heightCm: e.target.value ? Number(e.target.value) : undefined })} /></Field>
                <Field label="Weight (kg)"><input className={inputCls} type="number" value={p.weightKg ?? ''} onChange={(e) => update({ weightKg: e.target.value ? Number(e.target.value) : undefined })} /></Field>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <Field label="Height (ft)"><input className={inputCls} type="number" value={p.heightCm ? cmToFeetIn(p.heightCm).ft : ''} onChange={(e) => update({ heightCm: e.target.value ? feetInToCm(Number(e.target.value), p.heightCm ? cmToFeetIn(p.heightCm).inch : 0) : undefined })} /></Field>
                <Field label="(in)"><input className={inputCls} type="number" value={p.heightCm ? cmToFeetIn(p.heightCm).inch : ''} onChange={(e) => update({ heightCm: feetInToCm(p.heightCm ? cmToFeetIn(p.heightCm).ft : 0, Number(e.target.value)) })} /></Field>
                <Field label="Weight (lb)"><input className={inputCls} type="number" value={p.weightKg ? Math.round(kgToLb(p.weightKg) * 10) / 10 : ''} onChange={(e) => update({ weightKg: e.target.value ? lbToKg(Number(e.target.value)) : undefined })} /></Field>
              </div>
            )}
            <Field label="Anatomy model preference">
              <div className="flex gap-2">
                <Chip active={p.anatomyModel === 'male'} onClick={() => update({ anatomyModel: 'male' })}>Male anatomy</Chip>
                <Chip active={p.anatomyModel === 'female'} onClick={() => update({ anatomyModel: 'female' })}>Female anatomy</Chip>
              </div>
            </Field>
            <Field label="Explanation depth">
              <div className="flex gap-2">
                <Chip active={s.settings.depth === 'beginner'} onClick={() => setState({ settings: { ...s.settings, depth: 'beginner' } })}>Beginner</Chip>
                <Chip active={s.settings.depth === 'advanced'} onClick={() => setState({ settings: { ...s.settings, depth: 'advanced' } })}>Advanced</Chip>
              </div>
            </Field>
            <Btn className="w-full" onClick={() => { setEditing(false); setMsg('Profile saved.'); }}>Save changes</Btn>
          </div>
        ) : (
          <div className="mt-3 space-y-1 text-xs text-silver">
            <p>Goal: <span className="text-bone">{GOALS.find((g) => g.id === p.primaryGoal)?.label ?? p.primaryGoal}</span>{p.secondaryGoals.length > 0 ? ` · also ${p.secondaryGoals.map((g) => GOALS.find((x) => x.id === g)?.label).join(', ')}` : ''}</p>
            <p>Experience: <span className="text-bone">{EXPERIENCE_LABELS[p.experience]}</span></p>
            <p>Training week: <span className="text-bone">{p.daysPerWeek} days · {p.sessionMinutes} min · {p.preferredTime}</span></p>
            <p>Anatomy model: <span className="text-bone">{p.anatomyModel}</span> · Units: {p.units === 'metric' ? 'kg / cm' : 'lb / ft, in'}</p>
            <p>Limitations: <span className="text-bone">{p.limitations.length ? p.limitations.join(', ') : 'None reported'}</span></p>
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle>Training preferences</SectionTitle>
        <div className="space-y-3">
          <Field label="Primary goal">
            <select className={inputCls} value={p.primaryGoal} onChange={(e) => update({ primaryGoal: e.target.value })}>
              {GOALS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </Field>
          <Field label="Experience">
            <select className={inputCls} value={p.experience} onChange={(e) => update({ experience: e.target.value as Profile['experience'] })}>
              {EXPERIENCE_ORDER.map((x) => <option key={x} value={x}>{EXPERIENCE_LABELS[x]}</option>)}
            </select>
          </Field>
          <Field label={`Training days per week: ${p.daysPerWeek}`}>
            <input type="range" min={1} max={7} value={p.daysPerWeek} onChange={(e) => update({ daysPerWeek: Number(e.target.value) })} className="w-full accent-[#C8F04B]" />
          </Field>
          <Field label={`Session length: ${p.sessionMinutes} min`}>
            <input type="range" min={20} max={120} step={5} value={p.sessionMinutes} onChange={(e) => update({ sessionMinutes: Number(e.target.value) })} className="w-full accent-[#C8F04B]" />
          </Field>
          <Field label="Equipment available">
            <div className="flex flex-wrap gap-1.5">
              {EQUIPMENT_OPTIONS.map((eq) => (
                <Chip key={eq.id} active={p.equipment.includes(eq.id)} onClick={() => update({ equipment: toggle(p.equipment, eq.id as Equipment) })}>{eq.label}</Chip>
              ))}
            </div>
          </Field>
          <Field label="Injury or limitation flags" hint="Used only to flag related exercises and offer gentler options. STRIVE does not diagnose.">
            <div className="flex flex-wrap gap-1.5">
              {LIMITATIONS.map((l) => (
                <Chip key={l.id} active={p.limitations.includes(l.id)} onClick={() => update({ limitations: toggle(p.limitations, l.id) })}>{l.label}</Chip>
              ))}
            </div>
          </Field>
          <Btn className="w-full" onClick={() => {
            if (!s.program) { setState({ program: generateProgram(p) }); setMsg('Program generated with your new preferences.'); return; }
            const ok = window.confirm('Rebuild your program with these preferences? Your current program days will be replaced. Workout history is kept.');
            if (ok) { setState({ program: generateProgram(p) }); setMsg('Program rebuilt with your new preferences.'); }
          }}>Rebuild program from these preferences</Btn>
          <Btn variant="outline" className="w-full" onClick={onPersonalize}>Open full onboarding again</Btn>
        </div>
        {msg && <p className="mt-2 text-xs text-lime">{msg}</p>}
      </Card>

      <Card>
        <SectionTitle>Reminders & privacy</SectionTitle>
        <Field label="Reminder time" hint="Saved with your preferences. This build does not send reminders while the app is closed, because there is no server or push service yet.">
          <input type="time" className={inputCls} value={s.settings.reminderTime ?? ''} onChange={(e) => setState({ settings: { ...s.settings, reminderTime: e.target.value || null } })} />
        </Field>
        <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-carbon px-3 py-2.5">
          <span className="text-xs text-bone">Respect quiet hours (no alerts at night)</span>
          <button onClick={() => setState({ settings: { ...s.settings, quietHours: !s.settings.quietHours } })} className={`rounded-md px-3 py-1 text-xs font-semibold ${s.settings.quietHours ? 'bg-lime text-ink' : 'bg-charcoal text-silver'}`}>{s.settings.quietHours ? 'On' : 'Off'}</button>
        </div>
        <Notice>The app stores your data only on this device. Progress photos are not implemented in this build. There is no public sharing of your data.</Notice>
      </Card>

      <Card>
        <SectionTitle>STRIVE Pro</SectionTitle>
        <p className="text-xs leading-relaxed text-silver">STRIVE Pro is planned for advanced analytics and expanded programs. Payments are not active in this build, so nothing is locked, no card is requested, and no subscription is created. All current features are available to every user.</p>
      </Card>

      <Card>
        <SectionTitle>Your data</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <Btn variant="outline" className="flex-1" onClick={download}>Export data</Btn>
          <Btn variant="outline" className="flex-1" onClick={() => fileRef.current?.click()}>Import data</Btn>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImport(f); e.target.value = ''; }} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {s.user?.kind === 'account' && <Btn variant="outline" className="flex-1" onClick={() => { signOut(); }}>Sign out</Btn>}
          {s.user?.kind === 'guest' && <Btn variant="outline" className="flex-1" onClick={() => { signOut(); }}>Leave guest mode</Btn>}
          <Btn variant="danger" className="flex-1" onClick={() => setConfirmDelete((x) => !x)}>Delete my data</Btn>
        </div>
        {confirmDelete && (
          <div className="mt-2 rounded-lg border border-error/50 bg-error/10 p-3">
            <p className="text-xs leading-relaxed text-silver">This removes your profile, program, workout history, cardio, measurements, check-ins and local account from this browser. It cannot be undone. Export your data first if you want a copy.</p>
            <div className="mt-2 flex gap-2">
              <Btn variant="danger" className="flex-1" onClick={() => { void deleteAccount(); }}>Yes, delete everything</Btn>
              <Btn variant="outline" className="flex-1" onClick={() => setConfirmDelete(false)}>Cancel</Btn>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
