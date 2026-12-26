import { useMemo, useState } from 'react';
import type { Go } from '../App';
import type { MealPlanResult } from '../types';
import { Badge, Btn, Card, Empty, Field, Notice, PageHeader, ProgressBar, SectionTitle, Stat, inputCls } from '../components/ui';
import { dayKey, todayNutritionTotals } from '../lib/analytics';
import { COOKING_OPTIONS, DIET_PREFERENCES, FOODS, FOOD_BY_ID, MEALS, RESTRICTIONS, foodsForDiet, macroTargets } from '../lib/nutrition';
import { ApiError, addNutrition, deleteNutrition, hasFeature, planMeal, toast, useApp } from '../lib/store';

export default function NutritionScreen({ go }: { go: Go }) {
  const s = useApp();
  const now = useMemo(() => new Date(), []);
  const [date, setDate] = useState(dayKey(now));
  const [meal, setMeal] = useState('Breakfast');
  const [foodId, setFoodId] = useState('egg');
  const [qty, setQty] = useState('1');
  const [busy, setBusy] = useState(false);
  const targets = macroTargets(s.profile);
  const totals = todayNutritionTotals(s.nutrition, date);
  const pro = hasFeature('meal_planner');
  const diet = s.profile?.dietPreference ?? 'veg';
  const allowed = useMemo(() => foodsForDiet(diet, s.profile?.foodRestrictions ?? []), [diet, s.profile?.foodRestrictions]);
  const food = FOOD_BY_ID[foodId] ?? allowed[0] ?? FOODS[0];
  const dayLogs = s.nutrition.filter((n) => n.date === date);

  const [budget, setBudget] = useState(String(s.profile?.nutritionBudgetInr ?? 3000));
  const [pDiet, setPDiet] = useState(diet);
  const [pRestrictions, setPRestrictions] = useState<string[]>(s.profile?.foodRestrictions ?? []);
  const [pHostel, setPHostel] = useState(!!s.profile?.hostelMeals);
  const [pCooking, setPCooking] = useState(s.profile?.cookingEquipment ?? 'induction');
  const [plan, setPlan] = useState<MealPlanResult | null>(null);
  const [planErr, setPlanErr] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const addFood = async () => {
    const q = Number(qty);
    if (!Number.isFinite(q) || q <= 0 || q > 20) { toast('Enter a quantity between 0.1 and 20.'); return; }
    setBusy(true);
    try {
      await addNutrition(date, meal, [{
        foodId: food.id, name: food.name, qty: Math.round(q * 100) / 100,
        calories: Math.round(food.calories * q), proteinG: Math.round(food.proteinG * q * 10) / 10,
        carbsG: Math.round(food.carbsG * q * 10) / 10, fatG: Math.round(food.fatG * q * 10) / 10, costInr: Math.round(food.priceInr * q),
      }]);
      toast(`${food.name} added to ${meal}.`);
    } catch (err) { toast(err instanceof Error ? err.message : 'Could not log the food.'); }
    finally { setBusy(false); }
  };

  const runPlan = async () => {
    setPlanning(true); setPlanErr(null);
    const mapped = pRestrictions.map((r) => (r === 'dairy' ? 'lactose' : r === 'egg' ? 'eggs' : r));
    const cooking = pCooking === 'none' ? 'none' : pCooking === 'kitchen' ? 'kitchen' : 'basic';
    try {
      const res = await planMeal({ budgetInr: Number(budget) || 1500, diet: pDiet, restrictions: mapped, hostelMeals: pHostel, cooking, days: 30 });
      setPlan(res);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'pro_required') setPlanErr('The budget meal planner is part of STRIVE Pro. Basic calorie and protein tracking stays free.');
      else setPlanErr(err instanceof Error ? err.message : 'Could not build the meal plan.');
    } finally { setPlanning(false); }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Nutrition & Budget" sub="Log meals from a budget food list, see calories and protein against your estimate, and (with Pro) build a monthly meal plan for your budget." />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <SectionTitle>Log a meal</SectionTitle>
          <div className="space-y-2.5">
            <Field label="Date"><input type="date" className={inputCls} value={date} max={dayKey(now)} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Meal">
              <select className={inputCls} value={meal} onChange={(e) => setMeal(e.target.value)}>{MEALS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
            </Field>
            <Field label="Food">
              <select className={inputCls} value={food.id} onChange={(e) => setFoodId(e.target.value)}>
                {allowed.map((f) => <option key={f.id} value={f.id}>{f.name} · {f.unit} · {f.proteinG}g protein · ₹{f.priceInr}</option>)}
              </select>
            </Field>
            <Field label={`Quantity (× ${food.unit})`}><input type="number" inputMode="decimal" min="0.1" max="20" step="0.5" className={inputCls} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
            <Btn className="w-full" onClick={() => void addFood()} disabled={busy}>Add to {meal}</Btn>
            <p className="text-[10px] text-steel">Prices and macros are estimates, not live shop prices. Diet filter: {DIET_PREFERENCES.find((d) => d.id === diet)?.label ?? diet}.</p>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Calories" value={`${totals.calories}`} sub={targets.calories ? `Target ${targets.calories} kcal` : 'Add age, height, weight for a target'} tone={targets.calories && totals.calories >= targets.calories * 0.9 && totals.calories <= targets.calories * 1.1 ? 'good' : undefined} />
            <Stat label="Protein" value={`${totals.proteinG} g`} sub={targets.proteinG ? `Target ${targets.proteinG} g` : 'Target needs body weight'} tone={targets.proteinG && totals.proteinG >= targets.proteinG * 0.9 ? 'good' : undefined} />
            <Stat label="Carbs / Fat" value={`${totals.carbsG} / ${totals.fatG} g`} sub={targets.carbsG ? `Target ${targets.carbsG} / ${targets.fatG} g` : 'Estimate'} />
            <Stat label="Estimated cost" value={`₹${totals.costInr}`} sub={`${totals.count} item(s) on ${date}`} />
          </div>
          {targets.calories && (
            <Card>
              <p className="mb-1 text-[10px] uppercase tracking-wider text-steel">Calories on {date}</p>
              <ProgressBar value={totals.calories} max={targets.calories} />
              <p className="mb-1 mt-3 text-[10px] uppercase tracking-wider text-steel">Protein on {date}</p>
              <ProgressBar value={totals.proteinG} max={Math.max(1, targets.proteinG ?? 100)} color="#5F9A78" />
              <p className="mt-2 text-[10px] text-steel">Targets are estimates from your profile using the Mifflin–St Jeor equation. They are not medical advice.</p>
            </Card>
          )}
          <Card>
            <SectionTitle>Meals logged on {date}</SectionTitle>
            {dayLogs.length === 0
              ? <p className="text-xs text-steel">No food logged for this date yet.</p>
              : <div className="space-y-1.5">{dayLogs.map((n) => (
                <div key={n.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                  <div className="min-w-0"><p className="truncate font-semibold">{n.name} <span className="font-normal text-steel">× {n.qty} · {n.meal}</span></p><p className="text-[10px] text-steel">{n.calories} kcal · {n.proteinG} g protein</p></div>
                  <button aria-label={`Delete ${n.name}`} className="shrink-0 text-[10px] font-semibold text-error" onClick={() => void deleteNutrition(n.id).catch(() => toast('Could not delete.'))}>Remove</button>
                </div>
              ))}</div>}
          </Card>
        </div>
      </div>

      <Card>
        <SectionTitle action={!pro ? <Badge tone="pro">Pro</Badge> : undefined}>30-day budget meal plan</SectionTitle>
        {!pro ? (
          <div className="space-y-2">
            <p className="text-xs leading-relaxed text-silver">The meal planner picks cheap foods that fit your monthly budget, diet, restrictions and cooking setup. It shows what your budget can cover for protein and calories, and any shortfall. It is part of STRIVE Pro.</p>
            <Btn onClick={() => go('subscription')}>Unlock with STRIVE Pro</Btn>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Monthly food budget (₹)"><input type="number" min="100" max="100000" className={inputCls} value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>
                <Field label="Diet">
                  <select className={inputCls} value={pDiet} onChange={(e) => setPDiet(e.target.value)}>{DIET_PREFERENCES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select>
                </Field>
              </div>
              <Field label="Cooking setup">
                <select className={inputCls} value={pCooking} onChange={(e) => setPCooking(e.target.value)}>{COOKING_OPTIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
              </Field>
              <Field label="Restrictions">
                <div className="flex flex-wrap gap-1.5">{RESTRICTIONS.map((r) => (
                  <button key={r.id} type="button" onClick={() => setPRestrictions((cur) => toggle(cur, r.id))} className={`rounded-full border px-3 py-1.5 text-xs ${pRestrictions.includes(r.id) ? 'border-lime bg-lime/15 text-lime' : 'border-line bg-carbon text-silver'}`}>{r.label}</button>
                ))}</div>
              </Field>
              <Field label="Hostel or mess meals">
                <div className="flex gap-2">
                  <button type="button" onClick={() => setPHostel(true)} className={`rounded-full border px-3 py-1.5 text-xs ${pHostel ? 'border-lime bg-lime/15 text-lime' : 'border-line bg-carbon text-silver'}`}>Yes</button>
                  <button type="button" onClick={() => setPHostel(false)} className={`rounded-full border px-3 py-1.5 text-xs ${!pHostel ? 'border-lime bg-lime/15 text-lime' : 'border-line bg-carbon text-silver'}`}>No</button>
                </div>
              </Field>
              <Btn className="w-full" onClick={() => void runPlan()} disabled={planning}>{planning ? 'Building plan…' : 'Build my meal plan'}</Btn>
              {planErr && <Notice tone="error">{planErr}</Notice>}
            </div>
            <div>
              {!plan ? <p className="text-xs leading-relaxed text-steel">No plan yet. Build one to see the cheapest foods that fit your budget and your protein target.</p> : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Stat label="Daily budget" value={`₹${plan.dailyBudgetInr}`} sub={`Monthly ₹${plan.monthlyBudgetInr}`} />
                    <Stat label="Plan cost" value={`₹${plan.monthlyCost}`} sub={plan.withinBudget ? 'Within budget' : 'Over budget'} tone={plan.withinBudget ? 'good' : 'warn'} />
                    <Stat label="Protein covered" value={`${plan.coverage.proteinG} / ${plan.targets.proteinG} g`} sub={`${Math.round(plan.coverage.proteinG ? (plan.coverage.proteinG / Math.max(1, plan.targets.proteinG)) * 100 : 0)}% of target per day`} tone={plan.coverage.proteinG >= plan.targets.proteinG * 0.9 ? 'good' : 'warn'} />
                    <Stat label="Calories covered" value={`${plan.coverage.calories} / ${plan.targets.calories}`} sub="kcal per day" />
                  </div>
                  {plan.shortfall && <Notice tone="warn">{plan.shortfall.note}</Notice>}
                  <div className="space-y-1.5">{plan.items.map((it) => (
                    <div key={it.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                      <div><p className="font-semibold">{it.name} <span className="font-normal text-steel">× {it.qtyPerDay} {it.unit} per day</span></p><p className="text-[10px] text-steel">{it.proteinG} g protein · {it.calories} kcal · ₹{it.costPerDay}/day</p></div>
                      <span className="tnum shrink-0 text-steel">₹{it.monthlyCost}/mo</span>
                    </div>
                  ))}</div>
                  {plan.mealIdeas.length > 0 && (
                    <div><p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-steel">Meal ideas</p><ul className="list-disc space-y-1 pl-4 text-xs text-silver">{plan.mealIdeas.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
                  )}
                  <p className="text-[10px] leading-relaxed text-steel">{plan.note}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </Card>
      <Notice tone="warn">This is general nutrition information, not medical or dietetic advice. If you have a health condition, food allergy or eating concern, speak to a doctor or registered dietitian.</Notice>
      {!s.profile && <Empty title="Add your body details" text="Calorie and protein targets come from age, sex, height, weight and goal in your profile." action={<Btn onClick={() => go('onboarding')}>Edit profile</Btn>} />}
    </div>
  );
}
