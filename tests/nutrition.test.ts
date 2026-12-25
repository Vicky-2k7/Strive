import { describe, expect, test } from 'bun:test';
import { FOODS, foodsForDiet, macroTargets, mealTotals, nutritionAdherence } from '../src/lib/nutrition';
import { ACADEMY_MODULES, ALL_LESSONS, lessonsForExercise, lessonsForMuscle } from '../src/lib/academy';
import { FULL_PROFILE } from './scenario';

describe('budget nutrition helpers', () => {
  test('food list has 24 items with positive macros and prices', () => {
    expect(FOODS.length).toBe(24);
    for (const f of FOODS) {
      expect(f.calories).toBeGreaterThan(0);
      expect(f.priceInr).toBeGreaterThan(0);
      expect(f.unit.length).toBeGreaterThan(0);
    }
  });
  test('vegetarian filter removes non-veg and vegan removes dairy and eggs', () => {
    const veg = foodsForDiet('veg');
    expect(veg.length).toBeGreaterThan(10);
    expect(veg.every((f) => f.veg)).toBe(true);
    const vegan = foodsForDiet('vegan');
    expect(vegan.every((f) => f.veg && f.category !== 'dairy')).toBe(true);
    expect(vegan.some((f) => f.id === 'egg')).toBe(false);
    const egg = foodsForDiet('eggetarian');
    expect(egg.some((f) => f.id === 'chicken')).toBe(false);
    expect(egg.some((f) => f.id === 'egg')).toBe(true);
  });
  test('restrictions filter dairy, egg, nuts and gluten', () => {
    expect(foodsForDiet('nonveg', ['dairy']).some((f) => f.category === 'dairy')).toBe(false);
    expect(foodsForDiet('nonveg', ['egg']).some((f) => f.id === 'egg' || f.id === 'egg_white')).toBe(false);
    expect(foodsForDiet('nonveg', ['nuts']).some((f) => f.id === 'peanuts' || f.id === 'groundnut_chikki')).toBe(false);
    expect(foodsForDiet('nonveg', ['gluten']).some((f) => ['roti', 'bread', 'oats'].includes(f.id))).toBe(false);
  });
  test('macro targets and meal totals are consistent', () => {
    const t = macroTargets(FULL_PROFILE);
    expect(t.calories).toBeGreaterThan(2000);
    expect(t.proteinG).toBeGreaterThan(100);
    expect(t.carbsG).not.toBeNull();
    const eggs = FOODS.find((f) => f.id === 'egg')!;
    const sum = mealTotals([{ calories: eggs.calories, proteinG: eggs.proteinG, carbsG: eggs.carbsG, fatG: eggs.fatG, costInr: eggs.priceInr }, { calories: 100, proteinG: 5, carbsG: 10, fatG: 2 }]);
    expect(sum.calories).toBe(eggs.calories + 100);
    expect(sum.costInr).toBe(eggs.priceInr);
  });
  test('adherence counts logged days', () => {
    const now = new Date(2026, 11, 27);
    const logs = [
      { id: 'a', date: '2026-12-27', meal: 'Breakfast', name: 'Egg', qty: 1, calories: 70, proteinG: 6, carbsG: 0, fatG: 5 },
      { id: 'b', date: '2026-12-25', meal: 'Lunch', name: 'Dal', qty: 1, calories: 170, proteinG: 12, carbsG: 30, fatG: 1 },
    ];
    expect(nutritionAdherence(logs, 7, now).daysLogged).toBe(2);
  });
});

describe('fitness academy', () => {
  test('modules and lessons exist with safety content', () => {
    expect(ACADEMY_MODULES.length).toBeGreaterThanOrEqual(5);
    expect(ALL_LESSONS.length).toBeGreaterThanOrEqual(10);
    const pain = ALL_LESSONS.find((l) => l.id === 'pain');
    expect(pain).toBeDefined();
    expect(pain!.body.join(' ')).toMatch(/doctor or physiotherapist/i);
    expect(ALL_LESSONS.every((l) => l.minutes > 0 && l.body.length > 0)).toBe(true);
  });
  test('lessons are linked to exercises and muscles', () => {
    expect(lessonsForExercise('barbell_bench_press').length).toBeGreaterThan(0);
    expect(lessonsForMuscle('pectoralis_major').length).toBeGreaterThan(0);
    expect(lessonsForMuscle('latissimus_dorsi').length).toBeGreaterThan(0);
  });
});
