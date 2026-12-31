import { useState } from 'react';
import type { Equipment, Experience, Profile } from '../types';
import { Btn, Chip, Field, Notice, ProgressBar, inputCls } from '../components/ui';
import { EQUIPMENT_OPTIONS, EXERCISES, EXPERIENCE_LABELS, EXPERIENCE_ORDER, GOALS, LIMITATIONS } from '../data/metadata';
import { METHODOLOGIES, OBJECTIVES, methodologiesForDays } from '../data/programCatalog';
import { generateProgram } from '../lib/fitness';
import { DIET_PREFERENCES, COOKING_OPTIONS, RESTRICTIONS } from '../lib/nutrition';
import { WEEKDAY_NAMES } from '../lib/analytics';
import { ApiError, savePlan, saveProfile, toast, useApp, hasFeature } from '../lib/store';
import type { Go } from '../App';

const DEFAULT_PROFILE: Profile = {
  name: '', age: null, gender: null, anatomyModel: 'male', heightCm: null, weightKg: null, targetWeightKg: null, units: 'metric',
  experience: 'never', primaryGoal: 'muscle-gain', secondaryGoals: [], environment: 'gym', equipment: ['bodyweight', 'dumbbell', 'barbell', 'cable', 'machine', 'bench'],
  daysPerWeek: 6, sessionMinutes: 60, preferredDays: [0, 1, 2, 3, 4, 5], preferredTime: 'evening', limitations: [],
  dietPreference: 'nonveg', foodRestrictions: [], nutritionBudgetInr: 3000, cookingEquipment: 'induction', hostelMeals: false, gymPreference: 'gym', onboarded: false,
  objectiveId: 'muscle-building', secondaryObjectiveIds: [], methodologyId: '', priorityMuscles: [], dislikedExercises: [], activityLevel: 'moderate', livingArrangement: 'home',
};
const PRIORITY_MUSCLES: { id: string; label: string }[] = [
  { id: 'pectoralis_major', label: 'Chest' }, { id: 'latissimus_dorsi', label: 'Back' }, { id: 'deltoid_lateral', label: 'Shoulders' },
  { id: 'biceps_brachii', label: 'Biceps' }, { id: 'triceps_brachii', label: 'Triceps' }, { id: 'rectus_abdominis', label: 'Abs' },
  { id: 'quadriceps', label: 'Quadriceps' }, { id: 'hamstrings', label: 'Hamstrings' }, { id: 'gluteus_maximus', label: 'Glutes' },
  { id: 'gastrocnemius_medial', label: 'Calves' }, { id: 'trapezius', label: 'Traps' }, { id: 'forearm_flexors', label: 'Forearms' },
];
const ACTIVITY_LEVELS = [{ id: 'low', label: 'Mostly sitting' }, { id: 'light', label: 'Light daily movement' }, { id: 'moderate', label: 'Active most days' }, { id: 'high', label: 'Very active job or sport' }];

export default function OnboardingScreen({ go }: { go: Go }) {
  const s = useApp();
  const editing = !!s.profile?.onboarded;
  const routineCap = s.entitlement.limits?.routines ?? 7;
  const [p, setP] = useState<Profile>(() => {
    const initial = { ...DEFAULT_PROFILE, name: s.user?.name ?? '', ...(s.profile ?? {}) };
    return { ...initial, daysPerWeek: Math.min(initial.daysPerWeek, routineCap), preferredDays: initial.preferredDays.slice(0, routineCap) };
  });
  const [step, setStep] = useState(editing ? 0 : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((cur) => ({ ...cur, [k]: v }));
  const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const finish = async (skip: boolean) => {
    setBusy(true); setError(null);
    try {
      const dislikedIds = (p.dislikedExercises ?? []).flatMap((token) => {
        const t = token.trim().toLowerCase();
        if (!t) return [];
        const byId = EXERCISES.find((e) => e.id === t);
        if (byId) return [byId.id];
        const byName = EXERCISES.filter((e) => e.name.toLowerCase().includes(t) || e.aliases?.some((a) => a === t));
        return byName.slice(0, 3).map((e) => e.id);
      });
      const objective = OBJECTIVES.find((o) => o.id === p.objectiveId) ?? OBJECTIVES[0];
      const base: Profile = skip ? { ...DEFAULT_PROFILE, name: s.user?.name ?? '', onboarded: true } : { ...p, name: p.name.trim() || s.user?.name || s.user?.username || 'Athlete', onboarded: true, primaryGoal: objective.legacyGoal, objectiveId: objective.id, dislikedExercises: [...new Set(dislikedIds)] };
      if (skip) {
        // Default profile: 6 days, muscle gain, no limitations; workload is scaled to the user's experience.
        base.daysPerWeek = 6; base.primaryGoal = 'muscle-gain'; base.limitations = []; base.preferredDays = [0, 1, 2, 3, 4, 5];
      }
      const clamped = base.daysPerWeek > routineCap;
      if (clamped) {
        base.daysPerWeek = routineCap;
        base.preferredDays = base.preferredDays.slice(0, routineCap);
      }
      const saved = await saveProfile(base);
      void saved;
      const profileForPlan = { ...base };
      const plan = generateProgram(profileForPlan);
      await savePlan(plan);
      toast(clamped
        ? `Free plan: ${routineCap} training days. Your plan is ready; STRIVE Pro unlocks up to 7 routines.`
        : skip ? 'Default plan ready. You can change everything in Settings.' : 'Your personalised plan is ready.');
      go('home');
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save your profile.');
    } finally { setBusy(false); }
  };

  const steps = ['About you', 'Your goal', 'Training', 'Health & food', 'Review'];
  const total = steps.length;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-lime">STRIVE setup</p>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide">{editing ? 'Edit your profile' : 'Build your fitness profile'}</h1>
        </div>
        {!editing && <Btn variant="ghost" onClick={() => void finish(true)} disabled={busy}>Skip →</Btn>}
      </div>
      <div className="mb-4">
        <div className="mb-1 flex justify-between text-[11px] text-steel"><span>{steps[step]}</span><span>{step + 1} / {total}</span></div>
        <ProgressBar value={step + 1} max={total} />
      </div>
      {step === 0 && !editing && <Notice>Tap Skip to use the default profile: 6 training days per week, muscle gain goal, no limitations. You can change every default later. Your experience level scales the starting workload.</Notice>}
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
      <div className="mt-4 space-y-4 rounded-3xl border border-line bg-graphite p-5">
        {step === 0 && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><input className={inputCls} value={p.name} onChange={(e) => set('name', e.target.value)} maxLength={60} /></Field>
              <Field label="Age"><input className={inputCls} type="number" min={13} max={100} value={p.age ?? ''} onChange={(e) => set('age', e.target.value ? Number(e.target.value) : null)} /></Field>
              <Field label="Height (cm)"><input className={inputCls} type="number" min={100} max={230} value={p.heightCm ?? ''} onChange={(e) => set('heightCm', e.target.value ? Number(e.target.value) : null)} /></Field>
              <Field label="Body weight (kg)" hint="Private by default."><input className={inputCls} type="number" min={25} max={300} step="0.1" value={p.weightKg ?? ''} onChange={(e) => set('weightKg', e.target.value ? Number(e.target.value) : null)} /></Field>
            </div>
            <Field label="Anatomy model preference" hint="This also sets the 3D anatomy model shown in the Anatomy tab. You can switch it there at any time.">
              <div className="flex gap-2">
                <Chip active={p.anatomyModel === 'male'} onClick={() => { set('anatomyModel', 'male'); if (!p.gender || p.gender === 'other') set('gender', 'male'); }}>Male</Chip>
                <Chip active={p.anatomyModel === 'female'} onClick={() => { set('anatomyModel', 'female'); if (!p.gender || p.gender === 'other') set('gender', 'female'); }}>Female</Chip>
              </div>
            </Field>
            <Field label="Units"><div className="flex gap-2"><Chip active={p.units === 'metric'} onClick={() => set('units', 'metric')}>Kilograms / cm</Chip><Chip active={p.units === 'imperial'} onClick={() => set('units', 'imperial')}>Pounds / feet</Chip></div></Field>
            <p className="text-[11px] text-steel">Age, height, weight and sex are used only for calorie estimates (Mifflin–St Jeor). They stay private and are never shown to friends.</p>
          </>
        )}
        {step === 1 && (
          <>
            <Field label="Fitness experience"><select className={inputCls} value={p.experience} onChange={(e) => set('experience', e.target.value as Experience)}>{EXPERIENCE_ORDER.map((x) => <option key={x} value={x}>{EXPERIENCE_LABELS[x]}</option>)}</select></Field>
            <Field label="Primary fitness objective" hint="Your objective is what you want to achieve. You choose the training method in the next step.">
              <div className="grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {OBJECTIVES.map((o) => (
                  <button key={o.id} type="button" onClick={() => { set('objectiveId', o.id); set('primaryGoal', o.legacyGoal); }} className={`rounded-xl border px-3 py-2.5 text-left ${p.objectiveId === o.id ? 'border-lime bg-lime/10' : 'border-line bg-carbon'}`}>
                    <span className="block text-sm font-semibold">{o.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-steel">{o.why}</span>
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Secondary objectives (optional)">
              <div className="flex flex-wrap gap-1.5">{OBJECTIVES.filter((o) => o.id !== p.objectiveId).map((o) => <Chip key={o.id} active={(p.secondaryObjectiveIds ?? []).includes(o.id)} onClick={() => set('secondaryObjectiveIds', toggle(p.secondaryObjectiveIds ?? [], o.id))}>{o.label.split(' and ')[0].split(' / ')[0]}</Chip>)}</div>
            </Field>
            <Field label="Activity level"><select className={inputCls} value={p.activityLevel ?? 'moderate'} onChange={(e) => set('activityLevel', e.target.value)}>{ACTIVITY_LEVELS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></Field>
            <Field label="Target body weight (kg, optional)" hint="Used for the body weight goal tracker only."><input className={inputCls} type="number" min={30} max={300} step="0.1" value={p.targetWeightKg ?? ''} onChange={(e) => set('targetWeightKg', e.target.value ? Number(e.target.value) : null)} /></Field>
          </>
        )}
        {step === 2 && (
          <>
            <Field label="Where do you train?"><div className="flex gap-2"><Chip active={p.gymPreference === 'gym'} onClick={() => set('gymPreference', 'gym')}>Gym</Chip><Chip active={p.gymPreference === 'home'} onClick={() => set('gymPreference', 'home')}>Home</Chip><Chip active={p.gymPreference === 'both'} onClick={() => set('gymPreference', 'both')}>Both</Chip></div></Field>
            <Field label="Available equipment" hint="The planner uses only exercises you can do with this equipment.">
              <div className="flex flex-wrap gap-1.5">{EQUIPMENT_OPTIONS.map((eq) => <Chip key={eq.id} active={p.equipment.includes(eq.id)} onClick={() => set('equipment', toggle<Equipment>(p.equipment, eq.id))}>{eq.label}</Chip>)}</div>
            </Field>
            <Field label={`Training days per week: ${p.daysPerWeek}`}>
              <input type="range" min={1} max={routineCap} value={p.daysPerWeek} onChange={(e) => set('daysPerWeek', Number(e.target.value))} className="w-full accent-[#C6F24E]" aria-label="Training days per week" />
            </Field>
            {routineCap < 7 && <p className="text-[11px] text-steel">STRIVE Free includes up to {routineCap} routines (training days per week). STRIVE Pro unlocks up to 7.</p>}
            <Field label="Preferred training days" hint="Pick at least as many days as your weekly target. Extra days are filled automatically.">
              <div className="flex flex-wrap gap-1.5">{WEEKDAY_NAMES.map((d, i) => <Chip key={d} active={p.preferredDays.includes(i)} onClick={() => set('preferredDays', toggle(p.preferredDays, i))}>{d.slice(0, 3)}</Chip>)}</div>
            </Field>
            <Field label={`Session length: ${p.sessionMinutes} minutes`}><input type="range" min={20} max={90} step={5} value={p.sessionMinutes} onChange={(e) => set('sessionMinutes', Number(e.target.value))} className="w-full accent-[#C6F24E]" aria-label="Session length" /></Field>
            <Field label="Training methodology" hint="Each method has a full Week 1 and Week 2 plan. The list shows only methods that fit your available days.">
              <select className={inputCls} aria-label="Training methodology" value={p.methodologyId ?? ''} onChange={(e) => set('methodologyId', e.target.value)}>
                <option value="">Recommended for my goal</option>
                {methodologiesForDays(p.daysPerWeek).map((m) => <option key={m.id} value={m.id}>{m.label} ({m.minDays}–{m.maxDays} days) · {m.focus}</option>)}
                {METHODOLOGIES.filter((m) => p.daysPerWeek >= m.minDays && p.daysPerWeek <= m.maxDays).length === 0 && <option value="">Full Body</option>}
              </select>
            </Field>
            <Field label="Priority muscle groups (optional)" hint="The first exercise for a priority muscle gets one extra set.">
              <div className="flex flex-wrap gap-1.5">{PRIORITY_MUSCLES.map((m) => <Chip key={m.id} active={(p.priorityMuscles ?? []).includes(m.id)} onClick={() => set('priorityMuscles', toggle(p.priorityMuscles ?? [], m.id))}>{m.label}</Chip>)}</div>
            </Field>
            <Field label="Exercises you dislike (optional)" hint="Write names separated by commas, for example: burpees, barbell row."><input className={inputCls} value={(p.dislikedExercises ?? []).join(', ')} onChange={(e) => set('dislikedExercises', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} placeholder="burpees, lunges" /></Field>
            {p.experience === 'never' && <Notice tone="info">New lifters get lighter sessions (fewer exercises and sets) even with 5–6 training days, so you can build the habit safely.</Notice>}
          </>
        )}
        {step === 3 && (
          <>
            <Field label="Existing physical limitations" hint="Select any area where you feel discomfort. STRIVE flags exercises that may aggravate it and suggests lower-risk options. This does not replace a medical assessment.">
              <div className="flex flex-wrap gap-1.5">{LIMITATIONS.map((l) => <Chip key={l.id} active={p.limitations.includes(l.id)} onClick={() => set('limitations', toggle(p.limitations, l.id))}>{l.label}</Chip>)}</div>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Dietary preference"><select className={inputCls} value={p.dietPreference} onChange={(e) => set('dietPreference', e.target.value)}>{DIET_PREFERENCES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></Field>
              <Field label="Monthly supplementary food budget (₹)" hint="Estimated budget for food you buy beyond hostel or mess meals."><input className={inputCls} type="number" min={0} max={50000} step={100} value={p.nutritionBudgetInr ?? ''} onChange={(e) => set('nutritionBudgetInr', e.target.value ? Number(e.target.value) : null)} /></Field>
              <Field label="Cooking equipment"><select className={inputCls} value={p.cookingEquipment} onChange={(e) => set('cookingEquipment', e.target.value)}>{COOKING_OPTIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field>
              <Field label="Hostel or mess meals"><div className="flex items-center gap-2 pt-1"><Chip active={p.hostelMeals} onClick={() => set('hostelMeals', true)}>Yes</Chip><Chip active={!p.hostelMeals} onClick={() => set('hostelMeals', false)}>No</Chip></div></Field>
            </div>
            <Field label="Food restrictions"><div className="flex flex-wrap gap-1.5">{RESTRICTIONS.map((r) => <Chip key={r.id} active={p.foodRestrictions.includes(r.id)} onClick={() => set('foodRestrictions', toggle(p.foodRestrictions, r.id))}>{r.label}</Chip>)}</div></Field>
          </>
        )}
        {step === 4 && (
          <div className="space-y-2 text-sm">
            <h2 className="font-display text-xl font-bold uppercase tracking-wide">Review</h2>
            <Review label="Name" value={p.name || s.user?.name || '—'} />
            <Review label="Anatomy model" value={p.anatomyModel} />
            <Review label="Experience" value={EXPERIENCE_LABELS[p.experience]} />
            <Review label="Objective" value={OBJECTIVES.find((o) => o.id === p.objectiveId)?.label ?? p.primaryGoal} />
            <Review label="Methodology" value={p.methodologyId ? (METHODOLOGIES.find((m) => m.id === p.methodologyId)?.label ?? p.methodologyId) : 'Recommended for my goal'} />
            <Review label="Training" value={`${p.daysPerWeek} days/week · ${p.sessionMinutes} min · ${p.gymPreference}`} />
            <Review label="Preferred days" value={(p.preferredDays.length ? [...p.preferredDays].sort().map((d) => WEEKDAY_NAMES[d].slice(0, 3)).join(', ') : 'Auto')} />
            <Review label="Equipment" value={p.equipment.join(', ') || 'Body weight only'} />
            <Review label="Limitations" value={p.limitations.length ? p.limitations.join(', ') : 'None reported'} />
            <Review label="Nutrition" value={`${DIET_PREFERENCES.find((d) => d.id === p.dietPreference)?.label} · ₹${p.nutritionBudgetInr ?? '—'}/month`} />
            <Notice tone="warn">STRIVE cannot confirm that an unreported limitation does not exist. Stop any exercise that causes sharp pain and get advice from a health professional. {!hasFeature('adaptive_coach') && 'Advanced muscle intelligence, adaptive coaching and meal planning are part of STRIVE Pro.'}</Notice>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <Btn variant="outline" onClick={() => (step > 0 ? setStep(step - 1) : editing ? go('profile') : undefined)} disabled={step === 0 && !editing}>{step === 0 ? (editing ? 'Cancel' : '') : 'Back'}</Btn>
          <div className="flex gap-2">
            {!editing && step < total - 1 && <Btn variant="ghost" onClick={() => void finish(true)} disabled={busy}>Use defaults</Btn>}
            {step < total - 1
              ? <Btn onClick={() => setStep(step + 1)}>Next</Btn>
              : <Btn onClick={() => void finish(false)} disabled={busy}>{busy ? 'Building your plan…' : editing ? 'Save and rebuild plan' : 'Create my plan'}</Btn>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Review({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line/50 pb-1.5 text-xs">
      <span className="text-steel">{label}</span><span className="text-right font-medium text-bone">{value}</span>
    </div>
  );
}
