import { useEffect, useMemo, useRef, useState } from 'react';
import type { Go } from '../App';
import type { CustomFood, FoodItem, MealPlanResult, MealKey, NutritionLog, NutritionTargets, Recipe, RecipeIngredient, SavedMeal } from '../types';
import { Badge, Btn, Card, Chip, Empty, Field, Notice, PageHeader, ProgressBar, Ring, SectionTitle, Sheet, Stat, Tabs, inputCls } from '../components/ui';
import { dayKey } from '../lib/analytics';
import {
  COOKING_OPTIONS, DIET_PREFERENCES, MEAL_CATEGORIES, RESTRICTIONS, customFoodToFoodItem, dailyHistory, dayTotals, defaultServingIndex,
  effectiveTargets, gramsForServing, mealKey, mealLabel, macroTargets, nutrientsForGrams, nutritionFeedback, recipeTotals, round1, round2,
  servingOptions, servingIndexForUnit, parseFoodText, weeklyAverage,
} from '../lib/nutrition';
import {
  addFoodFavorite, addNutrition, createCustomFood, createRecipe, createSavedMeal, deleteCustomFood, deleteNutrition, deleteRecipe,
  deleteSavedMeal, getFood, hasFeature, planMeal, removeFoodFavorite, saveNutritionTargets, searchFoods, toast,
  updateCustomFood, updateNutrition, updateRecipe, useApp,
} from '../lib/store';

type TabId = 'diary' | 'insights' | 'plan' | 'library';
type LogDraft = Partial<NutritionLog> & { name: string; calories: number; proteinG: number; carbsG: number; fatG: number };

function shiftDate(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, (m ?? 1) - 1, (d ?? 1) + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
function frac(n: number) { return round1(n); }
function optNum(v: string): number | null { if (v.trim() === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; }

export default function NutritionScreen({ go }: { go: Go }) {
  const s = useApp();
  const now = useMemo(() => new Date(), []);
  const today = dayKey(now);
  const [tab, setTab] = useState<TabId>('diary');
  const [date, setDate] = useState(today);

  const profile = s.profile;
  const estimate = macroTargets(profile);
  const targets = effectiveTargets(profile, s.nutritionTargets);
  const dayLogs = useMemo(() => s.nutrition.filter((n) => n.date === date), [s.nutrition, date]);
  const totals = dayTotals(s.nutrition, date);
  const feedback = useMemo(() => nutritionFeedback({ totals, targets, profile, logs: dayLogs, recent: s.nutrition.slice(0, 60) }), [totals, targets, profile, dayLogs, s.nutrition]);

  // Food picker state
  const [pickerMeal, setPickerMeal] = useState<MealKey | null>(null);
  const [editLog, setEditLog] = useState<NutritionLog | null>(null);
  const [targetsOpen, setTargetsOpen] = useState(false);

  const saveMealAs = async (mk: MealKey, logs: NutritionLog[]) => {
    if (logs.length === 0) return;
    const name = window.prompt('Name this meal to reuse it later:', `${mealLabel(mk)} ${date}`);
    if (!name || !name.trim()) return;
    try {
      await createSavedMeal({ name: name.trim(), meal: mk, items: logs.map((l) => ({ ...l, id: undefined })) });
      toast(`Saved "${name.trim()}" to My foods.`);
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not save the meal.'); }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Nutrition" sub="Search foods, log meals by category, set personal targets and plan a budget menu." action={tab === 'diary' ? <Btn variant="outline" onClick={() => setTargetsOpen(true)}>Edit targets</Btn> : undefined} />

      <Tabs<TabId> value={tab} onChange={setTab} items={[
        { id: 'diary', label: 'Diary' }, { id: 'insights', label: 'Insights' }, { id: 'plan', label: 'Meal plan' }, { id: 'library', label: 'My foods' },
      ]} />

      {tab === 'diary' && (
        <>
          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <Btn variant="subtle" className="px-3 py-1.5 text-xs" onClick={() => setDate(shiftDate(date, -1))} ariaLabel="Previous day">‹</Btn>
              <div className="text-center">
                <p className="text-sm font-bold text-bone">{date === today ? 'Today' : date}</p>
                <p className="text-[10px] text-steel">{date}</p>
              </div>
              <div className="flex gap-1.5">
                <input type="date" aria-label="Choose date" className="rounded-lg border border-line bg-carbon px-2 py-1 text-[11px] text-bone" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
                <Btn variant="subtle" className="px-3 py-1.5 text-xs" onClick={() => setDate(shiftDate(date, 1))} disabled={date >= today} ariaLabel="Next day">›</Btn>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="flex items-center gap-2">
                <Ring value={totals.calories} max={targets.calories ?? 2000} label={`${totals.calories}`} sub={targets.calories ? `of ${targets.calories} kcal` : 'kcal'} size={70} />
              </div>
              <div className="flex items-center gap-2">
                <Ring value={totals.proteinG} max={targets.proteinG ?? 100} label={`${frac(totals.proteinG)}`} sub={targets.proteinG ? `of ${targets.proteinG} g protein` : 'g protein'} color="#5F9A78" size={70} />
              </div>
              <div className="flex items-center gap-2">
                <Ring value={totals.carbsG} max={targets.carbsG ?? 250} label={`${frac(totals.carbsG)}`} sub={targets.carbsG ? `of ${targets.carbsG} g carbs` : 'g carbs'} color="#7BA7D9" size={70} />
              </div>
              <div className="flex items-center gap-2">
                <Ring value={totals.fatG} max={targets.fatG ?? 60} label={`${frac(totals.fatG)}`} sub={targets.fatG ? `of ${targets.fatG} g fat` : 'g fat'} color="#D9A66B" size={70} />
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-carbon px-2 py-1.5"><p className="text-[10px] uppercase text-steel">Fibre</p><p className="tnum text-xs font-semibold text-bone">{totals.fiberKnownItems > 0 ? `${frac(totals.fiberG)} g` : 'No data'}{targets.fiberG ? <span className="font-normal text-steel"> / {targets.fiberG} g</span> : null}</p></div>
              <div className="rounded-lg bg-carbon px-2 py-1.5"><p className="text-[10px] uppercase text-steel">Water</p><p className="tnum text-xs font-semibold text-bone">{targets.waterMl ? `${(targets.waterMl / 1000).toFixed(1)} L` : 'Add weight'}</p></div>
              <div className="rounded-lg bg-carbon px-2 py-1.5"><p className="text-[10px] uppercase text-steel">Items</p><p className="tnum text-xs font-semibold text-bone">{totals.count}</p></div>
            </div>
            {targets.warning && <div className="mt-3"><Notice tone="warn">{targets.warning}</Notice></div>}
            {s.nutritionTargets && <p className="mt-2 text-[10px] text-steel">Some targets are manual overrides. Base estimate: {estimate.calories ?? '—'} kcal, {estimate.proteinG ?? '—'} g protein.</p>}
          </Card>

          {feedback.length > 0 && (
            <Card>
              <SectionTitle>Guidance</SectionTitle>
              <div className="space-y-2">
                {feedback.map((f, i) => (
                  <div key={i} className={`rounded-xl border px-3 py-2 text-xs ${f.kind === 'good' ? 'border-success/40 bg-success/10' : f.kind === 'warn' ? 'border-warn/40 bg-warn/10' : 'border-line bg-carbon'}`}>
                    <p className="font-semibold text-bone">{f.title}</p>
                    <p className="mt-0.5 leading-relaxed text-silver">{f.text}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {MEAL_CATEGORIES.map((cat) => {
            const logs = dayLogs.filter((l) => mealKey(l.meal) === cat.id);
            const t = logs.reduce((a, l) => ({ calories: a.calories + l.calories, proteinG: a.proteinG + (l.macrosKnown === false ? 0 : l.proteinG) }), { calories: 0, proteinG: 0 });
            return (
              <Card key={cat.id}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold uppercase tracking-wide text-bone">{cat.label}</h2>
                    <p className="text-[11px] text-steel">{Math.round(t.calories)} kcal · {frac(t.proteinG)} g protein</p>
                  </div>
                  <div className="flex gap-1.5">
                    {logs.length > 0 && <Btn variant="subtle" className="px-2.5 py-1.5 text-[11px]" onClick={() => void saveMealAs(cat.id, logs)}>Save meal</Btn>}
                    <Btn className="px-3 py-1.5 text-xs" onClick={() => setPickerMeal(cat.id)}>+ Add food</Btn>
                  </div>
                </div>
                {logs.length === 0
                  ? <p className="text-[11px] text-steel">Nothing logged yet.</p>
                  : <div className="space-y-1.5">{logs.map((n) => (
                    <button key={n.id} type="button" onClick={() => setEditLog(n)} className="flex w-full items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-left text-xs active:bg-charcoal">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-bone">{n.name}{n.servingQty && n.servingLabel ? <span className="font-normal text-steel"> · {round2(n.servingQty)} {n.servingLabel}</span> : <span className="font-normal text-steel"> × {round2(n.qty)}</span>}</p>
                        <p className="text-[10px] text-steel">
                          {Math.round(n.calories)} kcal{n.macrosKnown === false ? ' · macros not set' : ` · P ${frac(n.proteinG)} g · C ${frac(n.carbsG)} g · F ${frac(n.fatG)} g`}
                          {n.grams ? ` · ${Math.round(n.grams)} g` : ''}
                          {n.manual ? ' · manual' : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] font-semibold text-steel">Edit</span>
                    </button>
                  ))}</div>}
              </Card>
            );
          })}
        </>
      )}

      {tab === 'insights' && <InsightsTab logs={s.nutrition} endKey={date} targets={targets} />}

      {tab === 'plan' && (
        <MealPlanTab
          onLogMeal={async (mk, items, logDate) => {
            if (items.length === 0) return;
            try { await addNutrition(logDate, mk, items); toast(`Added ${items.length} item(s) to ${mealLabel(mk)}.`); }
            catch (err) { toast(err instanceof Error ? err.message : 'Could not add the meal.'); }
          }}
        />
      )}

      {tab === 'library' && (
        <LibraryTab
          targetDate={date}
          onAddFoods={async (mk, items) => {
            try { await addNutrition(date, mk, items); toast(`Added ${items.length} item(s) to ${mealLabel(mk)}.`); }
            catch (err) { toast(err instanceof Error ? err.message : 'Could not log the food.'); }
          }}
        />
      )}

      {pickerMeal && (
        <FoodPickerSheet
          date={date}
          meal={pickerMeal}
          onClose={() => setPickerMeal(null)}
          onAdded={(count) => { toast(`Added ${count} item(s) to ${mealLabel(pickerMeal)}.`); setPickerMeal(null); }}
        />
      )}

      {editLog && <EditLogSheet log={editLog} date={date} onClose={() => setEditLog(null)} />}
      {targetsOpen && <TargetsSheet estimate={estimate} current={s.nutritionTargets} onClose={() => setTargetsOpen(false)} />}

      <Notice tone="warn">This is general nutrition information, not medical or dietetic advice. Food values are estimates. If you have a health condition, food allergy or eating concern, speak to a doctor or registered dietitian.</Notice>
      {!profile && <Empty title="Add your body details" text="Calorie and protein targets come from age, sex, height, weight and goal in your profile." action={<Btn onClick={() => go('onboarding')}>Edit profile</Btn>} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------------
function InsightsTab({ logs, endKey, targets }: { logs: NutritionLog[]; endKey: string; targets: ReturnType<typeof effectiveTargets> }) {
  const hist = useMemo(() => dailyHistory(logs, endKey, 7), [logs, endKey]);
  const avg = weeklyAverage(logs, endKey, 7);
  const maxCal = Math.max(targets.calories ?? 2000, ...hist.map((h) => h.calories), 1);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Days logged" value={`${avg.daysLogged} / 7`} sub="Last 7 days" tone={avg.daysLogged >= 5 ? 'good' : undefined} />
        <Stat label="Average calories" value={`${avg.avgCalories}`} sub={targets.calories ? `Target ${targets.calories} kcal` : 'Per logged day'} />
        <Stat label="Average protein" value={`${avg.avgProteinG} g`} sub={targets.proteinG ? `Target ${targets.proteinG} g` : 'Per logged day'} />
        <Stat label="Entries" value={`${logs.length}`} sub="All time in view" />
      </div>
      <Card>
        <SectionTitle>Calories, last 7 days</SectionTitle>
        <div className="space-y-1.5">
          {hist.map((h) => (
            <div key={h.date} className="flex items-center gap-2 text-[11px]">
              <span className="w-16 shrink-0 text-steel">{h.date.slice(5)}</span>
              <div className="min-w-0 flex-1"><ProgressBar value={h.calories} max={maxCal} color={targets.calories && h.calories > targets.calories * 1.1 ? '#D9A66B' : '#C6F24E'} /></div>
              <span className="tnum w-20 shrink-0 text-right text-silver">{h.logged ? `${h.calories} kcal` : '—'}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <SectionTitle>Protein, last 7 days</SectionTitle>
        <div className="space-y-1.5">
          {hist.map((h) => (
            <div key={h.date} className="flex items-center gap-2 text-[11px]">
              <span className="w-16 shrink-0 text-steel">{h.date.slice(5)}</span>
              <div className="min-w-0 flex-1"><ProgressBar value={h.proteinG} max={Math.max(targets.proteinG ?? 100, ...hist.map((x) => x.proteinG), 1)} color="#5F9A78" /></div>
              <span className="tnum w-20 shrink-0 text-right text-silver">{h.logged ? `${h.proteinG} g` : '—'}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <SectionTitle>How targets are made</SectionTitle>
        <p className="text-xs leading-relaxed text-silver">Targets start from the Mifflin-St Jeor estimate for your age, sex, height, weight, activity and goal. Protein is based on body weight. You can replace any target with your own value. Manual adjustments with only calories do not add invented protein, carbs or fat. Missing fibre values are not treated as zero.</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Targets sheet
// ---------------------------------------------------------------------------
function TargetsSheet({ estimate, current, onClose }: { estimate: ReturnType<typeof macroTargets>; current: NutritionTargets | null; onClose: () => void }) {
  const [cal, setCal] = useState(current?.calories != null ? String(current.calories) : '');
  const [pro, setPro] = useState(current?.proteinG != null ? String(current.proteinG) : '');
  const [carb, setCarb] = useState(current?.carbsG != null ? String(current.carbsG) : '');
  const [fat, setFat] = useState(current?.fatG != null ? String(current.fatG) : '');
  const [fib, setFib] = useState(current?.fiberG != null ? String(current.fiberG) : '');
  const [water, setWater] = useState(current?.waterMl != null ? String(current.waterMl) : '');
  const [busy, setBusy] = useState(false);
  const save = async (reset = false) => {
    setBusy(true);
    try {
      await saveNutritionTargets(reset ? {} : { calories: optNum(cal), proteinG: optNum(pro), carbsG: optNum(carb), fatG: optNum(fat), fiberG: optNum(fib), waterMl: optNum(water) });
      toast(reset ? 'Targets reset to the profile estimate.' : 'Targets saved.');
      onClose();
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not save targets.'); }
    finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose} title="Personal targets">
      <p className="mb-3 text-xs text-steel">Leave a field empty to use the estimate. Estimate: {estimate.calories ?? '—'} kcal, {estimate.proteinG ?? '—'} g protein, {estimate.carbsG ?? '—'} g carbs, {estimate.fatG ?? '—'} g fat, {estimate.fiberG ?? '—'} g fibre, {estimate.waterMl ?? '—'} ml water.</p>
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="Calories (kcal)"><input aria-label="Target calories" type="number" inputMode="numeric" className={inputCls} placeholder={estimate.calories != null ? String(estimate.calories) : '—'} value={cal} onChange={(e) => setCal(e.target.value)} /></Field>
        <Field label="Protein (g)"><input aria-label="Target protein" type="number" inputMode="decimal" className={inputCls} placeholder={estimate.proteinG != null ? String(estimate.proteinG) : '—'} value={pro} onChange={(e) => setPro(e.target.value)} /></Field>
        <Field label="Carbs (g)"><input type="number" inputMode="decimal" className={inputCls} placeholder={estimate.carbsG != null ? String(estimate.carbsG) : '—'} value={carb} onChange={(e) => setCarb(e.target.value)} /></Field>
        <Field label="Fat (g)"><input type="number" inputMode="decimal" className={inputCls} placeholder={estimate.fatG != null ? String(estimate.fatG) : '—'} value={fat} onChange={(e) => setFat(e.target.value)} /></Field>
        <Field label="Fibre (g)"><input type="number" inputMode="decimal" className={inputCls} placeholder={estimate.fiberG != null ? String(estimate.fiberG) : '—'} value={fib} onChange={(e) => setFib(e.target.value)} /></Field>
        <Field label="Water (ml)"><input type="number" inputMode="numeric" className={inputCls} placeholder={estimate.waterMl != null ? String(estimate.waterMl) : '—'} value={water} onChange={(e) => setWater(e.target.value)} /></Field>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn onClick={() => void save(false)} disabled={busy}>{busy ? 'Saving…' : 'Save targets'}</Btn>
        <Btn variant="outline" onClick={() => void save(true)} disabled={busy}>Reset to estimate</Btn>
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Edit food log
// ---------------------------------------------------------------------------
function EditLogSheet({ log, date, onClose }: { log: NutritionLog; date: string; onClose: () => void }) {
  const [meal, setMeal] = useState<MealKey>(mealKey(log.meal));
  const [logDate, setLogDate] = useState(log.date || date);
  const [name, setName] = useState(log.name);
  const [qty, setQty] = useState(String(log.servingQty ?? log.qty ?? 1));
  const [label, setLabel] = useState(log.servingLabel ?? 'serving');
  const [cal, setCal] = useState(String(log.calories));
  const [pro, setPro] = useState(log.macrosKnown === false ? '' : String(log.proteinG));
  const [carb, setCarb] = useState(log.macrosKnown === false ? '' : String(log.carbsG));
  const [fat, setFat] = useState(log.macrosKnown === false ? '' : String(log.fatG));
  const [note, setNote] = useState(log.note ?? '');
  const [busy, setBusy] = useState(false);
  const unknown = log.macrosKnown === false;

  const save = async () => {
    const c = optNum(cal);
    if (c === null || c < 0) { toast('Enter calories.'); return; }
    const p = optNum(pro); const cb = optNum(carb); const f = optNum(fat);
    const macrosKnown = unknown ? false : !(p === null && cb === null && f === null);
    setBusy(true);
    try {
      await updateNutrition(log.id, {
        date: logDate, meal, name: name.trim() || log.name, qty: optNum(qty) ?? 1, servingQty: optNum(qty) ?? 1, servingLabel: label.trim() || 'serving',
        calories: c, proteinG: macrosKnown ? (p ?? 0) : 0, carbsG: macrosKnown ? (cb ?? 0) : 0, fatG: macrosKnown ? (f ?? 0) : 0,
        macrosKnown, note: note.trim() || undefined,
      });
      toast('Entry updated.');
      onClose();
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not update the entry.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm(`Delete "${log.name}"?`)) return;
    setBusy(true);
    try { await deleteNutrition(log.id); toast('Entry deleted.'); onClose(); }
    catch (err) { toast(err instanceof Error ? err.message : 'Could not delete.'); }
    finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose} title="Edit food entry">
      <div className="space-y-2.5">
        <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Meal">
            <select className={inputCls} value={meal} onChange={(e) => setMeal(e.target.value as MealKey)}>{MEAL_CATEGORIES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
          </Field>
          <Field label="Date"><input type="date" className={inputCls} value={logDate} onChange={(e) => setLogDate(e.target.value)} /></Field>
          <Field label="Quantity"><input type="number" inputMode="decimal" step="0.25" min="0" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
          <Field label="Serving"><input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
        </div>
        <Field label="Calories (kcal)"><input type="number" inputMode="decimal" aria-label="Entry calories" className={inputCls} value={cal} onChange={(e) => setCal(e.target.value)} /></Field>
        {unknown ? (
          <Notice tone="info">This is a calorie-only manual entry. Protein, carbs and fat are unknown and are not counted in totals.</Notice>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <Field label="Protein (g)"><input type="number" inputMode="decimal" className={inputCls} value={pro} onChange={(e) => setPro(e.target.value)} /></Field>
            <Field label="Carbs (g)"><input type="number" inputMode="decimal" className={inputCls} value={carb} onChange={(e) => setCarb(e.target.value)} /></Field>
            <Field label="Fat (g)"><input type="number" inputMode="decimal" className={inputCls} value={fat} onChange={(e) => setFat(e.target.value)} /></Field>
          </div>
        )}
        <Field label="Note (optional)"><input className={inputCls} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-2 pt-1">
          <Btn onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Btn>
          <Btn variant="danger" onClick={() => void remove()} disabled={busy}>Delete</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Food picker sheet (search, recent, favourites, my foods, detail, cart, manual)
// ---------------------------------------------------------------------------
type PickerView = 'list' | 'detail' | 'manual';

function FoodPickerSheet({ date, meal, onClose, onAdded }: { date: string; meal: MealKey; onClose: () => void; onAdded: (count: number) => void }) {
  const s = useApp();
  const [view, setView] = useState<PickerView>('list');
  const [source, setSource] = useState<'search' | 'recent' | 'fav' | 'mine'>('search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoodItem[]>([]);
  const [total, setTotal] = useState(0);
  const [attribution, setAttribution] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [food, setFood] = useState<FoodItem | null>(null);
  const [servingIdx, setServingIdx] = useState(0);
  const [qty, setQty] = useState('1');
  const [cart, setCart] = useState<LogDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const reqId = useRef(0);
  const autoOpenedRef = useRef('');

  // Manual adjustment fields
  const [mName, setMName] = useState('Manual adjustment');
  const [mCal, setMCal] = useState('');
  const [mPro, setMPro] = useState('');
  const [mCarb, setMCarb] = useState('');
  const [mFat, setMFat] = useState('');

  const favKeys = useMemo(() => new Set(s.foodFavorites.map((f) => f.key)), [s.foodFavorites]);
  const myFoods = useMemo(() => s.customFoods.map(customFoodToFoodItem), [s.customFoods]);

  const parsedQuery = useMemo(() => parseFoodText(query), [query]);

  // Search (debounced) when in search source. Natural-language input such as "2 eggs" is parsed first.
  useEffect(() => {
    if (view !== 'list' || source !== 'search') return;
    const id = ++reqId.current;
    setLoading(true); setErr(null);
    const parsed = parseFoodText(query);
    const term = parsed ? `${parsed.preparation && !parsed.name.includes(parsed.preparation) ? parsed.preparation + ' ' : ''}${parsed.name}`.trim() : query.trim();
    if (!parsed) autoOpenedRef.current = '';
    const timer = window.setTimeout(() => {
      searchFoods(term, { limit: 40, diet: s.profile?.dietPreference === 'veg' ? 'veg' : s.profile?.dietPreference })
        .then((res) => {
          if (id !== reqId.current) return;
          setResults(res.foods); setTotal(res.total); setAttribution(res.attribution);
          // Show the interpreted food and portion for confirmation before the user adds it.
          if (parsed && res.foods.length > 0 && autoOpenedRef.current !== query.trim()) {
            autoOpenedRef.current = query.trim();
            const first = res.foods[0];
            setFood(first); setServingIdx(Math.max(0, servingIndexForUnit(first, parsed.unit))); setQty(String(parsed.qty)); setView('detail');
          }
        })
        .catch((e) => { if (id !== reqId.current) return; setErr(e instanceof Error ? e.message : 'Search failed.'); setResults([]); })
        .finally(() => { if (id === reqId.current) setLoading(false); });
    }, term ? 220 : 0);
    return () => { window.clearTimeout(timer); };
  }, [view, source, query, s.profile?.dietPreference]);

  const recentFoods = useMemo(() => {
    const seen = new Set<string>(); const out: { id: string; name: string }[] = [];
    for (const l of s.nutrition) { if (l.foodId && !seen.has(l.foodId)) { seen.add(l.foodId); out.push({ id: l.foodId, name: l.name }); } if (out.length >= 30) break; }
    return out;
  }, [s.nutrition]);

  const openFood = (f: FoodItem, opts?: { qty?: string; unit?: string }) => {
    setFood(f);
    setServingIdx(opts?.unit ? Math.max(0, servingIndexForUnit(f, opts.unit)) : Math.max(0, defaultServingIndex(f)));
    setQty(opts?.qty ?? '1');
    setView('detail');
  };
  const openRecent = async (id: string) => {
    const local = myFoods.find((f) => f.id === id);
    if (local) { openFood(local); return; }
    setErr(null); setLoading(true);
    try { openFood(await getFood(id)); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not load this food. Search for it instead.'); }
    finally { setLoading(false); }
  };
  const toggleFav = async (f: FoodItem) => {
    try {
      if (favKeys.has(f.id)) { await removeFoodFavorite(f.id); toast('Removed from favourites.'); }
      else { await addFoodFavorite(f.id, f.name); toast('Added to favourites.'); }
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not update favourites.'); }
  };

  let currentDraft: LogDraft | null = null;
  if (food) {
    const opts = servingOptions(food);
    const opt = opts[Math.max(0, Math.min(opts.length - 1, servingIdx))] ?? opts[0];
    const q = Math.max(0, Number(qty) || 0);
    const grams = gramsForServing(food, servingIdx, q);
    const nut = nutrientsForGrams(food, grams);
    if (q > 0) {
      currentDraft = {
        foodId: food.id, name: food.custom ? food.name : food.name, qty: round2(q), servingQty: round2(q), servingLabel: opt.unit, grams: Math.round(grams * 10) / 10,
        calories: Math.round(nut.calories), proteinG: nut.proteinG, carbsG: nut.carbsG, fatG: nut.fatG,
        fiberG: nut.fiberG, sugarG: nut.sugarG, satFatG: nut.satFatG, sodiumMg: nut.sodiumMg, source: food.custom ? 'custom' : 'db', macrosKnown: true,
      };
    }
  }

  const addCurrentToCart = () => {
    const q = Number(qty);
    if (!food || !currentDraft) { toast('Enter a quantity above zero.'); return; }
    if (!Number.isFinite(q) || q <= 0 || q > 500) { toast('Enter a quantity between 0.1 and 500.'); return; }
    setCart((c) => [...c, currentDraft!]);
    toast(`${food.name} added to this meal list.`);
    setView('list');
  };

  const addManualToCart = () => {
    const c = optNum(mCal);
    if (c === null || c < 0) { toast('Enter calories for the manual entry.'); return; }
    const p = optNum(mPro); const cb = optNum(mCarb); const f = optNum(mFat);
    const known = !(p === null && cb === null && f === null);
    setCart((cur) => [...cur, {
      name: mName.trim() || 'Manual adjustment', qty: 1, servingQty: 1, servingLabel: 'entry', calories: c,
      proteinG: known ? (p ?? 0) : 0, carbsG: known ? (cb ?? 0) : 0, fatG: known ? (f ?? 0) : 0,
      source: 'manual', manual: true, macrosKnown: known,
    }]);
    setMName('Manual adjustment'); setMCal(''); setMPro(''); setMCarb(''); setMFat('');
    toast('Manual entry added to this meal list.');
    setView('list');
  };

  const submitCart = async () => {
    if (cart.length === 0) return;
    setBusy(true);
    try {
      await addNutrition(date, meal, cart);
      onAdded(cart.length);
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not log the food.'); }
    finally { setBusy(false); }
  };

  const cartTotals = cart.reduce((t, i) => ({ calories: t.calories + i.calories, proteinG: t.proteinG + (i.macrosKnown === false ? 0 : i.proteinG) }), { calories: 0, proteinG: 0 });

  return (
    <Sheet open onClose={onClose} title={`Add to ${mealLabel(meal)} · ${date}`}>
      {view === 'list' && (
        <div className="space-y-3">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            <Chip active={source === 'search'} onClick={() => setSource('search')}>Search</Chip>
            <Chip active={source === 'recent'} onClick={() => setSource('recent')}>Recent</Chip>
            <Chip active={source === 'fav'} onClick={() => setSource('fav')}>Favourites</Chip>
            <Chip active={source === 'mine'} onClick={() => setSource('mine')}>My foods</Chip>
          </div>
          {source === 'search' && (
            <>
              <input autoFocus className={inputCls} placeholder="Search foods or type 2 eggs, 200g rice, 1 bowl dal" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search foods" />
              {parsedQuery && <p className="text-[11px] text-lime">Interpreted: {parsedQuery.qty} × {parsedQuery.unit ?? 'serving'} · {parsedQuery.name}{parsedQuery.preparation ? ` (${parsedQuery.preparation})` : ''}. Check the food and serving below.</p>}
              {loading && <p className="text-[11px] text-steel">Searching…</p>}
              {err && <Notice tone="error">{err}</Notice>}
              {!loading && !err && (
                <p className="text-[10px] text-steel">{total} food(s) match{query ? ` "${query}"` : ''}. Showing up to 40{total > results.length ? ' — type more to narrow.' : '.'} {attribution}</p>
              )}
              <div className="space-y-1.5">
                {results.map((f) => (
                  <div key={f.id} className="flex items-center gap-2 rounded-lg bg-carbon px-3 py-2">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => openFood(f)}>
                      <p className="truncate text-xs font-semibold text-bone">{f.name}{f.brand ? <span className="font-normal text-steel"> · {f.brand}</span> : null}</p>
                      <p className="text-[10px] text-steel">{Math.round(f.per100.kcal)} kcal · P {frac(f.per100.proteinG)} g · C {frac(f.per100.carbsG)} g · F {frac(f.per100.fatG)} g per 100 {f.category === 'beverages' ? 'ml' : 'g'}</p>
                    </button>
                    <button type="button" aria-label={favKeys.has(f.id) ? 'Remove from favourites' : 'Add to favourites'} className={`shrink-0 px-1 text-base ${favKeys.has(f.id) ? 'text-lime' : 'text-steel'}`} onClick={() => void toggleFav(f)}>{favKeys.has(f.id) ? '★' : '☆'}</button>
                  </div>
                ))}
                {!loading && results.length === 0 && !err && <p className="text-xs text-steel">No food found. Try a shorter word, check the spelling, or add a custom food in My foods.</p>}
              </div>
            </>
          )}
          {source === 'recent' && (
            <div className="space-y-1.5">
              {err && <Notice tone="error">{err}</Notice>}
              {recentFoods.length === 0 && <p className="text-xs text-steel">No recent foods yet. Foods you log will show here.</p>}
              {recentFoods.map((f) => (
                <button key={f.id} type="button" onClick={() => void openRecent(f.id)} className="block w-full rounded-lg bg-carbon px-3 py-2 text-left text-xs font-semibold text-bone active:bg-charcoal">{f.name}</button>
              ))}
            </div>
          )}
          {source === 'fav' && (
            <div className="space-y-1.5">
              {s.foodFavorites.length === 0 && <p className="text-xs text-steel">No favourites yet. Tap the star on a food to save it here.</p>}
              {s.foodFavorites.map((f) => (
                <div key={f.key} className="flex items-center gap-2 rounded-lg bg-carbon px-3 py-2">
                  <button type="button" className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-bone" onClick={() => void openRecent(f.key)}>{f.name || f.key}</button>
                  <button type="button" aria-label={`Remove ${f.name} from favourites`} className="text-base text-lime" onClick={() => void removeFoodFavorite(f.key).catch(() => toast('Could not update favourites.'))}>★</button>
                </div>
              ))}
            </div>
          )}
          {source === 'mine' && (
            <div className="space-y-1.5">
              {myFoods.length === 0 && <p className="text-xs text-steel">No custom foods yet. Open the My foods tab to create one.</p>}
              {myFoods.map((f) => (
                <button key={f.id} type="button" onClick={() => openFood(f)} className="block w-full rounded-lg bg-carbon px-3 py-2 text-left active:bg-charcoal">
                  <p className="truncate text-xs font-semibold text-bone">{f.name}</p>
                  <p className="text-[10px] text-steel">{Math.round(f.per100.kcal)} kcal · P {frac(f.per100.proteinG)} g per 100 g · custom food</p>
                </button>
              ))}
            </div>
          )}

          {cart.length > 0 && (
            <div className="rounded-xl border border-lime/40 bg-lime/5 p-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-lime">This meal list · {cart.length} item(s)</p>
              <div className="space-y-1">
                {cart.map((it, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-bone">{it.name} <span className="text-steel">· {it.servingQty ?? it.qty} {it.servingLabel}{it.macrosKnown === false ? ' · macros unknown' : ''}</span></span>
                    <span className="flex shrink-0 items-center gap-2"><span className="tnum text-steel">{Math.round(it.calories)} kcal</span><button type="button" className="text-error" aria-label={`Remove ${it.name}`} onClick={() => setCart((c) => c.filter((_, j) => j !== i))}>×</button></span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-silver">Total: {Math.round(cartTotals.calories)} kcal · {frac(cartTotals.proteinG)} g protein (unknown macros excluded)</p>
              <Btn className="mt-2 w-full" onClick={() => void submitCart()} disabled={busy}>{busy ? 'Adding…' : `Add ${cart.length} item(s) to ${mealLabel(meal)}`}</Btn>
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <Btn variant="outline" className="text-xs" onClick={() => setView('manual')}>Manual calories / custom entry</Btn>
            <Btn variant="ghost" onClick={onClose}>Close</Btn>
          </div>
        </div>
      )}

      {view === 'detail' && food && (
        <div className="space-y-3">
          <button type="button" className="text-xs font-semibold text-lime" onClick={() => setView('list')}>‹ Back to list</button>
          <div>
            <h3 className="text-base font-bold text-bone">{food.name}</h3>
            <p className="text-[11px] text-steel">{food.brand ? `${food.brand} · ` : ''}{food.category} · {food.source}</p>
            <button type="button" className="mt-1 text-xs font-semibold text-lime" onClick={() => void toggleFav(food)}>{favKeys.has(food.id) ? '★ In favourites' : '☆ Add to favourites'}</button>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {[{ l: 'kcal', v: food.per100.kcal }, { l: 'Protein', v: food.per100.proteinG }, { l: 'Carbs', v: food.per100.carbsG }, { l: 'Fat', v: food.per100.fatG }].map((x) => (
              <div key={x.l} className="rounded-lg bg-carbon px-1 py-1.5"><p className="tnum text-sm font-bold text-bone">{Math.round(x.v * 10) / 10}</p><p className="text-[9px] uppercase text-steel">{x.l} /100</p></div>
            ))}
          </div>
          <Field label="Serving unit">
            <select className={inputCls} value={servingIdx} onChange={(e) => setServingIdx(Number(e.target.value))}>
              {servingOptions(food).map((o, i) => <option key={i} value={i}>{o.unit === 'g' || o.unit === 'ml' ? `${o.unit} (${o.grams} ${o.unit})` : `1 ${o.unit} (${o.grams} g)`}</option>)}
            </select>
          </Field>
          <Field label="Quantity">
            <div className="flex items-center gap-2">
              <Btn variant="subtle" className="px-3 py-2" ariaLabel="Decrease quantity" onClick={() => { const cur = Number(qty) || 0; setQty(String(Math.max(0.25, Math.round((cur - (cur > 2 ? 0.5 : 0.25)) * 4) / 4))); }}>−</Btn>
              <input type="number" inputMode="decimal" min="0" step="0.25" className={`${inputCls} text-center`} value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity" />
              <Btn variant="subtle" className="px-3 py-2" ariaLabel="Increase quantity" onClick={() => { const cur = Number(qty) || 0; setQty(String(Math.round((cur + (cur >= 2 ? 0.5 : 0.25)) * 4) / 4)); }}>+</Btn>
            </div>
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {[0.5, 1, 1.5, 2, 3].map((p) => <Chip key={p} active={Number(qty) === p} onClick={() => setQty(String(p))}>{p}×</Chip>)}
          </div>
          {currentDraft ? (
            <div className="rounded-xl bg-carbon p-3 text-xs">
              <p className="text-[10px] uppercase tracking-wider text-steel">This portion{currentDraft.grams ? ` · ${currentDraft.grams} ${food.category === 'beverages' ? 'ml' : 'g'}` : ''}</p>
              <p className="mt-1 text-base font-bold text-bone">{Math.round(currentDraft.calories)} kcal</p>
              <p className="text-silver">Protein {frac(currentDraft.proteinG)} g · Carbs {frac(currentDraft.carbsG)} g · Fat {frac(currentDraft.fatG)} g</p>
              {(currentDraft.fiberG != null || currentDraft.sugarG != null || currentDraft.sodiumMg != null) && (
                <p className="mt-0.5 text-[10px] text-steel">
                  {currentDraft.fiberG != null ? `Fibre ${frac(currentDraft.fiberG)} g · ` : ''}
                  {currentDraft.sugarG != null ? `Sugar ${frac(currentDraft.sugarG)} g · ` : ''}
                  {currentDraft.sodiumMg != null ? `Sodium ${Math.round(currentDraft.sodiumMg)} mg` : ''}
                </p>
              )}
            </div>
          ) : <Notice tone="warn">Enter a quantity above zero.</Notice>}
          <Btn className="w-full" onClick={addCurrentToCart}>Add to meal list</Btn>
          <Btn variant="ghost" className="w-full" onClick={() => setView('list')}>Back</Btn>
        </div>
      )}

      {view === 'manual' && (
        <div className="space-y-2.5">
          <button type="button" className="text-xs font-semibold text-lime" onClick={() => setView('list')}>‹ Back</button>
          <Notice tone="info">Use this for restaurant food, hostels meals or anything not in the database. If you enter only calories, protein, carbs and fat are marked unknown and are not counted in totals.</Notice>
          <Field label="Name"><input aria-label="Manual name" className={inputCls} value={mName} onChange={(e) => setMName(e.target.value)} /></Field>
          <Field label="Calories (kcal)"><input aria-label="Manual calories" type="number" inputMode="decimal" className={inputCls} value={mCal} onChange={(e) => setMCal(e.target.value)} placeholder="e.g. 450" /></Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Protein (g)"><input aria-label="Manual protein" type="number" inputMode="decimal" className={inputCls} value={mPro} onChange={(e) => setMPro(e.target.value)} placeholder="optional" /></Field>
            <Field label="Carbs (g)"><input aria-label="Manual carbs" type="number" inputMode="decimal" className={inputCls} value={mCarb} onChange={(e) => setMCarb(e.target.value)} placeholder="optional" /></Field>
            <Field label="Fat (g)"><input aria-label="Manual fat" type="number" inputMode="decimal" className={inputCls} value={mFat} onChange={(e) => setMFat(e.target.value)} placeholder="optional" /></Field>
          </div>
          <Btn className="w-full" onClick={addManualToCart}>Add to meal list</Btn>
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Meal plan tab
// ---------------------------------------------------------------------------
function MealPlanTab({ onLogMeal }: { onLogMeal: (meal: MealKey, items: Record<string, unknown>[], date: string) => Promise<void> }) {
  const s = useApp();
  const pro = hasFeature('meal_planner');
  const today = dayKey(new Date());
  const [budget, setBudget] = useState(String(s.profile?.nutritionBudgetInr ?? 3000));
  const [pDiet, setPDiet] = useState(s.profile?.dietPreference ?? 'veg');
  const [pRestrictions, setPRestrictions] = useState<string[]>(s.profile?.foodRestrictions ?? []);
  const [pHostel, setPHostel] = useState(!!s.profile?.hostelMeals);
  const [provided, setProvided] = useState<MealKey[]>(s.profile?.hostelMeals ? ['breakfast', 'lunch'] : []);
  const [pCooking, setPCooking] = useState(() => { const c = s.profile?.cookingEquipment ?? 'induction'; return c === 'none' ? 'none' : c === 'kitchen' ? 'kitchen' : 'basic'; });
  const [plan, setPlan] = useState<MealPlanResult | null>(null);
  const [planErr, setPlanErr] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const toggleMeal = (m: MealKey) => { setPHostel(true); setProvided((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m])); };

  const runPlan = async () => {
    setPlanning(true); setPlanErr(null);
    const mapped = pRestrictions.map((r) => (r === 'dairy' ? 'lactose' : r === 'egg' ? 'eggs' : r));
    try {
      const res = await planMeal({ budgetInr: Number(budget) || 3000, diet: pDiet, restrictions: mapped, hostelMeals: pHostel, mealsProvided: provided, cooking: pCooking, days: 30 });
      setPlan(res);
    } catch (err) {
      if (err instanceof Error && 'code' in err && (err as { code?: string }).code === 'pro_required') setPlanErr('The meal planner is part of STRIVE Pro. Basic calorie and protein tracking stays free.');
      else setPlanErr(err instanceof Error ? err.message : 'Could not build the meal plan.');
    } finally { setPlanning(false); }
  };

  if (!pro) {
    return (
      <Card>
        <SectionTitle action={<Badge tone="pro">Pro</Badge>}>Meal plan</SectionTitle>
        <div className="space-y-2">
          <p className="text-xs leading-relaxed text-silver">The meal planner builds a 7-day rotating menu, a weekly grocery list and swaps from your budget, diet, restrictions, cooking setup and hostel meals. It shows what your budget can cover for protein and calories, and any shortfall. It is part of STRIVE Pro.</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle>Plan settings</SectionTitle>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label="Monthly food budget (₹)"><input type="number" min="100" max="100000" className={inputCls} value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>
          <Field label="Diet"><select className={inputCls} value={pDiet} onChange={(e) => setPDiet(e.target.value)}>{DIET_PREFERENCES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></Field>
          <Field label="Cooking setup"><select className={inputCls} value={pCooking} onChange={(e) => setPCooking(e.target.value)}>{COOKING_OPTIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field>
          <Field label="Hostel or mess meals">
            <div className="flex gap-2">
              <Chip active={pHostel} onClick={() => { setPHostel(true); if (provided.length === 0) setProvided(['breakfast', 'lunch']); }}>Yes</Chip>
              <Chip active={!pHostel} onClick={() => { setPHostel(false); setProvided([]); }}>No</Chip>
            </div>
          </Field>
        </div>
        {pHostel && (
          <div className="mt-2.5">
            <Field label="Meals provided outside your budget">
              <div className="flex flex-wrap gap-1.5">{MEAL_CATEGORIES.filter((m) => m.id !== 'other').map((m) => <Chip key={m.id} active={provided.includes(m.id)} onClick={() => toggleMeal(m.id)}>{m.short}</Chip>)}</div>
            </Field>
          </div>
        )}
        <div className="mt-2.5">
          <Field label="Restrictions">
            <div className="flex flex-wrap gap-1.5">{RESTRICTIONS.map((r) => <Chip key={r.id} active={pRestrictions.includes(r.id)} onClick={() => setPRestrictions((cur) => toggle(cur, r.id))}>{r.label}</Chip>)}</div>
          </Field>
        </div>
        <Btn className="mt-3 w-full sm:w-auto" onClick={() => void runPlan()} disabled={planning}>{planning ? 'Building plan…' : 'Build my meal plan'}</Btn>
        {planErr && <div className="mt-2"><Notice tone="error">{planErr}</Notice></div>}
      </Card>

      {plan && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Daily budget" value={`₹${plan.dailyBudgetInr}`} sub={`Monthly ₹${plan.monthlyBudgetInr}`} />
            <Stat label="Plan cost" value={`₹${plan.monthlyCost}`} sub={plan.withinBudget ? 'Within budget' : 'Over budget'} tone={plan.withinBudget ? 'good' : 'warn'} />
            <Stat label="Protein covered" value={`${plan.coverage.proteinG} / ${plan.targets.proteinG} g`} sub="Per day" tone={plan.coverage.proteinG >= plan.targets.proteinG * 0.9 ? 'good' : 'warn'} />
            <Stat label="Calories covered" value={`${plan.coverage.calories} / ${plan.targets.calories}`} sub="kcal per day" />
          </div>
          {plan.estimates && !plan.estimates.completeProfile && <Notice tone="info">Your profile is missing body details, so the plan uses general adult targets. Add age, sex, height and weight in your profile for a personal estimate.</Notice>}
          {plan.shortfall && <Notice tone="warn">{plan.shortfall.note}</Notice>}

          {plan.schedule && plan.schedule.length > 0 && (
            <Card>
              <SectionTitle>7-day menu</SectionTitle>
              <div className="space-y-2">
                {plan.schedule.map((d) => (
                  <details key={d.day} className="rounded-xl border border-line/70 bg-carbon px-3 py-2" open={d.day === 1}>
                    <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-bone">Day {d.day}</summary>
                    <div className="mt-2 space-y-2">
                      {d.meals.map((m) => {
                        const mk = mealKey(m.slot);
                        const items = m.items.map((it) => ({
                          name: it.name, qty: it.qty, servingQty: it.qty, servingLabel: it.unit, grams: it.grams, calories: it.calories, proteinG: it.proteinG,
                          carbsG: it.carbsG, fatG: it.fatG, source: 'db', macrosKnown: true,
                        }));
                        return (
                          <div key={m.slot} className="rounded-lg border border-line/60 bg-graphite px-2.5 py-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold text-lime">{mealLabel(m.slot)}{m.provided ? ' · provided' : ''}</p>
                                {m.provided ? <p className="text-[11px] text-steel">{m.note ?? 'Provided meal. Not counted in budget.'}</p> : (
                                  <p className="text-[11px] text-silver">{m.items.map((i) => `${i.name} (${i.qty} ${i.unit})`).join(', ')}</p>
                                )}
                                {!m.provided && <p className="text-[10px] text-steel">{m.calories} kcal · {m.proteinG} g protein · ₹{round2(m.costInr)}</p>}
                              </div>
                              {!m.provided && items.length > 0 && (
                                <Btn variant="subtle" className="shrink-0 px-2 py-1 text-[10px]" disabled={adding === `d${d.day}-${m.slot}`} onClick={async () => {
                                  setAdding(`d${d.day}-${m.slot}`);
                                  try { await onLogMeal(mk, items, today); } finally { setAdding(null); }
                                }}>I ate this</Btn>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-steel">The “I ate this” button adds that meal to today’s diary. Portions are estimates; edit the entries in the diary if needed.</p>
            </Card>
          )}

          <Card>
            <SectionTitle>Daily foods</SectionTitle>
            <div className="space-y-1.5">{plan.items.map((it) => (
              <div key={it.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                <div className="min-w-0"><p className="truncate font-semibold text-bone">{it.name} <span className="font-normal text-steel">· {it.qtyPerDay} {it.unit} per day</span></p><p className="text-[10px] text-steel">{it.proteinG} g protein · {it.calories} kcal · ₹{it.costPerDay}/day</p></div>
                <span className="tnum shrink-0 text-steel">₹{it.monthlyCost}/mo</span>
              </div>
            ))}</div>
          </Card>

          {plan.groceryList && plan.groceryList.length > 0 && (
            <Card>
              <SectionTitle>Weekly grocery list</SectionTitle>
              <div className="space-y-1">
                {plan.groceryList.map((g, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-1.5 text-xs">
                    <span className="min-w-0 truncate text-bone">{g.name}</span>
                    <span className="tnum shrink-0 text-steel">{g.qty} {g.unit} · ₹{g.weeklyCostInr}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {plan.swaps && plan.swaps.length > 0 && (
            <Card>
              <SectionTitle>Affordable swaps</SectionTitle>
              <div className="space-y-1.5">
                {plan.swaps.map((sw, i) => (
                  <div key={i} className="rounded-lg bg-carbon px-3 py-2 text-xs">
                    <p className="font-semibold text-bone">{sw.from} → {sw.to}</p>
                    <p className="text-[10px] text-steel">{sw.nutritionNote} · {sw.estimatedCostNote}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {plan.mealIdeas.length > 0 && (
            <Card>
              <SectionTitle>Meal ideas</SectionTitle>
              <ul className="list-disc space-y-1 pl-4 text-xs text-silver">{plan.mealIdeas.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </Card>
          )}
          <p className="text-[10px] leading-relaxed text-steel">{plan.note}</p>
        </>
      )}
      {!plan && <Empty title="No plan yet" text="Set your budget and preferences, then build a plan to see a 7-day menu, a weekly grocery list and swaps." />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// My foods library: custom foods, recipes, saved meals
// ---------------------------------------------------------------------------
type LibTab = 'custom' | 'recipes' | 'meals';

function LibraryTab({ targetDate, onAddFoods }: { targetDate: string; onAddFoods: (meal: MealKey, items: Record<string, unknown>[]) => Promise<void> }) {
  const s = useApp();
  const [lib, setLib] = useState<LibTab>('custom');
  const [editFood, setEditFood] = useState<CustomFood | 'new' | null>(null);
  const [editRecipe, setEditRecipe] = useState<Recipe | 'new' | null>(null);
  const [logMeal, setLogMeal] = useState<MealKey>('breakfast');

  return (
    <div className="space-y-3">
      <Tabs<LibTab> value={lib} onChange={setLib} items={[{ id: 'custom', label: `Custom foods (${s.customFoods.length})` }, { id: 'recipes', label: `Recipes (${s.recipes.length})` }, { id: 'meals', label: `Saved meals (${s.savedMeals.length})` }]} />

      {lib === 'custom' && (
        <Card>
          <SectionTitle action={<Btn className="px-3 py-1.5 text-xs" onClick={() => setEditFood('new')}>+ New food</Btn>}>Custom foods</SectionTitle>
          {s.customFoods.length === 0
            ? <p className="text-xs text-steel">No custom foods yet. Add packaged foods or home dishes with their label values.</p>
            : <div className="space-y-1.5">{s.customFoods.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                <div className="min-w-0"><p className="truncate font-semibold text-bone">{c.name}{c.brand ? <span className="font-normal text-steel"> · {c.brand}</span> : null}</p><p className="text-[10px] text-steel">{Math.round(c.per100.kcal)} kcal · P {frac(c.per100.proteinG)} g per 100 g · serving {c.servingLabel} ({c.servingGrams} g)</p></div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" className="text-[10px] font-semibold text-lime" onClick={() => setEditFood(c)}>Edit</button>
                  <button type="button" className="text-[10px] font-semibold text-error" onClick={() => { if (window.confirm(`Delete "${c.name}"?`)) void deleteCustomFood(c.id).catch(() => toast('Could not delete.')); }}>Delete</button>
                </div>
              </div>
            ))}</div>}
        </Card>
      )}

      {lib === 'recipes' && (
        <Card>
          <SectionTitle action={<Btn className="px-3 py-1.5 text-xs" onClick={() => setEditRecipe('new')}>+ New recipe</Btn>}>Recipes</SectionTitle>
          {s.recipes.length === 0
            ? <p className="text-xs text-steel">No recipes yet. Build a recipe from ingredients and log one serving to your diary.</p>
            : <div className="space-y-2">{s.recipes.map((r) => {
              const t = recipeTotals(r);
              return (
                <div key={r.id} className="rounded-lg bg-carbon px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate font-semibold text-bone">{r.name}</p>
                    <div className="flex shrink-0 gap-2">
                      <button type="button" className="text-[10px] font-semibold text-lime" onClick={() => setEditRecipe(r)}>Edit</button>
                      <button type="button" className="text-[10px] font-semibold text-error" onClick={() => { if (window.confirm(`Delete "${r.name}"?`)) void deleteRecipe(r.id).catch(() => toast('Could not delete.')); }}>Delete</button>
                    </div>
                  </div>
                  <p className="mt-0.5 text-[10px] text-steel">{r.servings} serving(s) · per serving: {t.perServing.calories} kcal · P {t.perServing.proteinG} g · C {t.perServing.carbsG} g · F {t.perServing.fatG} g</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <select aria-label={`Meal for ${r.name}`} className="rounded-lg border border-line bg-graphite px-2 py-1 text-[11px] text-bone" value={logMeal} onChange={(e) => setLogMeal(e.target.value as MealKey)}>
                      {MEAL_CATEGORIES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </select>
                    <Btn variant="subtle" className="px-2.5 py-1 text-[11px]" onClick={() => void onAddFoods(logMeal, [{
                      name: r.name, qty: 1, servingQty: 1, servingLabel: `${r.servings > 1 ? `1 of ${r.servings} ` : ''}serving`, grams: undefined,
                      calories: t.perServing.calories, proteinG: t.perServing.proteinG, carbsG: t.perServing.carbsG, fatG: t.perServing.fatG, fiberG: t.perServing.fiberG,
                      source: 'recipe', macrosKnown: true,
                    }]).then(() => toast(`Added 1 serving of ${r.name} to ${mealLabel(logMeal)}.`)).catch((e) => toast(e instanceof Error ? e.message : 'Could not add the recipe.'))}>Log 1 serving</Btn>
                  </div>
                </div>
              );
            })}</div>}
        </Card>
      )}

      {lib === 'meals' && (
        <Card>
          <SectionTitle>Saved meals</SectionTitle>
          {s.savedMeals.length === 0
            ? <p className="text-xs text-steel">No saved meals yet. In the Diary, tap “Save meal” on a meal card to save its foods for reuse.</p>
            : <div className="space-y-2">{s.savedMeals.map((m) => (
              <SavedMealRow key={m.id} mealRec={m} targetDate={targetDate} onAddFoods={onAddFoods} />
            ))}</div>}
        </Card>
      )}

      {editFood && <CustomFoodSheet item={editFood === 'new' ? null : editFood} onClose={() => setEditFood(null)} />}
      {editRecipe && <RecipeSheet item={editRecipe === 'new' ? null : editRecipe} onClose={() => setEditRecipe(null)} />}
    </div>
  );
}

function SavedMealRow({ mealRec, targetDate, onAddFoods }: { mealRec: SavedMeal; targetDate: string; onAddFoods: (meal: MealKey, items: Record<string, unknown>[]) => Promise<void> }) {
  const [meal, setMeal] = useState<MealKey>(mealKey(mealRec.meal));
  const items = mealRec.items.filter((i) => i.name);
  const cals = items.reduce((t, i) => t + (i.calories ?? 0), 0);
  const pro = items.reduce((t, i) => t + (i.macrosKnown === false ? 0 : (i.proteinG ?? 0)), 0);
  return (
    <div className="rounded-lg bg-carbon px-3 py-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate font-semibold text-bone">{mealRec.name}</p>
        <button type="button" className="shrink-0 text-[10px] font-semibold text-error" onClick={() => { if (window.confirm(`Delete "${mealRec.name}"?`)) void deleteSavedMeal(mealRec.id).catch(() => toast('Could not delete.')); }}>Delete</button>
      </div>
      <p className="mt-0.5 text-[10px] text-steel">{items.length} item(s) · {Math.round(cals)} kcal · {frac(pro)} g protein</p>
      <p className="mt-0.5 truncate text-[10px] text-steel">{items.map((i) => i.name).join(', ')}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <select aria-label={`Meal for ${mealRec.name}`} className="rounded-lg border border-line bg-graphite px-2 py-1 text-[11px] text-bone" value={meal} onChange={(e) => setMeal(e.target.value as MealKey)}>
          {MEAL_CATEGORIES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <Btn variant="subtle" className="px-2.5 py-1 text-[11px]" onClick={() => void onAddFoods(meal, items.map((i) => ({ ...i, id: undefined, date: undefined }))).then(() => toast(`Added "${mealRec.name}" to ${mealLabel(meal)} on ${targetDate}.`)).catch((e) => toast(e instanceof Error ? e.message : 'Could not add the meal.'))}>Log to diary</Btn>
      </div>
    </div>
  );
}

function CustomFoodSheet({ item, onClose }: { item: CustomFood | null; onClose: () => void }) {
  const per = item?.per100;
  const [name, setName] = useState(item?.name ?? '');
  const [brand, setBrand] = useState(item?.brand ?? '');
  const [servingLabel, setServingLabel] = useState(item?.servingLabel ?? 'serving');
  const [servingGrams, setServingGrams] = useState(String(item?.servingGrams ?? 100));
  const [basis, setBasis] = useState<'serving' | '100g'>('serving');
  const [kcal, setKcal] = useState('');
  const [pro, setPro] = useState('');
  const [carb, setCarb] = useState('');
  const [fat, setFat] = useState('');
  const [fib, setFib] = useState('');
  const [busy, setBusy] = useState(false);
  const sg = Math.max(1, Number(servingGrams) || 100);
  const scale = basis === 'serving' ? 100 / sg : 1;

  const save = async () => {
    if (!name.trim()) { toast('Enter a food name.'); return; }
    setBusy(true);
    const input = {
      name: name.trim(), brand: brand.trim() || undefined, category: 'custom', servingLabel: servingLabel.trim() || 'serving', servingGrams: sg,
      kcal: (optNum(kcal) ?? 0) * scale, proteinG: (optNum(pro) ?? 0) * scale, carbsG: (optNum(carb) ?? 0) * scale, fatG: (optNum(fat) ?? 0) * scale,
      fiberG: optNum(fib) === null ? null : (optNum(fib) as number) * scale,
    };
    try {
      if (item) { await updateCustomFood(item.id, input); toast('Custom food updated.'); }
      else { await createCustomFood(input); toast('Custom food saved.'); }
      onClose();
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not save the food.'); }
    finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose} title={item ? 'Edit custom food' : 'New custom food'}>
      <div className="space-y-2.5">
        <Field label="Name"><input aria-label="Custom food name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Amul protein lassi" /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Brand (optional)"><input className={inputCls} value={brand} onChange={(e) => setBrand(e.target.value)} /></Field>
          <Field label="Serving name"><input className={inputCls} value={servingLabel} onChange={(e) => setServingLabel(e.target.value)} placeholder="e.g. 1 bottle" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Serving size (g/ml)"><input type="number" inputMode="decimal" className={inputCls} value={servingGrams} onChange={(e) => setServingGrams(e.target.value)} /></Field>
          <Field label="Values are for">
            <select className={inputCls} value={basis} onChange={(e) => setBasis(e.target.value as 'serving' | '100g')}>
              <option value="serving">One serving</option>
              <option value="100g">100 g / 100 ml</option>
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Calories (kcal)"><input aria-label="Custom calories" type="number" inputMode="decimal" className={inputCls} value={kcal} onChange={(e) => setKcal(e.target.value)} /></Field>
          <Field label="Protein (g)"><input aria-label="Custom protein" type="number" inputMode="decimal" className={inputCls} value={pro} onChange={(e) => setPro(e.target.value)} /></Field>
          <Field label="Carbs (g)"><input type="number" inputMode="decimal" className={inputCls} value={carb} onChange={(e) => setCarb(e.target.value)} /></Field>
          <Field label="Fat (g)"><input type="number" inputMode="decimal" className={inputCls} value={fat} onChange={(e) => setFat(e.target.value)} /></Field>
        </div>
        <Field label="Fibre (g, optional)"><input type="number" inputMode="decimal" className={inputCls} value={fib} onChange={(e) => setFib(e.target.value)} /></Field>
        {item && per && <p className="text-[10px] text-steel">Current stored values per 100 g: {Math.round(per.kcal)} kcal, P {frac(per.proteinG)} g. Enter values again to replace them.</p>}
        <div className="flex flex-wrap gap-2 pt-1">
          <Btn onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save food'}</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Sheet>
  );
}

function RecipeSheet({ item, onClose }: { item: Recipe | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [servings, setServings] = useState(String(item?.servings ?? 2));
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>(item?.ingredients ?? []);
  const [ingQuery, setIngQuery] = useState('');
  const [ingResults, setIngResults] = useState<FoodItem[]>([]);
  const [ingErr, setIngErr] = useState<string | null>(null);
  const [ingLoading, setIngLoading] = useState(false);
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [grams, setGrams] = useState('100');
  const [busy, setBusy] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    if (selected || ingQuery.trim().length < 2) { setIngResults([]); return; }
    const id = ++reqId.current;
    setIngLoading(true); setIngErr(null);
    const timer = window.setTimeout(() => {
      searchFoods(ingQuery.trim(), { limit: 12 })
        .then((res) => { if (id === reqId.current) setIngResults(res.foods); })
        .catch((e) => { if (id === reqId.current) { setIngErr(e instanceof Error ? e.message : 'Search failed.'); setIngResults([]); } })
        .finally(() => { if (id === reqId.current) setIngLoading(false); });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [ingQuery, selected]);

  const addIngredient = () => {
    if (!selected) return;
    const g = Number(grams);
    if (!Number.isFinite(g) || g <= 0 || g > 5000) { toast('Enter grams between 1 and 5000.'); return; }
    const nut = nutrientsForGrams(selected, g);
    const opts = servingOptions(selected);
    const unit = opts.find((o) => o.unit === 'g' || o.unit === 'ml')?.unit ?? 'g';
    setIngredients((cur) => [...cur, {
      foodId: selected.id, name: selected.name, qty: Math.round(g * 10) / 10, unit, grams: Math.round(g * 10) / 10,
      calories: nut.calories, proteinG: nut.proteinG, carbsG: nut.carbsG, fatG: nut.fatG, fiberG: nut.fiberG, sugarG: nut.sugarG, satFatG: nut.satFatG, sodiumMg: nut.sodiumMg,
    }]);
    setSelected(null); setIngQuery(''); setGrams('100');
  };

  const recipeForTotals: Recipe = { id: 'tmp', name: name || 'Recipe', servings: Math.max(0.25, Number(servings) || 1), ingredients };
  const totals = recipeTotals(recipeForTotals);

  const save = async () => {
    if (!name.trim()) { toast('Enter a recipe name.'); return; }
    if (ingredients.length === 0) { toast('Add at least one ingredient.'); return; }
    setBusy(true);
    const input = { name: name.trim(), servings: Math.max(0.25, Math.min(100, Number(servings) || 1)), ingredients };
    try {
      if (item) { await updateRecipe(item.id, input); toast('Recipe updated.'); }
      else { await createRecipe(input); toast('Recipe saved.'); }
      onClose();
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not save the recipe.'); }
    finally { setBusy(false); }
  };

  return (
    <Sheet open onClose={onClose} title={item ? 'Edit recipe' : 'New recipe'}>
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Recipe name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Paneer bhurji" /></Field>
          <Field label="Servings"><input type="number" inputMode="decimal" min="0.25" step="0.25" className={inputCls} value={servings} onChange={(e) => setServings(e.target.value)} /></Field>
        </div>

        <div className="rounded-xl border border-line/70 bg-carbon p-2.5">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-steel">Add ingredient</p>
          {!selected ? (
            <>
              <input className={inputCls} placeholder="Search a food…" value={ingQuery} onChange={(e) => setIngQuery(e.target.value)} aria-label="Search ingredient" />
              {ingLoading && <p className="mt-1 text-[10px] text-steel">Searching…</p>}
              {ingErr && <div className="mt-1"><Notice tone="error">{ingErr}</Notice></div>}
              {ingResults.length > 0 && (
                <div className="mt-1.5 max-h-44 space-y-1 overflow-y-auto">
                  {ingResults.map((f) => (
                    <button key={f.id} type="button" className="block w-full rounded-lg bg-graphite px-2.5 py-1.5 text-left text-[11px] text-bone active:bg-charcoal" onClick={() => { setSelected(f); setGrams('100'); }}>
                      <span className="font-semibold">{f.name}</span> <span className="text-steel">· {Math.round(f.per100.kcal)} kcal · P {frac(f.per100.proteinG)} g /100</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-bone">{selected.name}</p>
              <div className="flex items-center gap-2">
                <input type="number" inputMode="decimal" min="1" className={inputCls} value={grams} onChange={(e) => setGrams(e.target.value)} aria-label="Grams" />
                <span className="text-[11px] text-steel">{selected.category === 'beverages' ? 'ml' : 'g'}</span>
                <Btn variant="subtle" className="shrink-0 px-3 py-2 text-xs" onClick={addIngredient}>Add</Btn>
                <Btn variant="ghost" className="shrink-0 px-2 py-2 text-xs" onClick={() => { setSelected(null); setIngQuery(''); }}>Cancel</Btn>
              </div>
              {optNum(grams) && optNum(grams)! > 0 && (
                <p className="text-[10px] text-steel">{nutrientsForGrams(selected, optNum(grams)!).calories} kcal for {optNum(grams)} g</p>
              )}
            </div>
          )}
        </div>

        {ingredients.length > 0 && (
          <div className="space-y-1.5">
            {ingredients.map((ing, i) => (
              <div key={i} className="rounded-lg bg-carbon px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate font-semibold text-bone">{ing.name} <span className="font-normal text-steel">· {ing.grams} {ing.unit}</span></p>
                  <button type="button" className="shrink-0 text-[10px] font-semibold text-error" onClick={() => setIngredients((cur) => cur.filter((_, j) => j !== i))}>Remove</button>
                </div>
                <p className="text-[10px] text-steel">{ing.calories} kcal · P {frac(ing.proteinG)} g · C {frac(ing.carbsG)} g · F {frac(ing.fatG)} g</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <label className="text-[10px] text-steel" htmlFor={`ing-g-${i}`}>Grams</label>
                  <input id={`ing-g-${i}`} type="number" inputMode="decimal" min="1" className="w-24 rounded-lg border border-line bg-graphite px-2 py-1 text-[11px] text-bone" value={ing.grams}
                    onChange={(e) => {
                      const g = Number(e.target.value);
                      if (!Number.isFinite(g) || g <= 0) return;
                      setIngredients((cur) => cur.map((x, j) => {
                        if (j !== i) return x;
                        const k = g / Math.max(0.01, x.grams || 1);
                        const m = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? null : round1(v * k));
                        const base = x.foodId ? null : null;
                        void base;
                        return {
                          ...x, grams: Math.round(g * 10) / 10, qty: Math.round(g * 10) / 10,
                          calories: Math.round((x.calories || 0) * k * 10) / 10, proteinG: round1((x.proteinG || 0) * k), carbsG: round1((x.carbsG || 0) * k), fatG: round1((x.fatG || 0) * k),
                          fiberG: m(x.fiberG), sugarG: m(x.sugarG), satFatG: m(x.satFatG), sodiumMg: m(x.sodiumMg),
                        };
                      }));
                    }} />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl bg-carbon px-3 py-2 text-xs">
          <p className="font-semibold text-bone">Per serving: {totals.perServing.calories} kcal</p>
          <p className="text-[10px] text-steel">P {totals.perServing.proteinG} g · C {totals.perServing.carbsG} g · F {totals.perServing.fatG} g{totals.perServing.fiberG != null ? ` · Fibre ${totals.perServing.fiberG} g` : ''}</p>
          <p className="mt-0.5 text-[10px] text-steel">Whole recipe: {totals.total.calories} kcal for {Math.max(0.25, Number(servings) || 1)} serving(s).</p>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <Btn onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save recipe'}</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Sheet>
  );
}
