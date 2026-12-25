// Budget nutrition helpers for the phone-side UI. The server builds the Pro meal plan.
import { FOODS, FOOD_BY_ID } from '../data/foods';
import type { NutritionLog, Profile } from '../types';
import { calorieTarget, proteinTarget } from './analytics';

export { FOODS, FOOD_BY_ID };
export const DIET_PREFERENCES = [
  { id: 'veg', label: 'Vegetarian' }, { id: 'eggetarian', label: 'Vegetarian + eggs' }, { id: 'nonveg', label: 'Non-vegetarian' }, { id: 'vegan', label: 'Vegan' },
];
export const COOKING_OPTIONS = [
  { id: 'none', label: 'No cooking (hostel mess only)' }, { id: 'kettle', label: 'Kettle only' }, { id: 'induction', label: 'Induction cooktop' }, { id: 'kitchen', label: 'Full kitchen' },
];
export const MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Pre-workout', 'Post-workout'];

export function macroTargets(p: Profile | null) {
  const calories = calorieTarget(p);
  const proteinG = proteinTarget(p);
  const fatG = p?.weightKg ? Math.round(p.weightKg * 0.8) : null;
  const carbsG = calories && proteinG && fatG ? Math.max(50, Math.round((calories - proteinG * 4 - fatG * 9) / 4)) : null;
  return { calories, proteinG, fatG, carbsG };
}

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
export const RESTRICTIONS = [
  { id: 'dairy', label: 'No dairy' }, { id: 'egg', label: 'No egg' }, { id: 'nuts', label: 'No nuts' }, { id: 'gluten', label: 'No gluten' },
];

export function mealTotals(items: { calories: number; proteinG: number; carbsG: number; fatG: number; costInr?: number }[]) {
  return items.reduce((t, i) => ({ calories: t.calories + i.calories, proteinG: t.proteinG + i.proteinG, carbsG: t.carbsG + i.carbsG, fatG: t.fatG + i.fatG, costInr: (t.costInr ?? 0) + (i.costInr ?? 0) }), { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, costInr: 0 });
}

export function nutritionAdherence(logs: NutritionLog[], days = 7, today = new Date()) {
  const keys: string[] = [];
  for (let i = 0; i < days; i++) { const d = new Date(today); d.setDate(d.getDate() - i); keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }
  const daysLogged = keys.filter((k) => logs.some((l) => l.date === k)).length;
  return { daysLogged, days };
}
