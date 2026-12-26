import { useState, type FormEvent } from 'react';
import type { Go } from '../App';
import type { Equipment, Profile } from '../types';
import { Btn, Card, Chip, Field, Notice, PageHeader, SectionTitle, Toggle, inputCls } from '../components/ui';
import { EQUIPMENT_OPTIONS, EXPERIENCE_LABELS, EXPERIENCE_ORDER, GOALS, LIMITATIONS } from '../data/metadata';
import { DIET_PREFERENCES, COOKING_OPTIONS, RESTRICTIONS } from '../lib/nutrition';
import { cmToFeetIn, feetInToCm, kgToLb, lbToKg } from '../lib/fitness';
import {
  ApiError, applyTheme, deleteAccount, downloadExport, importLegacyData, isPro, legacyLocalDataPresent, saveProfile, saveSettings, signOut, submitFeedback, toast, useApp,
} from '../lib/store';

const NOTIFICATION_ROWS: { key: 'buddy' | 'challenges' | 'billing' | 'records' | 'reports' | 'reminders'; label: string }[] = [
  { key: 'buddy', label: 'Gym Buddy activity and friend requests' },
  { key: 'challenges', label: 'Challenge updates and results' },
  { key: 'billing', label: 'Plan and access announcements' },
  { key: 'records', label: 'Personal records' },
  { key: 'reports', label: 'Weekly progress reports' },
  { key: 'reminders', label: 'Workout and streak reminders' },
];

export default function ProfileScreen({ go }: { go: Go }) {
  const s = useApp();
  const [draft, setDraft] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const p = draft ?? s.profile;
  const pro = isPro();
  const hasLegacy = legacyLocalDataPresent();

  if (!p || !s.user) return null;
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setDraft({ ...p, [k]: v });
  const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const run = async (key: string, fn: () => Promise<unknown>, okMsg: string) => {
    setBusy(true);
    void key;
    try { await fn(); toast(okMsg); }
    catch (err) { toast(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save. Check your connection.'); }
    finally { setBusy(false); }
  };

  const save = async () => {
    if (!draft) { toast('No changes to save.'); return; }
    if (draft.weightKg != null && (draft.weightKg < 25 || draft.weightKg > 400)) { toast('Enter a body weight between 25 and 400 kg.'); return; }
    if (draft.heightCm != null && (draft.heightCm < 100 || draft.heightCm > 250)) { toast('Enter a height between 100 and 250 cm.'); return; }
    await run('save', () => saveProfile({ ...draft, name: draft.name.trim() || s.user?.name || s.user?.username || 'Athlete' }), 'Profile saved. Rebuild your plan in the planner to apply training changes.');
    setDraft(null);
  };

  const privacy = s.settings.privacy;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Profile & Settings" sub="Your account, training preferences, privacy and data controls." action={<Btn variant="outline" onClick={() => go('onboarding')}>Guided setup</Btn>} />

      <Card>
        <SectionTitle>Account</SectionTitle>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-display text-xl font-bold uppercase text-bone">{s.user.name || s.user.username}</p>
            <p className="text-xs text-steel">@{s.user.username}{s.user.email ? ` · ${s.user.email}` : ''}</p>
            <p className="mt-1 text-[10px] text-steel">{s.user.isGuest ? 'Guest account — data is linked to this browser session. Create a full account to keep it.' : 'Account with password sign-in and a recovery code.'}</p>
          </div>
          <span className="rounded-full border border-line px-2.5 py-1 text-[10px] text-steel">{pro ? 'STRIVE Pro' : 'Free plan'}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => go('subscription')}>{pro ? 'Manage subscription' : 'See STRIVE Pro'}</Btn>
          <Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => void signOut()}>Sign out</Btn>
        </div>
      </Card>

      <Card>
        <SectionTitle action={draft ? <span className="text-[10px] font-semibold text-warn">Unsaved changes</span> : undefined}>Your details</SectionTitle>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label="Name"><input className={inputCls} maxLength={60} value={p.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <Field label="Age"><input type="number" min={13} max={110} className={inputCls} value={p.age ?? ''} onChange={(e) => set('age', e.target.value ? Number(e.target.value) : null)} /></Field>
          <Field label="Sex (for calorie estimates)">
            <select className={inputCls} value={p.gender ?? ''} onChange={(e) => set('gender', (e.target.value || null) as Profile['gender'])}>
              <option value="">Prefer not to say</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
            </select>
          </Field>
          <Field label="Units">
            <div className="flex gap-2 pt-1"><Chip active={p.units === 'metric'} onClick={() => set('units', 'metric')}>kg / cm</Chip><Chip active={p.units === 'imperial'} onClick={() => set('units', 'imperial')}>lb / ft, in</Chip></div>
          </Field>
          {p.units === 'metric' ? (
            <>
              <Field label="Height (cm)"><input type="number" min={100} max={250} className={inputCls} value={p.heightCm ?? ''} onChange={(e) => set('heightCm', e.target.value ? Number(e.target.value) : null)} /></Field>
              <Field label="Body weight (kg)"><input type="number" step="0.1" min={25} max={400} className={inputCls} value={p.weightKg ?? ''} onChange={(e) => set('weightKg', e.target.value ? Number(e.target.value) : null)} /></Field>
            </>
          ) : (
            <>
              <Field label="Height (ft / in)">
                <div className="flex gap-2">
                  <input type="number" min={3} max={8} className={inputCls} value={p.heightCm ? cmToFeetIn(p.heightCm).ft : ''} onChange={(e) => set('heightCm', e.target.value ? feetInToCm(Number(e.target.value), p.heightCm ? cmToFeetIn(p.heightCm).inch : 0) : null)} />
                  <input type="number" min={0} max={11} className={inputCls} value={p.heightCm ? cmToFeetIn(p.heightCm).inch : ''} onChange={(e) => set('heightCm', feetInToCm(p.heightCm ? cmToFeetIn(p.heightCm).ft : 0, Number(e.target.value)))} />
                </div>
              </Field>
              <Field label="Body weight (lb)"><input type="number" step="0.1" className={inputCls} value={p.weightKg ? Math.round(kgToLb(p.weightKg) * 10) / 10 : ''} onChange={(e) => set('weightKg', e.target.value ? Math.round(lbToKg(Number(e.target.value)) * 10) / 10 : null)} /></Field>
            </>
          )}
          <Field label="Target body weight (kg, optional)"><input type="number" step="0.1" min={25} max={400} className={inputCls} value={p.targetWeightKg ?? ''} onChange={(e) => set('targetWeightKg', e.target.value ? Number(e.target.value) : null)} /></Field>
          <Field label="3D anatomy model">
            <div className="flex gap-2 pt-1"><Chip active={p.anatomyModel === 'male'} onClick={() => set('anatomyModel', 'male')}>Male</Chip><Chip active={p.anatomyModel === 'female'} onClick={() => set('anatomyModel', 'female')}>Female</Chip></div>
          </Field>
        </div>
        <p className="mt-2 text-[10px] text-steel">Body weight, photos and food logs are private and never shared with Gym Bros or on the leaderboard.</p>
      </Card>

      <Card>
        <SectionTitle>Training preferences</SectionTitle>
        <div className="space-y-3">
          <Field label="Primary goal">
            <select className={inputCls} value={p.primaryGoal} onChange={(e) => set('primaryGoal', e.target.value)}>{GOALS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
          </Field>
          <Field label="Experience">
            <select className={inputCls} value={p.experience} onChange={(e) => set('experience', e.target.value as Profile['experience'])}>{EXPERIENCE_ORDER.map((x) => <option key={x} value={x}>{EXPERIENCE_LABELS[x]}</option>)}</select>
          </Field>
          <Field label={`Training days per week: ${p.daysPerWeek}`}>
            <input type="range" min={1} max={7} value={p.daysPerWeek} onChange={(e) => set('daysPerWeek', Number(e.target.value))} className="w-full accent-[#C8F04B]" />
          </Field>
          <Field label={`Session length: ${p.sessionMinutes} min`}>
            <input type="range" min={20} max={120} step={5} value={p.sessionMinutes} onChange={(e) => set('sessionMinutes', Number(e.target.value))} className="w-full accent-[#C8F04B]" />
          </Field>
          <Field label="Equipment available">
            <div className="flex flex-wrap gap-1.5">{EQUIPMENT_OPTIONS.map((eq) => (
              <Chip key={eq.id} active={p.equipment.includes(eq.id)} onClick={() => set('equipment', toggle(p.equipment, eq.id as Equipment))}>{eq.label}</Chip>
            ))}</div>
          </Field>
          <Field label="Injury or limitation flags" hint="Used only to flag related exercises and offer gentler options. STRIVE does not diagnose.">
            <div className="flex flex-wrap gap-1.5">{LIMITATIONS.map((l) => (
              <Chip key={l.id} active={p.limitations.includes(l.id)} onClick={() => set('limitations', toggle(p.limitations, l.id))}>{l.label}</Chip>
            ))}</div>
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>Food preferences</SectionTitle>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label="Diet">
            <select className={inputCls} value={p.dietPreference} onChange={(e) => set('dietPreference', e.target.value)}>{DIET_PREFERENCES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select>
          </Field>
          <Field label="Cooking setup">
            <select className={inputCls} value={p.cookingEquipment} onChange={(e) => set('cookingEquipment', e.target.value)}>{COOKING_OPTIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          </Field>
          <Field label="Monthly food budget (₹)"><input type="number" min={100} max={100000} className={inputCls} value={p.nutritionBudgetInr ?? ''} onChange={(e) => set('nutritionBudgetInr', e.target.value ? Number(e.target.value) : null)} /></Field>
          <Field label="Hostel or mess meals">
            <div className="flex gap-2 pt-1"><Chip active={p.hostelMeals} onClick={() => set('hostelMeals', true)}>Yes</Chip><Chip active={!p.hostelMeals} onClick={() => set('hostelMeals', false)}>No</Chip></div>
          </Field>
        </div>
        <Field label="Food restrictions">
          <div className="mt-1 flex flex-wrap gap-1.5">{RESTRICTIONS.map((r) => (
            <Chip key={r.id} active={p.foodRestrictions.includes(r.id)} onClick={() => set('foodRestrictions', toggle(p.foodRestrictions, r.id))}>{r.label}</Chip>
          ))}</div>
        </Field>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Btn className="flex-1" onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</Btn>
        {draft && <Btn variant="outline" onClick={() => setDraft(null)}>Discard changes</Btn>}
      </div>

      <Card>
        <SectionTitle>Privacy</SectionTitle>
        <Toggle label="Share my workout activity with my Gym Bros (for the leaderboard, challenges and friend progress summary)" checked={privacy.shareActivity} onChange={(v) => void run('share', () => saveSettings({ privacy: { ...privacy, shareActivity: v } }), v ? 'Activity sharing is on.' : 'Activity sharing is off. Your training is hidden from friends.')} />
        <Toggle label="Let other users find me by my name or username" checked={privacy.profileVisible} onChange={(v) => void run('visible', () => saveSettings({ privacy: { ...privacy, profileVisible: v } }), v ? 'Your profile is visible in search.' : 'You no longer appear in user search.')} />
        <div className="mt-3 space-y-1 rounded-xl bg-carbon px-3 py-2.5 text-[11px] text-steel">
          <p><strong className="text-silver">Always private:</strong> body weight and measurements, progress photos, nutrition and food logs, recovery and medical notes, and your individual workout details.</p>
          <p>Friends see only a summary: workouts in 28 days, consistency, improvement, muscle coverage and record count — and only when you allow activity sharing. There is no public profile page and no public URL to your data.</p>
        </div>
      </Card>

      <Card>
        <SectionTitle>Appearance</SectionTitle>
        <div className="flex items-center justify-between gap-2">
          <div><p className="text-sm font-semibold text-bone">Theme: {s.settings.theme === 'dark' ? 'Dark' : 'Light'}</p><p className="text-[11px] text-steel">Saved to your account and applied on every device.</p></div>
          <Btn variant="outline" onClick={() => { const next = s.settings.theme === 'dark' ? 'light' : 'dark'; applyTheme(next); void saveSettings({ theme: next }).catch(() => { toast('Saved on this device only.'); void saveSettings({}); }); }}>{s.settings.theme === 'dark' ? 'Switch to light' : 'Switch to dark'}</Btn>
        </div>
      </Card>

      <Card>
        <SectionTitle>Notifications</SectionTitle>
        <p className="text-[11px] leading-relaxed text-steel">Choose which in-app notification categories you receive. Turn categories off at any time. Messages are plain and never guilt-based. Push notifications to the phone are not connected yet; these switches apply to in-app notifications now and will apply to push when it is added.</p>
        <div className="mt-2 space-y-1">
          {NOTIFICATION_ROWS.map((row) => (
            <Toggle key={row.key} label={row.label} checked={s.settings.notifications?.[row.key] !== false}
              onChange={(v) => void saveSettings({ ...s.settings, notifications: { ...s.settings.notifications, [row.key]: v } }).then(() => toast('Notification preference saved.')).catch(() => toast('Could not save notification preferences.'))} />
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle>Your data</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <Btn variant="outline" className="flex-1" onClick={() => void downloadExport().then(() => toast('Export downloaded. It contains all your STRIVE data.')).catch((err) => toast(err instanceof Error ? err.message : 'Export failed.'))}>Export my data (JSON)</Btn>
          {hasLegacy && <Btn variant="outline" className="flex-1" onClick={() => void run('legacy', importLegacyData, 'Old local STRIVE data imported into your account.')}>Import old local data</Btn>}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-steel">Export includes your profile, plan, sessions, body weight, measurements, nutrition, recovery and challenge membership. Photos are available only in the app.</p>
        <div className="mt-3">
          {!confirmDelete ? (
            <Btn variant="danger" onClick={() => setConfirmDelete(true)}>Delete my account and data</Btn>
          ) : (
            <div className="rounded-xl border border-error/50 bg-error/10 p-3">
              <p className="text-xs leading-relaxed text-silver">This permanently removes your account, workouts, plan, logs, photos, friendships and challenge entries. It cannot be undone. Export your data first if you want a copy.</p>
              <div className="mt-2 flex gap-2">
                <Btn variant="danger" className="flex-1" onClick={() => { void deleteAccount().catch((err) => toast(err instanceof Error ? err.message : 'Could not delete the account.')); }}>Yes, delete everything</Btn>
                <Btn variant="outline" className="flex-1" onClick={() => setConfirmDelete(false)}>Cancel</Btn>
              </div>
            </div>
          )}
        </div>
      </Card>
      <FeedbackCard />
      <Notice tone="warn">STRIVE is a fitness tracker and information tool. It does not diagnose, treat or cure any condition. Speak to a qualified health professional for medical advice.</Notice>
    </div>
  );
}

function FeedbackCard() {
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await submitFeedback({ category, message: message.trim() });
      setSent(true); setMessage('');
    } catch (error) { setErr(error instanceof Error ? error.message : 'Could not send feedback.'); }
    finally { setBusy(false); }
  };
  return (
    <Card>
      <SectionTitle>Send feedback to the STRIVE team</SectionTitle>
      <p className="text-xs leading-relaxed text-silver">Found a bug or have an idea? Messages go to the owner dashboard. Do not include passwords, recovery codes or medical details.</p>
      {sent ? (
        <div className="mt-2 space-y-2">
          <Notice tone="success">Thank you. Your feedback was sent.</Notice>
          <Btn variant="outline" onClick={() => setSent(false)}>Send more feedback</Btn>
        </div>
      ) : (
        <form className="mt-2 space-y-2" onSubmit={(e) => void send(e)}>
          {err && <Notice tone="error">{err}</Notice>}
          <Field label="Category">
            <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="general">General</option>
              <option value="bug">Bug report</option>
              <option value="feature">Feature idea</option>
              <option value="billing">Plans and billing</option>
              <option value="privacy">Privacy</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Message"><textarea className={inputCls} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} required minLength={5} maxLength={2000} /></Field>
          <Btn type="submit" variant="outline" disabled={busy || message.trim().length < 5}>{busy ? 'Sending…' : 'Send feedback'}</Btn>
        </form>
      )}
    </Card>
  );
}
