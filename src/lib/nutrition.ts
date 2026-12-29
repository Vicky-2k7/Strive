// Nutrition helpers for the UI: targets, meal categories, serving math, recipes, totals and feedback.
// The server owns food search and the budget meal planner.
import { FOODS, FOOD_BY_ID } from '../data/foods';
import type { CustomFood, FoodItem, MealKey, NutritionLog, NutritionTargets, Profile, Recipe } from '../types';
import { calorieTarget, proteinTarget } from './analytics';

export { FOODS, FOOD_BY_ID };
export const DIET_PREFERENCES = [
  { id: 'veg', label: 'Vegetarian' }, { id: 'eggetarian', label: 'Vegetarian + eggs' }, { id: 'nonveg', label: 'Non-vegetarian' }, { id: 'vegan', label: 'Vegan' },
];
export const COOKING_OPTIONS = [
  { id: 'none', label: 'No cooking (hostel mess only)' }, { id: 'kettle', label: 'Kettle only' }, { id: 'induction', label: 'Induction cooktop' }, { id: 'kitchen', label: 'Full kitchen' },
];
export const RESTRICTIONS = [
  { id: 'dairy', label: 'Dairy-free' }, { id: 'lactose', label: 'Lactose-free' }, { id: 'eggs', label: 'No eggs' }, { id: 'nuts', label: 'No nuts' }, { id: 'gluten', label: 'No gluten' }, { id: 'soy', label: 'No soy' },
];

/** Seven meal categories of the daily food diary. */
export const MEAL_CATEGORIES: { id: MealKey; label: string; short: string }[] = [
  { id: 'breakfast', label: 'Breakfast', short: 'Breakfast' },
  { id: 'lunch', label: 'Lunch', short: 'Lunch' },
  { id: 'snack', label: 'Evening Supper / Snacks', short: 'Snacks' },
  { id: 'preworkout', label: 'Pre-workout', short: 'Pre-workout' },
  { id: 'postworkout', label: 'Post-workout', short: 'Post-workout' },
  { id: 'dinner', label: 'Dinner', short: 'Dinner' },
  { id: 'other', label: 'Other', short: 'Other' },
];
export const MEALS = MEAL_CATEGORIES.map((m) => m.label);
export function mealKey(meal: string | undefined | null): MealKey {
  const k = String(meal ?? '').trim().toLowerCase().replace(/_/g, ' ');
  if (k === 'breakfast') return 'breakfast';
  if (k === 'lunch') return 'lunch';
  if (k === 'dinner') return 'dinner';
  if (k === 'other' || k === 'extra') return 'other';
  if (k.startsWith('pre')) return 'preworkout';
  if (k.startsWith('post')) return 'postworkout';
  if (k.startsWith('snack') || k.startsWith('evening') || k.startsWith('supper')) return 'snack';
  return 'other';
}
export function mealLabel(meal: string | undefined | null): string {
  return MEAL_CATEGORIES.find((m) => m.id === mealKey(meal))?.label ?? 'Other';
}

// ---------------------------------------------------------------------------
// Targets (Mifflin-St Jeor + activity + goal)
// ---------------------------------------------------------------------------
export interface MacroTargets {
  calories: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
  fiberG: number | null;
  waterMl: number | null;
  bmr: number | null;
  tdee: number | null;
  missing: string[];
  estimate: true;
  warning?: string;
}
export function macroTargets(p: Profile | null): MacroTargets {
  const missing: string[] = [];
  if (!p) return { calories: null, proteinG: null, fatG: null, carbsG: null, fiberG: null, waterMl: null, bmr: null, tdee: null, missing: ['profile'], estimate: true };
  if (!p.weightKg) missing.push('weight');
  if (!p.heightCm) missing.push('height');
  if (!p.age) missing.push('age');
  if (!p.gender) missing.push('sex');
  const w = p.weightKg ?? null;
  const goal = p.primaryGoal;
  let bmr: number | null = null; let tdee: number | null = null; let calories: number | null = null;
  if (missing.length === 0) {
    const sexConst = p.gender === 'male' ? 5 : p.gender === 'female' ? -161 : -78;
    bmr = 10 * w! + 6.25 * p.heightCm! - 5 * p.age! + sexConst;
    const days = p.daysPerWeek || 3;
    const base = days <= 2 ? 1.3 : days <= 3 ? 1.45 : days <= 4 ? 1.55 : days <= 5 ? 1.65 : 1.725;
    const adjLen = p.sessionMinutes > 75 ? 0.05 : p.sessionMinutes < 35 ? -0.05 : 0;
    tdee = bmr * (base + adjLen);
    let adj = 0;
    if (goal === 'muscle-gain') adj = 0.115; else if (goal === 'lean-bulk' || goal === 'recomposition') adj = 0.055; else if (goal === 'fat-loss') adj = -0.16; else if (goal === 'weight-loss') adj = -0.185; else if (goal === 'strength' || goal === 'athletic') adj = 0.06;
    calories = Math.round((tdee * (1 + adj)) / 10) * 10;
  }
  const proteinG = w ? Math.round(w * (goal === 'fat-loss' || goal === 'weight-loss' ? 1.9 : 1.6)) : null;
  const fatG = w ? Math.round(w * 0.8) : null;
  const carbsG = calories && proteinG && fatG ? Math.max(50, Math.round((calories - proteinG * 4 - fatG * 9) / 4)) : null;
  const fiberG = calories ? Math.round((calories / 1000) * 14) : null;
  const warning = p.age && p.age < 18 ? 'STRIVE targets are made for adults. If you are under 18, ask a doctor or dietitian.' : undefined;
  return { calories, proteinG, fatG, carbsG, fiberG, waterMl: w ? Math.round(w * 33) : null, bmr: bmr ? Math.round(bmr) : null, tdee: tdee ? Math.round(tdee) : null, missing, estimate: true, warning };
}
/** Effective targets: manual overrides replace the estimate. */
export function effectiveTargets(p: Profile | null, override: NutritionTargets | null): MacroTargets {
  const base = macroTargets(p);
  if (!override) return base;
  const pick = (o: number | null | undefined, b: number | null) => (o === null || o === undefined ? b : o);
  return {
    ...base,
    calories: pick(override.calories, base.calories), proteinG: pick(override.proteinG, base.proteinG),
    carbsG: pick(override.carbsG, base.carbsG), fatG: pick(override.fatG, base.fatG),
    fiberG: pick(override.fiberG, base.fiberG), waterMl: pick(override.waterMl, base.waterMl),
  };
}

// ---------------------------------------------------------------------------
// Legacy 24-food helpers (kept for the budget list and tests)
// ---------------------------------------------------------------------------
const EGG_IDS = ['egg', 'egg_white'];
const NUT_IDS = ['peanuts', 'groundnut_chikki'];
const GLUTEN_IDS = ['roti', 'bread', 'oats'];
export function foodsForDiet(diet: string | undefined, restrictions: string[] = []) {
  return FOODS.filter((f) => {
    if (diet === 'veg' && !f.veg) return false;
    if (diet === 'vegan' && (!f.veg || f.category === 'dairy')) return false;
    if (diet === 'eggetarian' && !f.veg && !EGG_IDS.includes(f.id)) return false;
    if (restrictions.includes('dairy') && f.category === 'dairy') return false;
    if (restrictions.includes('egg') && EGG_IDS.includes(f.id)) return false;
    if (restrictions.includes('nuts') && NUT_IDS.includes(f.id)) return false;
    if (restrictions.includes('gluten') && GLUTEN_IDS.includes(f.id)) return false;
    return true;
  });
}
export function mealTotals(items: { calories: number; proteinG: number; carbsG: number; fatG: number; costInr?: number }[]) {
  return items.reduce((t, i) => ({ calories: t.calories + i.calories, proteinG: t.proteinG + i.proteinG, carbsG: t.carbsG + i.carbsG, fatG: t.fatG + i.fatG, costInr: (t.costInr ?? 0) + (i.costInr ?? 0) }), { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, costInr: 0 });
}
export function nutritionAdherence(logs: NutritionLog[], days = 7, today = new Date()) {
  const keys: string[] = [];
  for (let i = 0; i < days; i++) { const d = new Date(today); d.setDate(d.getDate() - i); keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }
  const daysLogged = keys.filter((k) => logs.some((l) => l.date === k)).length;
  return { daysLogged, days };
}

// ---------------------------------------------------------------------------
// Food items, servings and nutrient math
// ---------------------------------------------------------------------------
export function customFoodToFoodItem(c: CustomFood): FoodItem {
  const g = Math.max(1, c.servingGrams);
  const k = 100 / g;
  const per = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v * k * 100) / 100);
  return {
    id: c.id, name: c.name, brand: c.brand, category: c.category || 'custom', veg: true, vegan: false, egg: false,
    servings: [{ label: c.servingLabel || 'serving', unit: c.servingLabel || 'serving', grams: g }, { label: 'grams', unit: 'g', grams: 1 }],
    per100: { kcal: per(c.per100.kcal) ?? 0, proteinG: per(c.per100.proteinG) ?? 0, carbsG: per(c.per100.carbsG) ?? 0, fatG: per(c.per100.fatG) ?? 0, fiberG: per(c.per100.fiberG), sugarG: per(c.per100.sugarG), satFatG: per(c.per100.satFatG), sodiumMg: per(c.per100.sodiumMg) },
    pricePer100g: 0, tags: ['custom'], source: 'Custom food', custom: true, createdAt: c.createdAt,
  };
}
/** Nutrients for a given gram weight, from the per-100 g / per-100 ml values. */
export function nutrientsForGrams(food: FoodItem, grams: number) {
  const m = grams / 100;
  const p = food.per100;
  const opt = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v * m * 100) / 100);
  return {
    calories: Math.round(p.kcal * m * 10) / 10, proteinG: Math.round(p.proteinG * m * 10) / 10,
    carbsG: Math.round(p.carbsG * m * 10) / 10, fatG: Math.round(p.fatG * m * 10) / 10,
    fiberG: opt(p.fiberG), sugarG: opt(p.sugarG), satFatG: opt(p.satFatG), sodiumMg: opt(p.sodiumMg),
  };
}
export function defaultServingIndex(food: FoodItem): number {
  if (!food.servings || food.servings.length === 0) return -1;
  const idx = food.servings.findIndex((s) => !['g', 'ml', 'grams', 'serving'].includes(s.unit) && s.grams > 0);
  return idx >= 0 ? idx : 0;
}
/** Serving options meaningful for the food: its real household units plus g / ml. */
export function servingOptions(food: FoodItem) {
  const list = (food.servings ?? []).filter((s) => s.grams > 0 && s.unit !== 'serving' && s.label !== 'serving');
  const hasG = list.some((s) => s.unit === 'g' || s.unit === 'ml');
  const out = [...list];
  if (!hasG) out.push({ label: 'grams', unit: food.category === 'beverages' ? 'ml' : 'g', grams: 1 });
  return out.length > 0 ? out : [{ label: 'serving', unit: 'g', grams: 100 }];
}
export function gramsForServing(food: FoodItem, servingIdx: number, qty: number): number {
  const opts = servingOptions(food);
  const s = opts[Math.max(0, Math.min(opts.length - 1, servingIdx))] ?? opts[0];
  return Math.max(0, s.grams * qty);
}
export function round1(n: number) { return Math.round(n * 10) / 10; }
export function round2(n: number) { return Math.round(n * 100) / 100; }

// ---------------------------------------------------------------------------
// Daily totals and meal grouping
// ---------------------------------------------------------------------------
export interface DayNutritionTotals {
  calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number; fiberKnownItems: number;
  costInr: number; count: number; manualCalories: number;
}
export function totalsForLogs(logs: NutritionLog[]): DayNutritionTotals {
  const t: DayNutritionTotals = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, fiberKnownItems: 0, costInr: 0, count: 0, manualCalories: 0 };
  for (const l of logs) {
    // Calorie-only manual adjustments have unknown macros: they add to calories only and never invent protein, carbs or fat.
    t.calories += l.calories;
    if (l.macrosKnown !== false) { t.proteinG += l.proteinG; t.carbsG += l.carbsG; t.fatG += l.fatG; }
    t.costInr += l.costInr ?? 0; t.count += 1;
    if (l.fiberG !== null && l.fiberG !== undefined) { t.fiberG += l.fiberG; t.fiberKnownItems += 1; }
    if (l.manual || l.source === 'manual') t.manualCalories += l.calories;
  }
  return { ...t, calories: Math.round(t.calories), proteinG: round1(t.proteinG), carbsG: round1(t.carbsG), fatG: round1(t.fatG), fiberG: round1(t.fiberG), costInr: Math.round(t.costInr) };
}
export function dayTotals(logs: NutritionLog[], date: string): DayNutritionTotals {
  return totalsForLogs(logs.filter((l) => l.date === date));
}
/** Daily history for the last N days ending on `endKey` (inclusive). Missing days count as 0 consumed. */
export function dailyHistory(logs: NutritionLog[], endKey: string, days: number) {
  const [y, m, d] = endKey.split('-').map(Number);
  const out: { date: string; calories: number; proteinG: number; carbsG: number; fatG: number; logged: boolean }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(y, (m ?? 1) - 1, (d ?? 1) - i);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const t = dayTotals(logs, key);
    out.push({ date: key, calories: t.calories, proteinG: t.proteinG, carbsG: t.carbsG, fatG: t.fatG, logged: t.count > 0 });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Recipes
// ---------------------------------------------------------------------------
export function recipeTotals(recipe: Recipe) {
  const t = recipe.ingredients.reduce((acc, i) => {
    acc.calories += i.calories; acc.proteinG += i.proteinG; acc.carbsG += i.carbsG; acc.fatG += i.fatG;
    if (i.fiberG !== null && i.fiberG !== undefined) { acc.fiberG += i.fiberG; acc.fiberKnown += 1; }
    return acc;
  }, { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, fiberKnown: 0 });
  const servings = Math.max(0.25, recipe.servings || 1);
  return {
    total: { calories: Math.round(t.calories), proteinG: round1(t.proteinG), carbsG: round1(t.carbsG), fatG: round1(t.fatG), fiberG: t.fiberKnown > 0 ? round1(t.fiberG) : null },
    perServing: { calories: Math.round(t.calories / servings), proteinG: round1(t.proteinG / servings), carbsG: round1(t.carbsG / servings), fatG: round1(t.fatG / servings), fiberG: t.fiberKnown > 0 ? round1(t.fiberG / servings) : null },
  };
}

// ---------------------------------------------------------------------------
// Actionable feedback (deterministic, respects diet and recent intake)
// ---------------------------------------------------------------------------
const PROTEIN_SUGGESTIONS: Record<string, string[]> = {
  vegan: ['tofu', 'tempeh', 'soya chunks', 'lentil dal', 'chickpeas', 'plant protein shake', 'pumpkin seeds'],
  veg: ['paneer', 'curd (dahi)', 'rajma', 'chana', 'moong dal', 'milk', 'peanut chikki'],
  eggetarian: ['boiled eggs', 'egg white omelette', 'curd (dahi)', 'paneer', 'dal', 'milk'],
  nonveg: ['chicken breast', 'boiled eggs', 'fish curry', 'curd (dahi)', 'dal', 'paneer'],
};
export interface FeedbackItem { kind: 'good' | 'info' | 'warn'; title: string; text: string }
export function nutritionFeedback(input: { totals: DayNutritionTotals; targets: MacroTargets; profile: Profile | null; logs: NutritionLog[]; recent?: NutritionLog[] }): FeedbackItem[] {
  const { totals: t, targets, profile } = input;
  const out: FeedbackItem[] = [];
  const diet = profile?.dietPreference ?? 'veg';
  const recentNames = new Set((input.recent ?? input.logs).map((l) => l.name.toLowerCase()));
  const suggest = (PROTEIN_SUGGESTIONS[diet] ?? PROTEIN_SUGGESTIONS.veg).filter((f) => !recentNames.has(f));
  const options = (suggest.length >= 2 ? suggest : (PROTEIN_SUGGESTIONS[diet] ?? PROTEIN_SUGGESTIONS.veg)).slice(0, 3);
  const fmt = (n: number) => Math.round(n);
  if (t.count === 0) {
    out.push({ kind: 'info', title: 'Nothing logged for this date', text: 'Search the food database and add what you ate. Meals can go into Breakfast, Lunch, Snacks, Pre-workout, Post-workout, Dinner or Other.' });
    return out;
  }
  if (targets.calories) {
    const rem = Math.round(targets.calories - t.calories);
    if (rem > targets.calories * 0.15) out.push({ kind: 'info', title: `${fmt(rem)} kcal left today`, text: `You have consumed ${fmt(t.calories)} of ${targets.calories} kcal. Spread the remaining energy over the next meal or snack instead of a large single portion.` });
    else if (rem >= -targets.calories * 0.1) out.push({ kind: 'good', title: 'Calories close to target', text: `You have consumed ${fmt(t.calories)} of ${targets.calories} kcal, within about 10% of your estimate.` });
    else out.push({ kind: 'warn', title: `${fmt(Math.abs(rem))} kcal above target`, text: `You have consumed ${fmt(t.calories)} against an estimated target of ${targets.calories} kcal. One higher day is normal. Balance it over the next few days instead of skipping meals.` });
  } else {
    out.push({ kind: 'info', title: 'Calorie target needs your profile', text: 'Add age, sex, height and weight in your profile to get a personal estimate. You can still log food and see totals.' });
  }
  if (targets.proteinG) {
    const gap = Math.round(targets.proteinG - t.proteinG);
    if (gap > 10) {
      out.push({ kind: 'warn', title: `${gap} g protein left`, text: `You have consumed about ${round1(t.proteinG)} g of your ${targets.proteinG} g protein target. Consider adding a protein-rich meal or snack that fits your ${DIET_PREFERENCES.find((d) => d.id === diet)?.label ?? diet} preference, such as ${options.join(', ')}.` });
    } else if (t.proteinG >= targets.proteinG) {
      out.push({ kind: 'good', title: 'Protein target reached', text: `You have consumed ${round1(t.proteinG)} g of protein against a ${targets.proteinG} g estimate.` });
    }
  }
  if (targets.fiberG) {
    if (t.fiberKnownItems === 0) out.push({ kind: 'info', title: 'Fibre data is not available for these foods', text: 'Missing fibre values are not treated as zero. Choose foods with known fibre data (fruits, vegetables, pulses, wholegrains) or add a custom food with fibre.' });
    else if (t.fiberG < targets.fiberG * 0.6) out.push({ kind: 'info', title: 'Fibre is below target', text: `Known fibre is ${round1(t.fiberG)} g of an estimated ${targets.fiberG} g. Fruit, vegetables, dal, rajma or wholegrain roti can help.` });
  }
  if (targets.fatG && t.fatG > targets.fatG * 1.25) out.push({ kind: 'info', title: 'Fat is above target', text: `Fat is ${round1(t.fatG)} g against about ${targets.fatG} g. Check cooking oil, butter, ghee and fried snacks; use the manual adjustment entry if you think oil was not counted.` });
  if (targets.carbsG && t.carbsG > targets.carbsG * 1.25 && targets.calories && t.calories > targets.calories) out.push({ kind: 'info', title: 'Carbohydrate is above target', text: `Carbohydrate is ${round1(t.carbsG)} g against about ${targets.carbsG} g. Reduce the portion of rice or roti in one remaining meal if you want to stay near the estimate.` });
  if (input.logs.some((l) => l.manual || l.source === 'manual')) out.push({ kind: 'info', title: 'Manual adjustments are included', text: `${fmt(t.manualCalories)} kcal came from manual adjustments. Unknown protein, carbs or fat in a calorie-only adjustment are not invented.` });
  return out;
}
export function weeklyAverage(logs: NutritionLog[], endKey: string, days = 7) {
  const hist = dailyHistory(logs, endKey, days);
  const logged = hist.filter((h) => h.logged);
  const n = logged.length || 1;
  return {
    days,
    daysLogged: logged.length,
    avgCalories: Math.round(logged.reduce((t, h) => t + h.calories, 0) / n),
    avgProteinG: round1(logged.reduce((t, h) => t + h.proteinG, 0) / n),
  };
}

/** Fallback legacy calorie/protein target helper used by older screens. */
export function legacyMacroTargets(p: Profile | null) {
  const m = macroTargets(p);
  return { calories: m.calories ?? calorieTarget(p), proteinG: m.proteinG ?? proteinTarget(p), fatG: m.fatG, carbsG: m.carbsG };
}
