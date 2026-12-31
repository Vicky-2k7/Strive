import { describe, expect, test } from 'bun:test';
import { EXERCISES } from '../src/data/metadata';
import { METHODOLOGIES, OBJECTIVES } from '../src/data/programCatalog';
import { auditCatalogue, exerciseMethodologyMap, generateCatalogueProgram } from '../src/lib/programEngine';
import { generateProgram, hasEquipment } from '../src/lib/fitness';
import { parseFoodText, servingOptions, servingIndexForUnit, defaultServingIndex, gramsForServing, nutrientsForGrams, macroTargets } from '../src/lib/nutrition';
import { FOOD_DB } from '../src/server/foods.mjs';
import { FULL_PROFILE } from './scenario';
import { makeTestEnv, registerUser } from './helpers';

const baseProfile: any = {
  name: 'Audit', age: 25, gender: 'male', heightCm: 175, weightKg: 70, primaryGoal: 'muscle-gain', experience: '1to2y',
  daysPerWeek: 4, sessionMinutes: 60, location: 'gym', equipment: ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight'],
  limitations: [], dietPreference: 'nonveg', foodRestrictions: [], nutritionBudgetInr: 3000, cookingEquipment: 'induction',
  hostelMeals: false, gymPreference: 'gym', onboarded: true,
};

describe('reconstructed training catalogue', () => {
  test('all 21 objectives and 30 methodologies exist with valid audit', () => {
    expect(OBJECTIVES.length).toBe(21);
    expect(METHODOLOGIES.length).toBe(30);
    const audit = auditCatalogue();
    expect(audit.problems).toEqual([]);
    expect(audit.weekCount).toBe(60);
    expect(audit.sessionCount).toBeGreaterThanOrEqual(300);
  });

  test('every methodology has Week A and Week B with non-empty sessions', () => {
    for (const m of METHODOLOGIES) {
      expect(m.weekA.length).toBeGreaterThan(0);
      expect(m.weekB.length).toBeGreaterThan(0);
      for (const s of [...m.weekA, ...m.weekB]) {
        expect(s.exercises.length).toBeGreaterThan(0);
        expect(s.focus.length).toBeGreaterThan(0);
      }
    }
  });

  test('every exercise has complete metadata and a role', () => {
    for (const e of EXERCISES) {
      expect(e.id.length).toBeGreaterThan(0);
      expect(e.aliases?.length).toBeGreaterThan(0);
      expect(e.primary.length).toBeGreaterThan(0);
      expect(e.loggingType).toBeTruthy();
      expect(typeof e.unilateral).toBe('boolean');
      expect((e.alternativeIds?.length ?? 0) + (e.progressionIds?.length ?? 0) + (e.regressionIds?.length ?? 0)).toBeGreaterThan(0);
      expect((e.commonMistakes?.length ?? 0)).toBeGreaterThan(0);
      expect((e.safetyNotes?.length ?? 0)).toBeGreaterThan(0);
    }
  });

  test('every methodology generates a valid two-week plan and week B differs', () => {
    for (const m of METHODOLOGIES) {
      const plan = generateCatalogueProgram({ ...baseProfile, methodologyId: m.id } as any);
      expect(plan.weeks).toBeTruthy();
      expect(plan.weeks!.A.length).toBeGreaterThan(0);
      expect(plan.weeks!.B.length).toBeGreaterThan(0);
      for (const d of [...plan.weeks!.A, ...plan.weeks!.B]) {
        expect(d.exercises.length).toBeGreaterThan(0);
        expect((d.warmup?.length ?? 0)).toBeGreaterThan(0);
        expect((d.cooldown?.length ?? 0)).toBeGreaterThan(0);
        for (const pe of d.exercises) {
          expect(pe.sets).toBeGreaterThan(0);
          expect(pe.reps.length).toBeGreaterThan(0);
          expect(pe.restSec).toBeGreaterThan(0);
        }
      }
      const a = plan.weeks!.A.flatMap((d) => d.exercises.map((e) => e.exerciseId)).join(',');
      const b = plan.weeks!.B.flatMap((d) => d.exercises.map((e) => e.exerciseId)).join(',');
      const hasB = m.id !== 'custom_programme';
      if (hasB) expect(a === b).toBe(false);
    }
  });

  test('home, dumbbell and band plans respect equipment limits', () => {
    for (const eq of [['bodyweight'], ['dumbbell'], ['band']] as string[][]) {
      for (const m of METHODOLOGIES) {
        const plan = generateCatalogueProgram({ ...baseProfile, location: 'home', equipment: eq, methodologyId: m.id, daysPerWeek: Math.min(m.maxDays, Math.max(m.minDays, 4)) } as any);
        for (const d of plan.days) {
          for (const pe of d.exercises) {
            const ex = EXERCISES.find((e) => e.id === pe.exerciseId)!;
            expect(hasEquipment(ex, eq)).toBe(true);
          }
        }
      }
    }
  });

  test('prescriptions vary by objective and beginners train lighter', () => {
    const strength = generateCatalogueProgram({ ...baseProfile, objectiveId: 'strength-development', methodologyId: 'strength_training', daysPerWeek: 3 } as any);
    const hypertrophy = generateCatalogueProgram({ ...baseProfile, objectiveId: 'muscle-building', methodologyId: 'ppl', daysPerWeek: 3 } as any);
    const sr = (p: any) => p.weeks.A.flatMap((d: any) => d.exercises).map((e: any) => e.reps).join('|');
    expect(sr(strength)).not.toBe(sr(hypertrophy));
    const beginner = generateCatalogueProgram({ ...baseProfile, experience: 'never', daysPerWeek: 5, methodologyId: 'ppl' } as any);
    const advanced = generateCatalogueProgram({ ...baseProfile, experience: '3plus', daysPerWeek: 5, methodologyId: 'ppl' } as any);
    const sets = (p: any) => p.weeks.A.flatMap((d: any) => d.exercises).reduce((n: number, e: any) => n + e.sets, 0);
    expect(sets(beginner)).toBeLessThanOrEqual(sets(advanced));
  });

  test('legacy generateProgram still works with default profile', () => {
    const plan = generateProgram(FULL_PROFILE);
    expect(plan.days.length).toBeGreaterThan(0);
  });
});

describe('reconstructed nutrition logic', () => {
  test('natural-language parser extracts quantity, unit and food', () => {
    expect(parseFoodText('2 eggs')?.qty).toBe(2);
    expect(parseFoodText('2 eggs')?.unit).toBe('piece');
    expect(parseFoodText('3 boiled eggs')?.preparation).toBe('boiled');
    expect(parseFoodText('4 egg whites')).toMatchObject({ qty: 4, unit: 'white', name: 'egg white' });
    expect(parseFoodText('2 g egg')).toMatchObject({ qty: 2, unit: 'g', name: 'egg' });
    expect(parseFoodText('200g rice')).toMatchObject({ qty: 200, unit: 'g', name: 'rice' });
    expect(parseFoodText('2 chapatis')).toMatchObject({ qty: 2, unit: 'piece', name: 'chapati' });
    expect(parseFoodText('1.5 scoops protein powder')).toMatchObject({ qty: 1.5, unit: 'scoop' });
    expect(parseFoodText('250ml milk')).toMatchObject({ qty: 250, unit: 'ml' });
    expect(parseFoodText('1 banana')).toMatchObject({ qty: 1, name: 'banana' });
    expect(parseFoodText('2 idlis with sambar')?.name).toContain('idli');
    expect(parseFoodText('1 bowl chicken biryani')).toMatchObject({ qty: 1, unit: 'bowl' });
    expect(parseFoodText('')).toBeNull();
  });

  test('serving math matches reference values from the food DB', () => {
    const find = (re: RegExp) => FOOD_DB.find((f: any) => re.test(f.name));
    const whole = FOOD_DB.find((f: any) => f.id === 'egg_whole_raw_fresh_2233') ?? find(/^egg, whole, raw, fresh/i);
    const boiled = FOOD_DB.find((f: any) => f.id === 'egg_boiled_whole') ?? find(/hard-boiled/i);
    const white = FOOD_DB.find((f: any) => f.id === 'egg_white_curated') ?? find(/^egg, white, raw, fresh/i);
    const rice = FOOD_DB.find((f: any) => f.id === 'rice_white_cooked_curated') ?? find(/rice, white.*cooked/i);
    const chicken = FOOD_DB.find((f: any) => f.id === 'chicken_breast_cooked_curated') ?? find(/chicken.*breast.*roasted/i);
    const banana = find(/^bananas, raw/i);
    for (const f of [whole, boiled, white, rice, chicken, banana]) expect(f).toBeTruthy();
    const eggKcal = (f: any, n: number) => nutrientsForGrams(f, gramsForServing(f, defaultServingIndex(f), n)).calories;
    expect(eggKcal(boiled, 1)).toBeGreaterThan(60);
    expect(eggKcal(boiled, 2)).toBeGreaterThan(120);
    expect(eggKcal(boiled, 3)).toBeGreaterThan(180);
    expect(eggKcal(white, 2)).toBeLessThan(60);
    expect(Math.round(nutrientsForGrams(rice, 100).calories)).toBe(130);
    expect(Math.round(nutrientsForGrams(rice, 200).calories)).toBe(260);
    expect(Math.round(nutrientsForGrams(chicken, 100).proteinG)).toBe(31);
    expect(Math.round(nutrientsForGrams(banana, gramsForServing(banana, defaultServingIndex(banana), 1)).calories)).toBeGreaterThanOrEqual(95);
    expect(servingOptions(whole).length).toBeGreaterThanOrEqual(3);
  });

  test('serving unit change keeps equivalent grams', () => {
    const boiled = FOOD_DB.find((f: any) => f.id === 'egg_boiled_whole');
    const pieceIdx = servingIndexForUnit(boiled, 'piece');
    const gIdx = servingIndexForUnit(boiled, 'g');
    const grams = gramsForServing(boiled, pieceIdx, 2);
    expect(grams).toBe(100);
    expect(grams / gramsForServing(boiled, gIdx, 1)).toBe(100);
    expect(nutrientsForGrams(boiled, grams).calories).toBeCloseTo(155, 0);
  });

  test('missing profile gives no personalized targets; minors get no fat-loss targets', () => {
    const partial: any = { ...FULL_PROFILE, weightKg: undefined };
    const t = macroTargets(partial);
    expect(t.calories).toBeNull();
    expect(t.proteinG).toBeNull();
    const minor: any = { ...FULL_PROFILE, age: 15 };
    const m = macroTargets(minor);
    expect(m.calories).toBeNull();
    const full = macroTargets(FULL_PROFILE);
    expect(full.calories).toBeGreaterThan(2000);
  });

  test('curated foods exist for eggs, chapati, rice and chicken', () => {
    for (const id of ['egg_boiled_whole', 'chapati_roti', 'rice_white_cooked_curated', 'chicken_breast_cooked_curated']) {
      expect(FOOD_DB.some((f: any) => f.id === id)).toBe(true);
    }
    expect(FOOD_DB.length).toBeGreaterThanOrEqual(1940);
  });
});

describe('reconstructed API persistence', () => {
  test('egg search ranks whole and boiled eggs before dried egg powder', async () => {
    const env = makeTestEnv();
    const { client } = await registerUser(env);
    const res = await client.get('/api/food-db/search?q=egg&limit=30');
    expect(res.status).toBe(200);
    const names: string[] = res.data.foods.map((f: any) => f.name.toLowerCase());
    const dried = names.findIndex((n) => /dried|dehydrated|powder/.test(n));
    const whole = names.findIndex((n) => /whole.*raw.*fresh|boiled egg \(whole|hard-boiled/.test(n));
    expect(whole).toBeGreaterThanOrEqual(0);
    expect(whole).toBeLessThan(3);
    expect(dried === -1 || dried > 5).toBe(true);
    expect(names.some((n) => /eggplant/.test(n) && names.indexOf(n) < 5)).toBe(false);
  });

  test('egg white, chapati and boiled egg searches find the right foods', async () => {
    const env = makeTestEnv();
    const { client } = await registerUser(env);
    const white = await client.get('/api/food-db/search?q=egg%20white&limit=10');
    expect(white.data.foods[0].name.toLowerCase()).toContain('egg white');
    const chap = await client.get('/api/food-db/search?q=chapati&limit=10');
    expect(chap.data.foods[0].name.toLowerCase()).toContain('chapati');
    const boiled = await client.get('/api/food-db/search?q=boiled%20egg&limit=10');
    expect(boiled.data.foods[0].name.toLowerCase()).toContain('boiled');
  });

  test('profile saves new reconstruction fields and returns them on boot', async () => {
    const env = makeTestEnv();
    const { client } = await registerUser(env);
    const put = await client.put('/api/profile', {
      name: 'Test', objectiveId: 'combat-sports-conditioning', secondaryObjectiveIds: ['fat-loss'], methodologyId: 'combat_conditioning',
      priorityMuscles: ['latissimus_dorsi'], dislikedExercises: ['burpee'], activityLevel: 'high', livingArrangement: 'hostel', allergies: ['nuts'],
    });
    expect(put.status).toBe(200);
    const boot = await client.get('/api/bootstrap');
    const p = boot.data.profile;
    expect(p.objectiveId).toBe('combat-sports-conditioning');
    expect(p.methodologyId).toBe('combat_conditioning');
    expect(p.priorityMuscles).toEqual(['latissimus_dorsi']);
    expect(p.allergies).toEqual(['nuts']);
  });

  test('food diary add, edit, move, delete persist and stay isolated between users', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const b = await registerUser(env);
    const day = '2026-12-29';
    const add = await a.client.post('/api/nutrition', { date: day, meal: 'breakfast', items: [{ name: 'Boiled egg (whole, large)', foodId: 'egg_boiled_whole', qty: 2, servingLabel: 'piece', servingQty: 2, grams: 100, calories: 155, proteinG: 12.6, carbsG: 1.1, fatG: 10.6, fiberG: 0, source: 'db', macrosKnown: true }] });
    expect(add.status).toBe(201);
    const entry = add.data.nutrition[0];
    expect(entry.id).toBeTruthy();
    expect(entry.grams).toBe(100);
    const upd = await a.client.put(`/api/nutrition/${entry.id}`, { qty: 3, servingQty: 3, grams: 150, calories: 232.5, proteinG: 18.9, carbsG: 1.7, fatG: 15.9 });
    expect(upd.status).toBe(200);
    let list = (await a.client.get('/api/bootstrap')).data.nutrition;
    expect(list[0].calories).toBeCloseTo(232.5, 1);
    expect(list[0].qty).toBe(3);
    const moved = await a.client.put(`/api/nutrition/${entry.id}`, { meal: 'lunch', note: 'after workout' });
    expect(moved.status).toBe(200);
    list = (await a.client.get('/api/bootstrap')).data.nutrition;
    expect(list[0].meal).toBe('lunch');
    expect(list[0].note).toBe('after workout');
    const bList = (await b.client.get('/api/bootstrap')).data.nutrition;
    expect(bList.length).toBe(0);
    const bDel = await b.client.del(`/api/nutrition/${entry.id}`);
    expect([403, 404]).toContain(bDel.status);
    const del = await a.client.del(`/api/nutrition/${entry.id}`);
    expect(del.status).toBe(200);
    expect((await a.client.get('/api/bootstrap')).data.nutrition.length).toBe(0);
  });

  test('unknown macros stay unknown and invalid date or item is rejected', async () => {
    const env = makeTestEnv();
    const { client } = await registerUser(env);
    const add = await client.post('/api/nutrition', { date: '2026-12-29', meal: 'snack', items: [{ name: 'Home meal', qty: 1, calories: 300, proteinG: null, carbsG: null, fatG: null, source: 'manual', macrosKnown: false }] });
    expect(add.status).toBe(201);
    expect(add.data.nutrition[0].macrosKnown).toBe(false);
    const badDate = await client.post('/api/nutrition', { date: 'not-a-date', meal: 'snack', items: [{ name: 'X', calories: 100 }] });
    expect(badDate.status).toBe(400);
    const empty = await client.post('/api/nutrition', { date: '2026-12-29', meal: 'snack', items: [] });
    expect(empty.status).toBe(400);
  });

  test('training catalogue is fully connected for the API health check', async () => {
    const env = makeTestEnv();
    const { client } = await registerUser(env);
    const ex = await client.get('/api/exercises');
    expect(ex.status).toBe(200);
    expect(ex.data.exercises.length).toBe(EXERCISES.length);
    const map = exerciseMethodologyMap();
    expect(Object.keys(map).length).toBeGreaterThan(150);
  });
});
