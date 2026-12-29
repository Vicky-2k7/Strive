import { describe, expect, test } from 'bun:test';
import { makeTestEnv, registerUser } from './helpers';
import { FULL_PROFILE, NOW, pplScenario } from './scenario';
import { generateProgram, validateProgram } from '../src/lib/fitness';
import {
  MEAL_CATEGORIES, dayTotals, defaultServingIndex, gramsForServing, macroTargets, mealKey, mealLabel, nutrientsForGrams, recipeTotals,
  round1, servingOptions, totalsForLogs,
} from '../src/lib/nutrition';
import { buildHeatmap, buildStrength, exerciseLoadType, muscleStats } from '../src/lib/analytics';
import type { FoodItem, NutritionLog, Recipe, SessionDoc } from '../src/types';
import { coachRecommendations } from '../src/lib/coach';
import { detailedPartInfoByName } from '../src/lib/detailedAnatomy';

const oats: FoodItem = {
  id: 'oats_test', name: 'Oats', category: 'grains-rice', veg: true, vegan: true, egg: false,
  servings: [{ label: 'cup', unit: 'cup', grams: 80 }, { label: 'tbsp', unit: 'tbsp', grams: 10 }, { label: 'grams', unit: 'g', grams: 1 }],
  per100: { kcal: 389, proteinG: 16.9, carbsG: 66.3, fatG: 6.9, fiberG: 10.6, sugarG: 1.2, satFatG: 1.2, sodiumMg: 2 },
  pricePer100g: 20, tags: [], source: 'test',
};

function log(partial: Partial<NutritionLog>): NutritionLog {
  return { id: Math.random().toString(36), date: '2026-12-27', meal: 'breakfast', name: 'Food', qty: 1, calories: 100, proteinG: 10, carbsG: 10, fatG: 5, ...partial };
}

describe('food search and serving math', () => {
  test('serving options, default serving and gram scaling', () => {
    const opts = servingOptions(oats);
    expect(opts.length).toBeGreaterThanOrEqual(3);
    expect(defaultServingIndex(oats)).toBe(0);
    expect(gramsForServing(oats, 0, 2)).toBe(160);
    const n = nutrientsForGrams(oats, 80);
    expect(n.calories).toBeCloseTo(389 * 0.8, 0);
    expect(n.proteinG).toBeCloseTo(13.5, 1);
    expect(n.fiberG).toBeCloseTo(8.48, 1);
  });

  test('meal categories map to seven groups and keep legacy names', () => {
    expect(MEAL_CATEGORIES.length).toBe(7);
    expect(mealKey('Pre-workout')).toBe('preworkout');
    expect(mealKey('Evening Supper / Snacks')).toBe('snack');
    expect(mealKey('Post_Workout')).toBe('postworkout');
    expect(mealLabel('Breakfast')).toBe('Breakfast');
    expect(mealKey('unknown')).toBe('other');
  });

  test('manual calorie-only entries add calories but do not invent macros or fibre', () => {
    const logs = [
      log({ calories: 300, proteinG: 20, carbsG: 30, fatG: 8, fiberG: 4 }),
      log({ calories: 450, proteinG: 0, carbsG: 0, fatG: 0, macrosKnown: false, manual: true, source: 'manual' }),
    ];
    const t = totalsForLogs(logs);
    expect(t.calories).toBe(750);
    expect(t.proteinG).toBe(20);
    expect(t.carbsG).toBe(30);
    expect(t.fatG).toBe(8);
    expect(t.fiberG).toBe(4);
    expect(t.fiberKnownItems).toBe(1);
    expect(t.manualCalories).toBe(450);
    expect(dayTotals(logs, '2026-12-26').calories).toBe(0);
  });

  test('recipe totals scale per serving', () => {
    const recipe: Recipe = {
      id: 'r1', name: 'Oats bowl', servings: 2,
      ingredients: [{ name: 'Oats', qty: 80, unit: 'g', grams: 80, calories: 311, proteinG: 13.5, carbsG: 53, fatG: 5.5, fiberG: 8.5 }],
    };
    const t = recipeTotals(recipe);
    expect(t.total.calories).toBe(311);
    expect(t.perServing.calories).toBe(156);
    expect(t.perServing.proteinG).toBe(round1(13.5 / 2));
    expect(t.perServing.fiberG).toBe(round1(8.5 / 2));
  });
});

describe('strength, heatmap and planner behaviour', () => {
  test('bodyweight exercise uses rep progression and has no e1RM', () => {
    expect(exerciseLoadType('pushup')).toBe('bodyweight');
    const mk = (id: string, date: string, reps: number): SessionDoc => ({
      id, name: 'Push', startedAt: date, status: 'completed',
      exercises: [{ id: `${id}-e`, exerciseId: 'pushup', position: 0, status: 'completed', sets: [{ id: `${id}-s`, setIndex: 0, weightKg: 0, reps, done: true }] }],
    });
    const st = buildStrength([mk('a', '2026-12-20T18:00:00.000Z', 10), mk('b', '2026-12-24T18:00:00.000Z', 15)]);
    const row = st['pushup'];
    expect(row.loadType).toBe('bodyweight');
    expect(row.bestE1rm).toBeNull();
    expect(row.bestReps).toBe(15);
    expect(row.firstReps).toBe(10);
    expect(row.repsChangePct).toBe(50);
    expect(row.totalReps).toBe(25);
    expect(row.prsReps.length).toBe(2);
  });

  test('new user with a fresh plan is neutral, not neglected', () => {
    const program = generateProgram(FULL_PROFILE);
    const ms = muscleStats([], FULL_PROFILE, program, { now: NOW, rangeDays: 7 });
    expect(ms.stats.every((s) => s.status === 'none')).toBe(true);
    const heat = buildHeatmap('weekly', [], FULL_PROFILE, program, NOW);
    expect(Object.values(heat.colors).some((c) => c === 'neglected')).toBe(false);
  });

  test('generated plan validates and custom bad programs produce warnings', () => {
    for (const days of [2, 3, 4, 6]) {
      const p = generateProgram({ ...FULL_PROFILE, daysPerWeek: days, preferredDays: [0, 1, 2, 3, 4, 5].slice(0, days) });
      const res = validateProgram(p);
      expect(Array.isArray(res.warnings)).toBe(true);
      expect(res.warnings.some((w) => /unknown exercise/i.test(w))).toBe(false);
      expect(res.warnings.some((w) => /no direct primary work/i.test(w))).toBe(false);
    }
    const bad = { ...generateProgram(FULL_PROFILE), days: [{ id: 'x', name: 'Empty day', focus: 'nothing', exercises: [] }], schedule: [0] };
    expect(validateProgram(bad).valid).toBe(false);
    expect(validateProgram(bad).warnings.some((w) => /fewer than 3 exercises/i.test(w))).toBe(true);
  });

  test('coach adds a diet-aware protein tip when recent logged protein is low', () => {
    const { program, sessions } = pplScenario();
    const nutrition = [0, 1, 2].map((i) => log({
      date: `2026-12-${25 + i}`, calories: 1500, proteinG: 40, carbsG: 180, fatG: 50, macrosKnown: true, meal: 'lunch',
    }));
    const items = coachRecommendations({ profile: FULL_PROFILE, program, sessions, nutrition, now: NOW });
    const tip = items.find((i) => i.id === 'protein-low');
    expect(tip).toBeDefined();
    expect(tip!.detail).toMatch(/protein/i);
    expect(tip!.detail).toMatch(/Non-vegetarian|non-veg/i);
  });

  test('anatomy: foot and hand muscles do not map to forearm or back muscles', () => {
    const fdb = detailedPartInfoByName('flexor digitorum brevis');
    expect(fdb).not.toBeNull();
    expect(fdb!.muscleIds).not.toContain('forearm_flexors');
    expect(fdb!.groupKey).toMatch(/foot_muscles/);
    const edl = detailedPartInfoByName('extensor digitorum longus');
    expect(edl!.muscleIds).not.toContain('forearm_extensors');
    expect(edl!.muscleIds).toContain('tibialis_anterior');
    const hand = detailedPartInfoByName('abductor pollicis brevis');
    expect(hand!.muscleIds).not.toContain('back_muscles_l');
    expect(hand!.groupKey).toMatch(/forearm_muscles/);
    expect(detailedPartInfoByName('Right sartorius')!.groupKey).toMatch(/quadriceps/);
    expect(detailedPartInfoByName('Left gastrocnemius')!.muscleIds.length).toBeGreaterThan(0);
    expect(detailedPartInfoByName('Right obturator internus')!.groupKey).toMatch(/gluteal/);
  });

  test('macro targets stay deterministic for a full profile', () => {
    const t = macroTargets(FULL_PROFILE);
    expect(t.calories).toBeGreaterThan(2000);
    expect(t.proteinG).toBe(Math.round((FULL_PROFILE.weightKg ?? 0) * 1.6));
    expect(t.missing).toEqual([]);
  });
});

describe('nutrition API', () => {
  test('food search is public, paginated and typo tolerant; food detail loads', async () => {
    const env = makeTestEnv();
    const anon = (await import('./helpers')).makeClient(env);
    const paneer = await anon.get('/api/food-db/search?q=paneer&limit=10');
    expect(paneer.status).toBe(200);
    expect(paneer.data.foods.length).toBeGreaterThan(0);
    expect(paneer.data.foods.length).toBeLessThanOrEqual(10);
    expect(paneer.data.total).toBeGreaterThanOrEqual(paneer.data.foods.length);
    expect(paneer.data.attribution).toMatch(/USDA/i);
    const typo = await anon.get('/api/food-db/search?q=panner');
    expect(typo.status).toBe(200);
    expect(typo.data.foods.length).toBeGreaterThan(0);
    const id = paneer.data.foods[0].id as string;
    const detail = await anon.get(`/api/food-db/${encodeURIComponent(id)}`);
    expect(detail.status).toBe(200);
    expect(detail.data.food.id).toBe(id);
    expect(detail.data.food.per100.kcal).toBeGreaterThan(0);
  });

  test('diary: add, update, delete, manual calories, targets and favourites', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const search = await a.client.get('/api/food-db/search?q=oats&limit=1');
    const food = search.data.foods[0];
    const date = '2026-12-27';
    const add = await a.client.post('/api/nutrition', {
      date, meal: 'Breakfast',
      items: [
        { foodId: food.id, name: food.name, qty: 1, servingQty: 1, servingLabel: 'serving', grams: 100, calories: food.per100.kcal, proteinG: food.per100.proteinG, carbsG: food.per100.carbsG, fatG: food.per100.fatG, source: 'db', macrosKnown: true },
        { name: 'Restaurant curry', calories: 520, manual: true, source: 'manual', macrosKnown: false },
      ],
    });
    expect(add.status).toBe(201);
    expect(add.data.nutrition.length).toBe(2);
    const manual = add.data.nutrition.find((n: NutritionLog) => n.name === 'Restaurant curry');
    expect(manual.meal).toBe('breakfast');
    expect(manual.macrosKnown).toBe(false);
    expect(manual.proteinG).toBe(0);
    expect(manual.calories).toBe(520);

    const upd = await a.client.put(`/api/nutrition/${manual.id}`, { meal: 'Dinner', calories: 600, proteinG: 25, carbsG: 40, fatG: 30, macrosKnown: true, note: 'with rice' });
    expect(upd.status).toBe(200);
    const updated = upd.data.nutrition.find((n: NutritionLog) => n.id === manual.id);
    expect(updated.meal).toBe('dinner');
    expect(updated.calories).toBe(600);
    expect(updated.macrosKnown).toBe(true);
    expect(updated.note).toBe('with rice');

    const targets = await a.client.put('/api/nutrition/targets', { calories: 2400, proteinG: 140, fatG: null });
    expect(targets.status).toBe(200);
    expect(targets.data.targets.calories).toBe(2400);
    expect(targets.data.targets.proteinG).toBe(140);
    const gotTargets = await a.client.get('/api/nutrition/targets');
    expect(gotTargets.data.targets.calories).toBe(2400);

    const fav = await a.client.post('/api/nutrition/favorites', { key: food.id, name: food.name });
    expect(fav.status).toBe(200);
    expect(fav.data.foodFavorites.some((f: { key: string }) => f.key === food.id)).toBe(true);
    const unfav = await a.client.del(`/api/nutrition/favorites/${encodeURIComponent(food.id)}`);
    expect(unfav.data.foodFavorites.length).toBe(0);

    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.nutrition.length).toBe(2);
    expect(boot.data.nutritionTargets.calories).toBe(2400);
    expect(Array.isArray(boot.data.customFoods)).toBe(true);
    expect(Array.isArray(boot.data.recipes)).toBe(true);
    expect(Array.isArray(boot.data.savedMeals)).toBe(true);
    expect(Array.isArray(boot.data.foodFavorites)).toBe(true);

    for (const n of add.data.nutrition) {
      expect((await a.client.del(`/api/nutrition/${n.id}`)).status).toBe(200);
    }
    const boot2 = await a.client.get('/api/bootstrap');
    expect(boot2.data.nutrition.length).toBe(0);
  });

  test('custom foods, recipes and saved meals create, update, list and delete', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const cf = await a.client.post('/api/custom-foods', { name: 'Homemade lassi', servingLabel: 'glass', servingGrams: 250, kcal: 160, proteinG: 8, carbsG: 20, fatG: 5 });
    expect(cf.status).toBe(201);
    expect(cf.data.customFood.name).toBe('Homemade lassi');
    expect(cf.data.customFood.servingGrams).toBe(250);
    const cfUpd = await a.client.put(`/api/custom-foods/${cf.data.customFood.id}`, { name: 'Sweet lassi', servingLabel: 'glass', servingGrams: 250, kcal: 190, proteinG: 8, carbsG: 28, fatG: 5 });
    expect(cfUpd.status).toBe(200);
    expect(cfUpd.data.customFood.name).toBe('Sweet lassi');
    expect(cfUpd.data.customFood.per100.kcal).toBe(190);

    const rcp = await a.client.post('/api/recipes', {
      name: 'Oats bowl', servings: 2,
      ingredients: [{ foodId: 'x', name: 'Oats', qty: 80, unit: 'g', grams: 80, calories: 311, proteinG: 13.5, carbsG: 53, fatG: 5.5, fiberG: 8.5 }],
    });
    expect(rcp.status).toBe(201);
    expect(rcp.data.recipe.ingredients.length).toBe(1);
    const rcpUpd = await a.client.put(`/api/recipes/${rcp.data.recipe.id}`, { name: 'Oats bowl plus', servings: 1 });
    expect(rcpUpd.status).toBe(200);
    expect(rcpUpd.data.recipe.servings).toBe(1);

    const sm = await a.client.post('/api/saved-meals', {
      name: 'Gym breakfast', meal: 'breakfast',
      items: [{ name: 'Oats', qty: 1, servingQty: 1, servingLabel: 'serving', calories: 311, proteinG: 13.5, carbsG: 53, fatG: 5.5, source: 'db' }],
    });
    expect(sm.status).toBe(201);
    expect(sm.data.savedMeal.items.length).toBe(1);

    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.customFoods.length).toBe(1);
    expect(boot.data.recipes.length).toBe(1);
    expect(boot.data.savedMeals.length).toBe(1);

    expect((await a.client.del(`/api/custom-foods/${cf.data.customFood.id}`)).status).toBe(200);
    expect((await a.client.del(`/api/recipes/${rcp.data.recipe.id}`)).status).toBe(200);
    expect((await a.client.del(`/api/saved-meals/${sm.data.savedMeal.id}`)).status).toBe(200);
    const boot2 = await a.client.get('/api/bootstrap');
    expect(boot2.data.customFoods.length).toBe(0);
    expect(boot2.data.recipes.length).toBe(0);
    expect(boot2.data.savedMeals.length).toBe(0);
  });

  test('meal plan uses the new schema: 7-day menu, grocery list, swaps and provided meals', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    await a.client.put('/api/profile', { ...FULL_PROFILE });
    const res = await a.client.post('/api/nutrition/meal-plan', {
      budgetInr: 4000, diet: 'veg', restrictions: [], hostelMeals: true, mealsProvided: ['breakfast', 'lunch'], cooking: 'basic', days: 30,
    });
    expect(res.status).toBe(200);
    const plan = res.data;
    expect(plan.days).toBe(30);
    expect(plan.schedule.length).toBe(7);
    expect(plan.schedule[0].meals.length).toBe(6);
    const provided = plan.schedule[0].meals.filter((m: { provided: boolean }) => m.provided).map((m: { slot: string }) => m.slot);
    expect(provided).toContain('breakfast');
    expect(provided).toContain('lunch');
    expect(plan.groceryList.length).toBeGreaterThan(0);
    expect(Array.isArray(plan.swaps)).toBe(true);
    expect(plan.withinBudget).toBe(true);
    expect(plan.monthlyCost).toBeLessThanOrEqual(4000);
    expect(plan.targets.calories).toBeGreaterThan(0);
    expect(plan.estimates).toBeDefined();
    // Every planned food respects the vegetarian diet and the full food DB is used.
    for (const it of plan.items) expect(it.veg).toBe(true);
    // Open Access Mode allows the planner for a free account.
    expect(plan.note).toMatch(/estimates/i);
  });
});
