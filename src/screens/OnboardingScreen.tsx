import { useMemo } from 'react';
import type { Equipment, Experience, Profile } from '../types';
import { Btn, Chip, Field, inputCls, Notice, SectionTitle, Stat } from '../components/ui';
import {
  EQUIPMENT_OPTIONS, EXPERIENCE_LABELS, EXPERIENCE_ORDER, GOALS, LIMITATIONS, SKIP_REASONS,
} from '../data/metadata';
import { calcMetrics, cmToFeetIn, feetInToCm, generateProgram, kgToLb, lbToKg } from '../lib/fitness';
import { emptyProfile, setState, useApp } from '../lib/store';

const STEP_TITLES = [
  'About you', 'Experience', 'Your goal', 'Where you train', 'Your week', 'Injuries & limits', 'Discipline profile', 'Your STRIVE profile',
];

export default function OnboardingScreen({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const state = useApp();
  const p: Profile = state.profile ?? emptyProfile();
  const step = Math.min(7, state.onboardStep);

  const update = (patch: Partial<Profile>) => setState({ profile: { ...p, ...patch } });
  const go = (n: number) => setState({ onboardStep: Math.max(0, Math.min(7, n)), profile: p });

  const toggleArr = <T,>(arr: T[], v: T): T[] => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const metrics = useMemo(() => calcMetrics(p), [p]);

  const finish = () => {
    const profile: Profile = { ...p, name: p.name.trim() || state.user?.name || 'Athlete' };
    setState({ profile, onboardDone: true, onboardStep: 0, program: generateProgram(profile) });
    onDone();
  };

  const skipStep = () => {
    // Fill sensible defaults for the current step.
    if (step === 0) update({ name: p.name || 'Athlete' });
    if (step === 1) update({ experience: p.experience ?? 'never' });
    if (step === 2) update({ primaryGoal: p.primaryGoal || 'muscle-gain' });
    if (step === 3 && p.equipment.length === 0) update({ equipment: ['bodyweight'] });
    go(step + 1);
  };

  const expDetails: Record<Experience, string> = {
    never: 'You will see simple explanations, easier exercises and fewer sets.',
    under6m: 'You will get beginner-friendly cues and a steady progression.',
    '6to12m': 'You know the basics. You will get more exercise variety and volume.',
    '1to2y': 'You can handle more volume and more technical lifts.',
    '2to5y': 'You will get stronger setup cues and advanced options.',
    '5plus': 'You will get deeper details and advanced variations.',
  };

  return (
    <div className="safe-top mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-28 pt-4">
      <div className="mb-3 flex items-center">
        <img src="/strive-logo.webp" alt="STRIVE" className="h-12 w-12 rounded-md object-cover" />
        <p className="ml-3 font-display text-sm font-bold uppercase tracking-widest text-bone">No More Excuses.</p>
      </div>
      <div className="mb-4 flex items-center justify-between">
        <button className="text-xs text-steel" onClick={() => (step > 0 ? go(step - 1) : onCancel?.())}>← Back</button>
        <span className="text-[11px] uppercase tracking-wider text-steel">Step {step + 1} of 8</span>
        <button className="text-xs text-steel underline" onClick={skipStep}>Skip this step</button>
      </div>
      <div className="mb-5 h-1 w-full overflow-hidden rounded-full bg-graphite">
        <div className="h-full rounded-full bg-lime transition-all" style={{ width: `${((step + 1) / 8) * 100}%` }} />
      </div>
      <h1 className="font-display text-3xl font-bold uppercase tracking-wide text-bone">{STEP_TITLES[step]}</h1>

      <div className="mt-4 flex-1 space-y-4">
        {step === 0 && (
          <>
            <Field label="Name"><input className={inputCls} value={p.name} onChange={(e) => update({ name: e.target.value })} placeholder="What should STRIVE call you?" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Age (optional)"><input className={inputCls} type="number" inputMode="numeric" min={13} max={100} value={p.age ?? ''} onChange={(e) => update({ age: e.target.value ? Number(e.target.value) : undefined })} /></Field>
              <Field label="Units">
                <select className={inputCls} value={p.units} onChange={(e) => update({ units: e.target.value as Profile['units'] })}>
                  <option value="metric">kg / cm</option>
                  <option value="imperial">lb / ft, in</option>
                </select>
              </Field>
            </div>
            <Field label="Sex (used for energy estimates only)">
              <div className="flex flex-wrap gap-2">
                {(['male', 'female', 'other'] as const).map((g) => (
                  <Chip key={g} active={p.gender === g} onClick={() => update({ gender: p.gender === g ? undefined : g })}>{g[0].toUpperCase() + g.slice(1)}</Chip>
                ))}
                <Chip active={p.gender === undefined} onClick={() => update({ gender: undefined })}>Prefer not to say</Chip>
              </div>
            </Field>
            <Field label="Anatomy model" hint="This only changes the 3D anatomy model. It does not have to match your sex.">
              <div className="flex gap-2">
                <Chip active={p.anatomyModel === 'male'} onClick={() => update({ anatomyModel: 'male' })}>Male anatomy</Chip>
                <Chip active={p.anatomyModel === 'female'} onClick={() => update({ anatomyModel: 'female' })}>Female anatomy</Chip>
              </div>
            </Field>
            {p.units === 'metric' ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Height (cm)"><input className={inputCls} type="number" inputMode="decimal" value={p.heightCm ?? ''} onChange={(e) => update({ heightCm: e.target.value ? Number(e.target.value) : undefined })} /></Field>
                <Field label="Weight (kg)"><input className={inputCls} type="number" inputMode="decimal" value={p.weightKg ?? ''} onChange={(e) => update({ weightKg: e.target.value ? Number(e.target.value) : undefined })} /></Field>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <HeightImperial cm={p.heightCm} onChange={(cm) => update({ heightCm: cm })} />
                <Field label="Weight (lb)"><input className={inputCls} type="number" inputMode="decimal" value={p.weightKg ? Math.round(kgToLb(p.weightKg) * 10) / 10 : ''} onChange={(e) => update({ weightKg: e.target.value ? lbToKg(Number(e.target.value)) : undefined })} /></Field>
              </div>
            )}
            <p className="text-[11px] text-steel">Height and weight are optional. You can add them later. STRIVE will not guess them.</p>
          </>
        )}

        {step === 1 && (
          <>
            <p className="text-sm text-silver">How much training experience do you have?</p>
            <div className="space-y-2">
              {EXPERIENCE_ORDER.map((x) => (
                <button key={x} onClick={() => update({ experience: x })}
                  className={`w-full rounded-lg border px-3 py-3 text-left text-sm ${p.experience === x ? 'border-lime bg-lime/10 text-bone' : 'border-line bg-carbon text-silver'}`}>
                  {EXPERIENCE_LABELS[x]}
                </button>
              ))}
            </div>
            <Notice>{expDetails[p.experience]}</Notice>
          </>
        )}

        {step === 2 && (
          <>
            <p className="text-sm text-silver">Choose your main goal. Tap a second goal to add it as a secondary goal.</p>
            <SectionTitle>Primary goal</SectionTitle>
            <div className="space-y-2">
              {GOALS.map((g) => (
                <button key={g.id} onClick={() => update({ primaryGoal: g.id })}
                  className={`w-full rounded-lg border px-3 py-2.5 text-left ${p.primaryGoal === g.id ? 'border-lime bg-lime/10' : 'border-line bg-carbon'}`}>
                  <span className="text-sm font-semibold text-bone">{g.label}</span>
                  {p.primaryGoal === g.id && <span className="mt-1 block text-[11px] leading-snug text-silver">{g.why}</span>}
                </button>
              ))}
            </div>
            <SectionTitle>Secondary goals (optional)</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {GOALS.filter((g) => g.id !== p.primaryGoal).map((g) => (
                <Chip key={g.id} active={p.secondaryGoals.includes(g.id)} onClick={() => update({ secondaryGoals: toggleArr(p.secondaryGoals, g.id) })}>{g.label}</Chip>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <Field label="Where do you train?">
              <select className={inputCls} value={p.environment} onChange={(e) => update({ environment: e.target.value as Profile['environment'] })}>
                <option value="commercial-gym">Commercial gym</option>
                <option value="home-gym">Home gym</option>
                <option value="home-nothing">Home without equipment</option>
                <option value="outdoor">Outdoor area</option>
                <option value="mixed">Mixed</option>
              </select>
            </Field>
            <SectionTitle>Equipment you can use</SectionTitle>
            <div className="flex flex-wrap gap-2">
              <Chip active={p.equipment.length === 0} onClick={() => update({ equipment: [] })}>No equipment</Chip>
              {EQUIPMENT_OPTIONS.map((eq) => (
                <Chip key={eq.id} active={p.equipment.includes(eq.id)} onClick={() => update({ equipment: toggleArr(p.equipment, eq.id as Equipment) })}>{eq.label}</Chip>
              ))}
            </div>
            <Notice>Exercise recommendations respect the equipment you select. If you choose no equipment, STRIVE will only suggest bodyweight movements.</Notice>
          </>
        )}

        {step === 4 && (
          <>
            <Field label={`Training days per week: ${p.daysPerWeek}`} hint="A 6-day preference does not mean hard training every day. Beginner sessions stay shorter with fewer sets.">
              <input type="range" min={1} max={7} value={p.daysPerWeek} onChange={(e) => update({ daysPerWeek: Number(e.target.value) })} className="w-full accent-[#C8F04B]" />
            </Field>
            <Field label={`Session length: ${p.sessionMinutes} minutes`}>
              <input type="range" min={20} max={120} step={5} value={p.sessionMinutes} onChange={(e) => update({ sessionMinutes: Number(e.target.value) })} className="w-full accent-[#C8F04B]" />
            </Field>
            <Field label="Preferred training time">
              <select className={inputCls} value={p.preferredTime} onChange={(e) => update({ preferredTime: e.target.value as Profile['preferredTime'] })}>
                <option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option><option value="night">Night</option>
              </select>
            </Field>
            <Field label="Cardio you like or can do">
              <select className={inputCls} value={p.cardioPreference} onChange={(e) => update({ cardioPreference: e.target.value })}>
                <option value="walking">Treadmill or outdoor walking</option>
                <option value="running">Running or jogging</option>
                <option value="cycling">Stationary cycling</option>
                <option value="mixed">A mix of these</option>
                <option value="none">I prefer not to do cardio</option>
              </select>
            </Field>
            <Field label="Preferred split">
              <select className={inputCls} value={p.preferredSplit} onChange={(e) => update({ preferredSplit: e.target.value })}>
                <option value="auto">Let STRIVE choose</option>
                <option value="fullbody">Full-body</option>
                <option value="upper_lower">Upper / Lower</option>
                <option value="ppl">Push / Pull / Legs</option>
              </select>
            </Field>
            <Notice>Rest days are planned rest, not missed workouts. STRIVE does not count planned rest as a failure.</Notice>
          </>
        )}

        {step === 5 && (
          <>
            <p className="text-sm text-silver">Tap any area where you feel discomfort or that you want STRIVE to consider. This is optional.</p>
            <div className="flex flex-wrap gap-2">
              {LIMITATIONS.map((l) => (
                <Chip key={l.id} active={p.limitations.includes(l.id)} onClick={() => update({ limitations: toggleArr(p.limitations, l.id) })}>{l.label}</Chip>
              ))}
            </div>
            <Notice tone="warn">
              STRIVE does not diagnose injuries or provide medical treatment. It only flags exercises linked to your selected areas and can suggest gentler options. If pain is sharp, getting worse, or not explained, speak to a doctor or physiotherapist. Do not train through that pain.
            </Notice>
          </>
        )}

        {step === 6 && (
          <>
            <Field label="How often do you skip planned workouts?">
              <div className="flex gap-2">
                {(['rarely', 'sometimes', 'often'] as const).map((x) => (
                  <Chip key={x} active={p.skipFrequency === x} onClick={() => update({ skipFrequency: x })}>{x[0].toUpperCase() + x.slice(1)}</Chip>
                ))}
              </div>
            </Field>
            <SectionTitle>What usually stops you? (optional)</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {SKIP_REASONS.filter((r) => r.id !== 'other').map((r) => (
                <Chip key={r.id} active={p.skipCauses.includes(r.id)} onClick={() => update({ skipCauses: toggleArr(p.skipCauses, r.id) })}>{r.label}</Chip>
              ))}
            </div>
            <Field label="What kind of reminder tone helps you?" hint="STRIVE never uses shame or guilt.">
              <div className="flex gap-2">
                {(['calm', 'firm', 'intense'] as const).map((x) => (
                  <Chip key={x} active={p.motivationStyle === x} onClick={() => update({ motivationStyle: x })}>{x === 'calm' ? 'Calm' : x === 'firm' ? 'Firm' : 'Intense'}</Chip>
                ))}
              </div>
            </Field>
            {p.skipCauses.includes('time') && <Notice>You selected time as a barrier. STRIVE will suggest shorter sessions when your schedule is tight.</Notice>}
            {p.skipCauses.includes('anxiety') && <Notice>You selected gym anxiety. Beginner programs start with simple, stable exercises and clear instructions so you know exactly what to do.</Notice>}
          </>
        )}

        {step === 7 && (
          <>
            <div className="space-y-2">
              <Stat label="Experience" value={EXPERIENCE_LABELS[p.experience]} />
              <Stat label="Primary goal" value={GOALS.find((g) => g.id === p.primaryGoal)?.label ?? p.primaryGoal} sub={p.secondaryGoals.length ? `Secondary: ${p.secondaryGoals.map((s) => GOALS.find((g) => g.id === s)?.label).join(', ')}` : undefined} />
              <Stat label="Training week" value={`${p.daysPerWeek} days · ${p.sessionMinutes} min`} sub={`Environment: ${p.environment.replace('-', ' ')} · Equipment: ${p.equipment.length ? p.equipment.join(', ') : 'body weight only'}`} />
              <Stat label="Limitations" value={p.limitations.length ? p.limitations.join(', ') : 'None reported'} sub="STRIVE will flag related exercises and offer gentler options." />
              <Stat label="Starting structure" value={p.daysPerWeek >= 5 ? 'Higher frequency with lighter beginner sessions' : p.daysPerWeek >= 4 ? 'Upper / Lower split' : 'Full-body sessions'} sub="Rest days are built in." />
            </div>
            <SectionTitle>Body metrics</SectionTitle>
            {metrics.bmi !== undefined ? (
              <div className="grid grid-cols-2 gap-2">
                <Stat label="BMI" value={`${metrics.bmi}`} sub={metrics.bmiCategory} />
                <Stat label="BMR" value={`${metrics.bmr} kcal`} sub="Energy your body uses at complete rest." />
                <Stat label="Maintenance" value={`${metrics.tdee} kcal`} sub="Estimated daily energy need with your training." />
                <Stat label="Goal range" value={`${metrics.calorieRange?.[0]}–${metrics.calorieRange?.[1]} kcal`} sub="General estimate, not a prescription." />
                <Stat label="Protein" value={`${metrics.proteinRange?.[0]}–${metrics.proteinRange?.[1]} g`} sub="Per day, from an estimate." />
                <Stat label="Water" value={`${metrics.waterLitres} L`} sub="A simple starting guide." />
              </div>
            ) : (
              <Notice>Not enough information for energy estimates yet. Missing: {metrics.missing.join(', ')}. Add them in Profile later. STRIVE will not guess metrics you did not give.</Notice>
            )}
            <Notice>These numbers are educational estimates. BMI does not measure muscle or health on its own. Talk to a qualified professional for personal medical or nutrition advice.</Notice>
          </>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line/60 bg-ink/95 px-4 py-3 backdrop-blur safe-bottom">
        <div className="mx-auto flex max-w-lg gap-2">
          {step > 0 && <Btn variant="outline" className="flex-1" onClick={() => go(step - 1)}>Back</Btn>}
          {step < 7 ? (
            <Btn className="flex-[2]" onClick={() => go(step + 1)}>Next</Btn>
          ) : (
            <Btn className="flex-[2]" onClick={finish}>Generate my program</Btn>
          )}
        </div>
      </div>
    </div>
  );
}

function HeightImperial({ cm, onChange }: { cm?: number; onChange: (cm: number | undefined) => void }) {
  const { ft, inch } = cm ? cmToFeetIn(cm) : { ft: 0, inch: 0 };
  return (
    <>
      <Field label="Height (ft)">
        <input className={inputCls} type="number" inputMode="numeric" value={cm ? ft : ''} onChange={(e) => onChange(e.target.value ? feetInToCm(Number(e.target.value), inch) : undefined)} />
      </Field>
      <Field label="(in)">
        <input className={inputCls} type="number" inputMode="numeric" value={cm ? inch : ''} onChange={(e) => onChange(cm ? feetInToCm(ft, Number(e.target.value)) : feetInToCm(0, Number(e.target.value)))} />
      </Field>
    </>
  );
}
