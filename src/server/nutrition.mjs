// STRIVE nutrition backend: food diary, food composition search, custom foods, recipes,
// saved meals, dietary targets and the budget meal planner. Runs on Cloudflare Workers + D1.
const nowIso = () => new Date().toISOString();
const uid = (prefix) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const fail = (status, error, extra = {}) => json({ error, ...extra }, status);
const validDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
function clampNum(v, min = 0, max = 100000) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

export const MEAL_KEYS = ['breakfast', 'lunch', 'snack', 'preworkout', 'postworkout', 'dinner', 'other'];
const MEAL_ALIASES = {
  breakfast: 'breakfast', lunch: 'lunch', snack: 'snack', snacks: 'snack', 'evening snack': 'snack', 'evening supper': 'snack', supper: 'snack',
  preworkout: 'preworkout', 'pre-workout': 'preworkout', pre: 'preworkout',
  postworkout: 'postworkout', 'post-workout': 'postworkout', post: 'postworkout',
  dinner: 'dinner', other: 'other', extra: 'other',
};
export function normalizeMeal(v) {
  const k = String(v ?? '').trim().toLowerCase().replace(/_/g, ' ');
  return MEAL_ALIASES[k] ?? MEAL_ALIASES[k.replace(/-/g, '')] ?? 'other';
}

export function mapNutritionRow(n) {
  return {
    id: n.id, date: n.date, meal: n.meal, foodId: n.food_id ?? undefined, name: n.name, qty: n.qty,
    servingLabel: n.serving_label ?? undefined, servingQty: n.serving_qty ?? n.qty ?? 1, grams: n.grams ?? undefined,
    calories: n.calories, proteinG: n.protein_g, carbsG: n.carbs_g, fatG: n.fat_g,
    fiberG: n.fiber_g ?? null, sugarG: n.sugar_g ?? null, satFatG: n.sat_fat_g ?? null, sodiumMg: n.sodium_mg ?? null,
    costInr: n.cost_inr ?? undefined, source: n.entry_source ?? undefined, manual: !!n.manual, macrosKnown: n.macros_known === 0 ? false : true,
    mealTime: n.meal_time ?? undefined, note: n.note ?? undefined,
  };
}
export function mapFoodItemRow(f) {
  return {
    id: f.id, name: f.name, category: f.category, brand: f.brand ?? undefined,
    veg: !!f.veg, vegan: !!f.vegan, egg: !!f.egg,
    servings: JSON.parse(f.servings || '[]'),
    per100: { kcal: f.kcal, proteinG: f.protein_g, carbsG: f.carbs_g, fatG: f.fat_g, fiberG: f.fiber_g, sugarG: f.sugar_g, satFatG: f.sat_fat_g, sodiumMg: f.sodium_mg },
    pricePer100g: f.price_per_100g, tags: JSON.parse(f.tags || '[]'), source: f.source,
    aliases: f.aliases ? JSON.parse(f.aliases) : undefined,
  };
}
export function mapCustomFoodRow(f) {
  return {
    id: f.id, name: f.name, brand: f.brand ?? undefined, category: f.category, servingLabel: f.serving_label, servingGrams: f.serving_grams,
    per100: { kcal: f.kcal, proteinG: f.protein_g, carbsG: f.carbs_g, fatG: f.fat_g, fiberG: f.fiber_g, sugarG: f.sugar_g, satFatG: f.sat_fat_g, sodiumMg: f.sodium_mg },
    createdAt: f.created_at,
  };
}
export function mapRecipeRow(r) {
  return { id: r.id, name: r.name, servings: r.servings, ingredients: JSON.parse(r.ingredients || '[]'), createdAt: r.created_at, updatedAt: r.updated_at };
}
export function mapSavedMealRow(m) {
  return { id: m.id, name: m.name, meal: m.meal, items: JSON.parse(m.items || '[]'), createdAt: m.created_at };
}

export function cleanNutritionItem(item) {
  const numOrNull = (v) => (v === undefined || v === null || v === '' ? null : clampNum(v, 0, 100000));
  const source = ['db', 'custom', 'manual', 'recipe', 'saved_meal'].includes(item.source) ? item.source : 'db';
  const qty = clampNum(item.qty, 0.01, 500) ?? 1;
  const servingLabel = item.servingLabel ? String(item.servingLabel).slice(0, 40) : (item.unit ? String(item.unit).slice(0, 40) : 'serving');
  const servingQty = clampNum(item.servingQty, 0.01, 500) ?? qty;
  return {
    foodId: item.foodId ? String(item.foodId).slice(0, 80) : null,
    name: String(item.name ?? 'Food').slice(0, 120), qty, servingLabel, servingQty, grams: clampNum(item.grams, 0, 10000),
    calories: clampNum(item.calories, 0, 100000) ?? 0,
    proteinG: clampNum(item.proteinG, 0, 10000) ?? 0,
    carbsG: clampNum(item.carbsG, 0, 10000) ?? 0,
    fatG: clampNum(item.fatG, 0, 10000) ?? 0,
    fiberG: numOrNull(item.fiberG), sugarG: numOrNull(item.sugarG), satFatG: numOrNull(item.satFatG), sodiumMg: numOrNull(item.sodiumMg),
    costInr: numOrNull(item.costInr), source, manual: item.manual ? 1 : 0, macrosKnown: item.macrosKnown === false ? 0 : 1,
    mealTime: item.mealTime ? String(item.mealTime).slice(0, 10) : null,
    note: item.note ? String(item.note).slice(0, 300) : null,
  };
}

export async function nutritionList(env, userId) {
  const rows = await env.DB.prepare('SELECT * FROM nutrition_logs WHERE user_id = ? AND date >= date("now", "-366 day") ORDER BY date DESC, created_at DESC LIMIT 2500').bind(userId).all();
  return (rows.results ?? []).map(mapNutritionRow);
}

export async function addNutrition(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || !validDate(body.date) || !Array.isArray(body.items)) return fail(400, 'Invalid food log.');
  const items = body.items.slice(0, 30);
  if (items.length === 0) return fail(400, 'Add at least one food.');
  const meal = normalizeMeal(body.meal);
  for (const raw of items) {
    const it = cleanNutritionItem(raw ?? {});
    // A manual calorie-only adjustment stores NULL for unknown macros, never invented values.
    const manualOnly = it.manual === 1 || it.source === 'manual';
    await env.DB.prepare(`INSERT INTO nutrition_logs (id, user_id, date, meal, food_id, name, qty, serving_label, serving_qty, grams, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sat_fat_g, sodium_mg, cost_inr, entry_source, manual, macros_known, meal_time, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(uid('nl'), user.id, body.date, meal, it.foodId, it.name, it.qty, it.servingLabel, it.servingQty, it.grams, it.calories,
        it.proteinG, it.carbsG, it.fatG, it.fiberG, it.sugarG, it.satFatG, it.sodiumMg, it.costInr, manualOnly ? 'manual' : it.source, manualOnly ? 1 : 0, it.macrosKnown, it.mealTime, it.note, nowIso()).run();
  }
  return json({ nutrition: await nutritionList(env, user.id) }, 201);
}

export async function updateNutrition(request, env, user, id) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail(400, 'Invalid update.');
  const row = await env.DB.prepare('SELECT * FROM nutrition_logs WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'Food entry not found.');
  if (row.user_id !== user.id) return fail(403, 'Not allowed.');
  const patch = {};
  if (body.date !== undefined) { if (!validDate(body.date)) return fail(400, 'Invalid date.'); patch.date = body.date; }
  if (body.meal !== undefined) patch.meal = normalizeMeal(body.meal);
  if (body.name !== undefined) patch.name = String(body.name).slice(0, 120);
  if (body.mealTime !== undefined) patch.meal_time = body.mealTime ? String(body.mealTime).slice(0, 10) : null;
  if (body.note !== undefined) patch.note = body.note ? String(body.note).slice(0, 300) : null;
  const numeric = { qty: 'qty', servingQty: 'serving_qty', grams: 'grams', calories: 'calories', proteinG: 'protein_g', carbsG: 'carbs_g', fatG: 'fat_g', fiberG: 'fiber_g', sugarG: 'sugar_g', satFatG: 'sat_fat_g', sodiumMg: 'sodium_mg', costInr: 'cost_inr' };
  const required = new Set(['qty', 'calories', 'protein_g', 'carbs_g', 'fat_g']);
  for (const [key, col] of Object.entries(numeric)) {
    if (body[key] === undefined) continue;
    if (body[key] === null || body[key] === '') { patch[col] = required.has(col) ? 0 : null; continue; }
    const v = clampNum(body[key], 0, 100000);
    if (v !== null) patch[col] = v;
  }
  if (body.servingLabel !== undefined) patch.serving_label = body.servingLabel ? String(body.servingLabel).slice(0, 40) : null;
  if (body.macrosKnown !== undefined) patch.macros_known = body.macrosKnown ? 1 : 0;
  const cols = Object.keys(patch);
  if (cols.length === 0) return json({ nutrition: await nutritionList(env, user.id) });
  await env.DB.prepare(`UPDATE nutrition_logs SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => patch[c]), id).run();
  return json({ nutrition: await nutritionList(env, user.id) });
}

export async function deleteFoodLog(env, user, id) {
  const row = await env.DB.prepare('SELECT user_id FROM nutrition_logs WHERE id = ?').bind(id).first();
  if (!row) return json({ ok: true });
  if (row.user_id !== user.id) return fail(403, 'Not allowed.');
  await env.DB.prepare('DELETE FROM nutrition_logs WHERE id = ?').bind(id).run();
  return json({ ok: true });
}

// ---------------------------------------------------------------------------
// Food composition search (server-side, paginated, typo tolerant)
// ---------------------------------------------------------------------------
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length; if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
function normalizeQuery(q) {
  // Accept natural-language starts such as "2 eggs" or "200g rice" when called directly.
  let s = q.trim().toLowerCase();
  const m = /^(\d+(?:\.\d+)?)\s*(kg|g|gm|grams?|ml|l|pieces?|pcs|eggs?|scoops?|bowls?|cups?|glasses?|slices?)?\s+([a-z].*)$/.exec(s);
  if (m) s = m[3];
  return s.replace(/\s+/g, ' ').trim().slice(0, 60);
}
const EGG_RANK = [
  [/^egg, whole, raw, fresh/i, 230], [/^boiled egg \(whole|^egg, whole, cooked, hard-boiled/i, 220],
  [/^egg, white, raw, fresh|^boiled egg white|^egg white/i, 210], [/^egg, yolk/i, 200], [/^egg, whole, cooked, fried/i, 190],
  [/scrambled/i, 180], [/omelet|omelette/i, 170], [/egg curry|^egg, whole, cooked/i, 160],
];
const COMMON_RE = /^(egg, whole, (raw, fresh|cooked, hard-boiled|cooked, poached|cooked, fried))|^egg, white, raw, fresh|^egg, yolk, raw, fresh|^boiled egg|^banana|^apple|^orange|^milk, whole|^bread, (whole-wheat|white)|^chicken,? breast|^chicken, broilers? or fryers, breast|^rice, white.*cooked|^oats$|^yogurt, plain|^cheese, paneer|^paneer|^idli|^dosa|^roti|^chapati|^potato|^tomato|^onion|^lentils.*cooked|^beans, kidney.*cooked|^almonds$|^peanuts.*roasted|^whey|^protein powder/i;
const BOILED_EGG = /^egg, whole, cooked, hard-boiled|boiled egg/i;
function foodScore(food, q, tokens) {
  const name = food.name.toLowerCase();
  const brand = (food.brand ?? '').toLowerCase();
  const hay = `${name} ${brand} ${(food.tags ?? []).join(' ').toLowerCase()}`;
  let score = 0;
  if (name === q) score += 120;
  else if (name.startsWith(q)) score += 70;
  else if (name.includes(q)) score += 35;
  for (const t of tokens) {
    if (name.startsWith(t)) score += 18;
    else if (name.includes(` ${t}`)) score += 14;
    else if (name.includes(t)) score += 8;
    else if (brand.includes(t)) score += 6;
    else if (hay.includes(t)) score += 2;
    else {
      const words = name.split(/[^a-z0-9%]+/).filter((w) => w.length >= 3);
      const best = words.reduce((m, w) => Math.min(m, levenshtein(t, w)), 99);
      if (best <= 1 || (t.length >= 6 && best <= 2)) score += 6 - best;
      else { score -= 40; break; }
    }
  }
  // Ordinary food first, specialist dried/dehydrated/powdered entries last unless asked for.
  const asksDried = /dried|dehydrated|powder|flour/.test(q);
  if (!asksDried && /\b(dried|dehydrated|powder|powdered)\b/.test(name)) score -= 65;
  if (/infant|baby food|formula/.test(name)) score -= 50;
  if (COMMON_RE.test(name)) score += 22;
  const prep = ['boiled', 'fried', 'scrambled', 'poached', 'grilled', 'roasted', 'baked', 'steamed', 'raw', 'curry'].find((w) => q.includes(w));
  if (prep) { if (name.includes(prep) || (prep === 'boiled' && BOILED_EGG.test(name))) score += 60; }
  // Explicit everyday order for an "egg" search.
  if (/^(egg|eggs)$/.test(q)) {
    const hit = EGG_RANK.find(([re]) => re.test(name));
    score += hit ? hit[1] : /^egg[, (]/.test(name) ? 60 : /^eggplant/.test(name) ? -120 : -20;
    if (/\b(dried|dehydrated|powder)\b/.test(name)) score -= 120;
  }
  if (/chapati|roti/.test(q) && /chapati|roti/.test(name)) score += 90;
  if (/curd|dahi/.test(q) && /curd|yogurt|yoghurt/.test(name)) score += 60;
  if (/paneer/.test(q) && /^paneer/.test(name)) score += 40;
  if ((food.source ?? '').includes('SR Legacy')) score += 4;
  if ((food.source ?? '').includes('Survey')) score += 2;
  score -= Math.min(12, food.name.length / 12);
  return score;
}
export async function searchFoodDb(request, env, _user, _p, _req, url) {
  const q = normalizeQuery(String(url.searchParams.get('q') ?? '').trim().toLowerCase());
  const category = String(url.searchParams.get('category') ?? '').trim().toLowerCase();
  const diet = String(url.searchParams.get('diet') ?? '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(50, Math.round(Number(url.searchParams.get('limit')) || 20)));
  const offset = Math.max(0, Math.min(5000, Math.round(Number(url.searchParams.get('offset')) || 0)));
  const tokens = q.split(/\s+/).filter(Boolean).slice(0, 4);
  let rows = [];
  if (tokens.length === 0) {
    const sql = `SELECT * FROM food_items ${category ? 'WHERE category = ?' : ''} ORDER BY name LIMIT 60`;
    rows = (await (category ? env.DB.prepare(sql).bind(category) : env.DB.prepare(sql)).all()).results ?? [];
  } else {
    const longest = [...tokens].sort((a, b) => b.length - a.length)[0];
    const prefix = longest.slice(0, Math.min(3, longest.length));
    const clauses = tokens.map(() => "(lower(name) LIKE ? OR lower(COALESCE(brand, '')) LIKE ? OR lower(tags) LIKE ?)").join(' OR ');
    const args = [];
    for (const t of tokens) args.push(`%${t}%`, `%${t}%`, `%${t}%`);
    if (category) args.push(category);
    rows = (await env.DB.prepare(`SELECT * FROM food_items WHERE (${clauses}) ${category ? 'AND category = ?' : ''} LIMIT 400`).bind(...args).all()).results ?? [];
    if (rows.length < 8) {
      const likeArgs = [`%${prefix}%`, `%${prefix}%`, `%${prefix}%`];
      if (category) likeArgs.push(category);
      const extra = (await env.DB.prepare(`SELECT * FROM food_items WHERE (lower(name) LIKE ? OR lower(COALESCE(brand, '')) LIKE ? OR lower(tags) LIKE ?) ${category ? 'AND category = ?' : ''} LIMIT 400`).bind(...likeArgs).all()).results ?? [];
      const seen = new Set(rows.map((r) => r.id));
      for (const r of extra) if (!seen.has(r.id)) { seen.add(r.id); rows.push(r); }
    }
  }
  let foods = rows.map(mapFoodItemRow);
  if (diet === 'veg') foods = foods.filter((f) => f.veg);
  else if (diet === 'vegan') foods = foods.filter((f) => f.vegan);
  else if (diet === 'eggetarian') foods = foods.filter((f) => f.veg || f.egg);
  if (q) {
    foods = foods.map((f) => ({ f, score: foodScore(f, q, tokens) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.f.name.length - b.f.name.length).map((x) => x.f);
  }
  return json({ foods: foods.slice(offset, offset + limit), total: foods.length, query: q, attribution: 'USDA FoodData Central (public domain); STRIVE curated estimates for some Indian foods and supplements.' });
}
export async function getFoodItem(request, env, _user, params) {
  const row = await env.DB.prepare('SELECT * FROM food_items WHERE id = ?').bind(params.id).first();
  if (!row) return fail(404, 'Food not found.');
  return json({ food: mapFoodItemRow(row) });
}

// ---------------------------------------------------------------------------
// Targets, favourites
// ---------------------------------------------------------------------------
export async function getNutritionTargets(request, env, user) {
  const row = await env.DB.prepare('SELECT data FROM nutrition_targets WHERE user_id = ?').bind(user.id).first();
  return json({ targets: row ? JSON.parse(row.data) : null });
}
export async function putNutritionTargets(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail(400, 'Invalid targets.');
  const clean = {};
  for (const k of ['calories', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'waterMl']) {
    if (body[k] === null || body[k] === '') { clean[k] = null; continue; }
    if (body[k] === undefined) continue;
    const v = clampNum(body[k], 0, 20000);
    if (v !== null) clean[k] = Math.round(v);
  }
  await env.DB.prepare('INSERT INTO nutrition_targets (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').bind(user.id, JSON.stringify(clean), nowIso()).run();
  return json({ targets: clean });
}
export async function addFavorite(request, env, user) {
  const body = await request.json().catch(() => null);
  const key = String(body?.key ?? '').trim().slice(0, 80);
  const name = String(body?.name ?? key).trim().slice(0, 120);
  if (!key) return fail(400, 'Food key is required.');
  await env.DB.prepare('INSERT OR REPLACE INTO food_favorites (user_id, food_key, name, created_at) VALUES (?, ?, ?, ?)').bind(user.id, key, name, nowIso()).run();
  const rows = await env.DB.prepare('SELECT food_key, name FROM food_favorites WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').bind(user.id).all();
  return json({ foodFavorites: (rows.results ?? []).map((f) => ({ key: f.food_key, name: f.name })) });
}
export async function removeFavorite(env, user, key) {
  await env.DB.prepare('DELETE FROM food_favorites WHERE user_id = ? AND food_key = ?').bind(user.id, key).run();
  const rows = await env.DB.prepare('SELECT food_key, name FROM food_favorites WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').bind(user.id).all();
  return json({ foodFavorites: (rows.results ?? []).map((f) => ({ key: f.food_key, name: f.name })) });
}

// ---------------------------------------------------------------------------
// Custom foods, recipes and saved meals
// ---------------------------------------------------------------------------
export function cleanCustomFood(body) {
  const name = String(body?.name ?? '').trim().slice(0, 100);
  if (!name) return { error: 'Enter a food name.' };
  const n = (v, max = 10000) => clampNum(v, 0, max) ?? 0;
  const opt = (v, max = 1000) => (v === undefined || v === null || v === '' ? null : n(v, max));
  return {
    food: {
      name, brand: body.brand ? String(body.brand).trim().slice(0, 80) : null, category: String(body.category ?? 'custom').slice(0, 30),
      servingLabel: String(body.servingLabel ?? 'serving').trim().slice(0, 40) || 'serving', servingGrams: Math.max(1, n(body.servingGrams, 5000) || 100),
      kcal: n(body.kcal, 9000), proteinG: n(body.proteinG, 1000), carbsG: n(body.carbsG, 1000), fatG: n(body.fatG, 1000),
      fiberG: opt(body.fiberG), sugarG: opt(body.sugarG), satFatG: opt(body.satFatG), sodiumMg: opt(body.sodiumMg, 100000),
    },
  };
}
export async function createCustomFood(request, env, user) {
  const body = await request.json().catch(() => null);
  const { food, error } = cleanCustomFood(body);
  if (error) return fail(400, error);
  const id = uid('cf');
  await env.DB.prepare('INSERT INTO custom_foods (id, user_id, name, brand, category, serving_label, serving_grams, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sat_fat_g, sodium_mg, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, user.id, food.name, food.brand, food.category, food.servingLabel, food.servingGrams, food.kcal, food.proteinG, food.carbsG, food.fatG, food.fiberG, food.sugarG, food.satFatG, food.sodiumMg, nowIso()).run();
  const row = await env.DB.prepare('SELECT * FROM custom_foods WHERE id = ?').bind(id).first();
  return json({ customFood: mapCustomFoodRow(row) }, 201);
}
export async function updateCustomFood(request, env, user, id) {
  const row = await env.DB.prepare('SELECT * FROM custom_foods WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'Custom food not found.');
  if (row.user_id !== user.id) return fail(403, 'Not allowed.');
  const body = await request.json().catch(() => null);
  const { food, error } = cleanCustomFood(body);
  if (error) return fail(400, error);
  await env.DB.prepare('UPDATE custom_foods SET name = ?, brand = ?, category = ?, serving_label = ?, serving_grams = ?, kcal = ?, protein_g = ?, carbs_g = ?, fat_g = ?, fiber_g = ?, sugar_g = ?, sat_fat_g = ?, sodium_mg = ? WHERE id = ?')
    .bind(food.name, food.brand, food.category, food.servingLabel, food.servingGrams, food.kcal, food.proteinG, food.carbsG, food.fatG, food.fiberG, food.sugarG, food.satFatG, food.sodiumMg, id).run();
  const updated = await env.DB.prepare('SELECT * FROM custom_foods WHERE id = ?').bind(id).first();
  return json({ customFood: mapCustomFoodRow(updated) });
}
export async function deleteOwnedRow(env, user, table, id) {
  if (!['custom_foods', 'recipes', 'saved_meals'].includes(table)) return fail(400, 'Invalid collection.');
  const row = await env.DB.prepare(`SELECT user_id FROM ${table} WHERE id = ?`).bind(id).first();
  if (!row) return json({ ok: true });
  if (row.user_id !== user.id) return fail(403, 'Not allowed.');
  await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
  return json({ ok: true });
}
function cleanRecipeIngredients(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 60).map((ing) => {
    const n = (v, max = 100000) => clampNum(v, 0, max) ?? 0;
    const opt = (v, max = 1000) => (v == null || v === '' ? null : n(v, max));
    return {
      foodId: ing.foodId ? String(ing.foodId).slice(0, 80) : undefined, name: String(ing.name ?? 'Ingredient').slice(0, 120),
      qty: Math.max(0.01, n(ing.qty, 500) || 1), unit: String(ing.unit ?? 'g').slice(0, 30), grams: n(ing.grams, 5000),
      calories: n(ing.calories), proteinG: n(ing.proteinG, 5000), carbsG: n(ing.carbsG, 5000), fatG: n(ing.fatG, 5000),
      fiberG: opt(ing.fiberG), sugarG: opt(ing.sugarG), satFatG: opt(ing.satFatG), sodiumMg: opt(ing.sodiumMg, 100000),
    };
  });
}
export async function createRecipe(request, env, user) {
  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? '').trim().slice(0, 100);
  if (!name) return fail(400, 'Enter a recipe name.');
  const servings = Math.max(0.25, Math.min(100, Number(body.servings) || 1));
  const ingredients = cleanRecipeIngredients(body.ingredients);
  if (ingredients.length === 0) return fail(400, 'Add at least one ingredient.');
  const id = uid('rcp');
  await env.DB.prepare('INSERT INTO recipes (id, user_id, name, servings, ingredients, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, user.id, name, servings, JSON.stringify(ingredients), nowIso(), nowIso()).run();
  const row = await env.DB.prepare('SELECT * FROM recipes WHERE id = ?').bind(id).first();
  return json({ recipe: mapRecipeRow(row) }, 201);
}
export async function updateRecipe(request, env, user, id) {
  const row = await env.DB.prepare('SELECT * FROM recipes WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'Recipe not found.');
  if (row.user_id !== user.id) return fail(403, 'Not allowed.');
  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? row.name).trim().slice(0, 100) || row.name;
  const servings = Math.max(0.25, Math.min(100, Number(body?.servings ?? row.servings) || 1));
  const ingredients = body?.ingredients ? cleanRecipeIngredients(body.ingredients) : JSON.parse(row.ingredients || '[]');
  await env.DB.prepare('UPDATE recipes SET name = ?, servings = ?, ingredients = ?, updated_at = ? WHERE id = ?').bind(name, servings, JSON.stringify(ingredients), nowIso(), id).run();
  const updated = await env.DB.prepare('SELECT * FROM recipes WHERE id = ?').bind(id).first();
  return json({ recipe: mapRecipeRow(updated) });
}
export async function createSavedMeal(request, env, user) {
  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? '').trim().slice(0, 100);
  if (!name) return fail(400, 'Enter a meal name.');
  const items = Array.isArray(body.items) ? body.items.slice(0, 30).map(cleanNutritionItem) : [];
  if (items.length === 0) return fail(400, 'Add at least one food.');
  const id = uid('sm');
  await env.DB.prepare('INSERT INTO saved_meals (id, user_id, name, meal, items, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, user.id, name, normalizeMeal(body.meal), JSON.stringify(items), nowIso()).run();
  const row = await env.DB.prepare('SELECT * FROM saved_meals WHERE id = ?').bind(id).first();
  return json({ savedMeal: mapSavedMealRow(row) }, 201);
}

// ---------------------------------------------------------------------------
// Personalized nutrition estimates (Mifflin-St Jeor + activity + goal)
// ---------------------------------------------------------------------------
export function nutritionTargets(profile) {
  const p = profile ?? {};
  const w = Number(p.weightKg) || null, h = Number(p.heightCm) || null, age = Number(p.age) || null;
  const known = !!(w && h && age && p.gender);
  let bmr = null, tdee = null, calories = null;
  if (known) {
    const sexConst = p.gender === 'male' ? 5 : p.gender === 'female' ? -161 : -78;
    bmr = 10 * w + 6.25 * h - 5 * age + sexConst;
    const days = Number(p.daysPerWeek) || 3;
    const base = days <= 2 ? 1.3 : days <= 3 ? 1.45 : days <= 4 ? 1.55 : days <= 5 ? 1.65 : 1.725;
    const lenAdj = (Number(p.sessionMinutes) || 45) > 75 ? 0.05 : (Number(p.sessionMinutes) || 45) < 35 ? -0.05 : 0;
    tdee = bmr * (base + lenAdj);
    const goal = p.primaryGoal ?? 'muscle-gain';
    let adj = 0;
    if (goal === 'muscle-gain') adj = 0.115; else if (goal === 'lean-bulk' || goal === 'recomposition') adj = 0.055; else if (goal === 'fat-loss') adj = -0.16; else if (goal === 'weight-loss') adj = -0.185; else if (goal === 'strength' || goal === 'athletic') adj = 0.06;
    calories = Math.round((tdee * (1 + adj)) / 10) * 10;
  }
  const goal = p.primaryGoal ?? 'muscle-gain';
  const proteinG = w ? Math.round(w * (goal === 'fat-loss' || goal === 'weight-loss' ? 1.9 : 1.6)) : null;
  const fatG = w ? Math.round(w * 0.8) : null;
  const carbsG = calories && proteinG && fatG ? Math.max(50, Math.round((calories - proteinG * 4 - fatG * 9) / 4)) : null;
  const fiberG = calories ? Math.round((calories / 1000) * 14) : null;
  return { bmr: bmr ? Math.round(bmr) : null, tdee: tdee ? Math.round(tdee) : null, calories, proteinG, carbsG, fatG, fiberG, waterMl: w ? Math.round(w * 33) : null, known };
}

// ---------------------------------------------------------------------------
// Budget meal planner (Pro): personalized, varied, uses the full food database
// ---------------------------------------------------------------------------
const CAT_SLOTS = {
  protein: ['pulses-legumes', 'eggs', 'dairy', 'meat-poultry', 'fish-seafood', 'indian-dishes', 'supplements'],
  carb: ['grains-rice', 'breads-cereals', 'indian-dishes', 'vegetables'],
  veg: ['vegetables'],
  fruit: ['fruits'],
  fat: ['oils-fats', 'nuts-seeds'],
};
function restrictionFilter(f, restrictions) {
  const name = f.name.toLowerCase();
  if ((restrictions.has('dairy') || restrictions.has('lactose')) && (f.category === 'dairy' || /milk|cheese|paneer|butter|ghee|curd|yogurt|cream|whey|casein/.test(name))) return false;
  if ((restrictions.has('eggs') || restrictions.has('egg')) && (f.egg || /egg/.test(name))) return false;
  if (restrictions.has('nuts') && (f.category === 'nuts-seeds' || /peanut|almond|cashew|walnut|pistachio|nut\b/.test(name))) return false;
  if (restrictions.has('gluten') && (/wheat|bread|pasta|noodle|roti|chapati|naan|paratha|barley|semolina|bulgur|couscous|seitan/.test(name) || f.category === 'breads-cereals')) return false;
  if (restrictions.has('soy') && (/soy|tofu|tempeh|soya/.test(name))) return false;
  if (restrictions.has('sugar') && (f.category === 'sweets-desserts' || f.per100.sugarG > 20)) return false;
  return true;
}
function dietFilter(f, diet) {
  if (diet === 'veg') return f.veg;
  if (diet === 'vegan') return f.vegan;
  if (diet === 'eggetarian') return f.veg || f.egg;
  return true;
}
function cookingFilter(f, cooking) {
  if (cooking === 'kitchen') return true;
  if (cooking === 'basic') return !['meat-poultry', 'fish-seafood', 'restaurant', 'fast-food', 'packaged'].includes(f.category);
  return ['fruits', 'dairy', 'beverages', 'nuts-seeds', 'supplements', 'breads-cereals'].includes(f.category) || /salad|curd|yogurt|milk|banana|apple|bread|roti|peanut|muesli|oats|sattu|chikki/.test(f.name.toLowerCase());
}
function round2(v) { return Math.round(v * 100) / 100; }
function itemNutrition(food, grams) {
  const k = grams / 100;
  return { calories: food.per100.kcal * k, proteinG: food.per100.proteinG * k, carbsG: food.per100.carbsG * k, fatG: food.per100.fatG * k, fiberG: (food.per100.fiberG ?? 0) * k };
}
function servingText(food, grams) {
  const servings = food.servings ?? [];
  const g = servings.find((s) => s.unit === 'g');
  const pick = servings.find((s) => !['g', 'serving', 'ml'].includes(s.unit) && s.grams > 0);
  if (pick) {
    const qty = Math.round((grams / pick.grams) * 10) / 10;
    if (qty >= 0.25 && qty <= 20) return { qty, unit: pick.unit };
  }
  return { qty: Math.round(grams), unit: 'g' };
}
export async function buildMealPlan(env, profile, input) {
  const targets = nutritionTargets(profile);
  const tcal = targets.calories ?? 2100;
  const tpro = targets.proteinG ?? 110;
  const tfat = targets.fatG ?? 60;
  const tcarb = targets.carbsG ?? Math.max(150, Math.round((tcal - tpro * 4 - tfat * 9) / 4));
  const days = Math.max(1, Math.min(31, Math.round(Number(input.days) || 30)));
  const budget = Math.max(100, Math.min(100000, Number(input.budgetInr) || 3000));
  const diet = ['veg', 'nonveg', 'vegan', 'eggetarian'].includes(input.diet) ? input.diet : (profile?.dietPreference ?? 'veg');
  const restrictions = new Set((Array.isArray(input.restrictions) ? input.restrictions : (profile?.foodRestrictions ?? [])).map((r) => String(r).toLowerCase()));
  const hostelMeals = input.hostelMeals !== undefined ? !!input.hostelMeals : !!profile?.hostelMeals;
  const mealsProvided = Array.isArray(input.mealsProvided) ? input.mealsProvided.map(normalizeMeal) : (hostelMeals ? ['breakfast', 'lunch'] : []);
  const cooking = ['none', 'basic', 'kitchen'].includes(input.cooking) ? input.cooking : 'basic';
  const rows = (await env.DB.prepare('SELECT * FROM food_items').all()).results ?? [];
  const allFoods = rows.map(mapFoodItemRow);
  const cover = hostelMeals || mealsProvided.length > 0 ? (mealsProvided.length > 0 ? Math.max(0.2, 1 - mealsProvided.length / 6) : 0.5) : 1;
  const needProtein = tpro * cover;
  const needCalories = tcal * cover;
  const dailyBudget = budget / days;
  let dailyCost = 0;
  const chosenMap = new Map();
  let protein = 0, calories = 0;
  const baseAllowed = allFoods.filter((f) => dietFilter(f, diet) && restrictionFilter(f, restrictions) && cookingFilter(f, cooking) && f.per100.kcal > 0 && f.pricePer100g > 0 && f.pricePer100g <= 160 && f.category !== 'supplements' && f.category !== 'sweets-desserts' && f.category !== 'snacks' && f.category !== 'fast-food' && f.category !== 'restaurant' && f.category !== 'beverages' && !/raw|dried|powder|flour|oil,|butter|ghee|sugar|syrup|salt|spice/i.test(f.name));
  if (baseAllowed.length === 0) {
    return { days, dailyBudgetInr: round2(dailyBudget), monthlyBudgetInr: budget, targets: { calories: tcal, proteinG: tpro, carbsG: tcarb, fatG: tfat, fiberG: targets.fiberG ?? Math.round((tcal / 1000) * 14) }, diet, hostelMeals, mealsProvided, cooking, coverage: { proteinG: 0, calories: 0 }, shortfall: { proteinGapG: Math.round(needProtein), note: 'No foods match these diet, restriction and cooking settings in the database. Relax a restriction or add custom foods.' }, items: [], monthlyCost: 0, withinBudget: true, mealIdeas: [], schedule: [], groceryList: [], swaps: [], note: 'No plan could be built with these filters. All prices are planning estimates.' };
  }
  const costPerProtein = (f) => f.pricePer100g / Math.max(0.5, f.per100.proteinG);
  const costPerCal = (f) => f.pricePer100g / Math.max(1, f.per100.kcal);
  const proteinPool = baseAllowed.filter((f) => f.per100.proteinG >= 6 && f.per100.proteinG <= 40).sort((a, b) => costPerProtein(a) - costPerProtein(b));
  const carbPool = baseAllowed.filter((f) => f.per100.carbsG >= 12 && f.category !== 'oils-fats' && f.per100.fatG <= 12).sort((a, b) => costPerCal(a) - costPerCal(b));
  const vegPool = baseAllowed.filter((f) => f.category === 'vegetables').sort((a, b) => costPerCal(a) - costPerCal(b));
  const fruitPool = baseAllowed.filter((f) => f.category === 'fruits').sort((a, b) => costPerCal(a) - costPerCal(b));
  const fatPool = baseAllowed.filter((f) => ['oils-fats', 'nuts-seeds'].includes(f.category)).sort((a, b) => a.pricePer100g - b.pricePer100g);
  const breakfastPool = baseAllowed.filter((f) => ['breads-cereals', 'dairy', 'eggs'].includes(f.category) || /poha|upma|idli|dosa|oats|milk|yogurt|curd|bread|roti|chapati|banana|egg/i.test(f.name)).sort((a, b) => costPerProtein(a) - costPerProtein(b));
  // Distinct picks for variety: choose up to 3 of each pool, skipping near-duplicates with the same base name.
  const distinct = (pool, max) => {
    const out = [];
    const seen = new Set();
    for (const f of pool) {
      const key = f.name.toLowerCase().split(/[,(\-]/)[0].trim();
      if (seen.has(key)) continue;
      seen.add(key); out.push(f);
      if (out.length >= max) break;
    }
    return out;
  };
  const proteins = distinct(proteinPool, 4);
  const carbs = distinct(carbPool, 4);
  const vegs = distinct(vegPool, 4);
  const fruits = distinct(fruitPool, 3);
  const fats = distinct(fatPool, 2);
  const breakfasts = distinct(breakfastPool, 4);
  function addFood(food, grams, reason) {
    if (!food || grams <= 0) return null;
    const wantCost = (grams * food.pricePer100g) / 100;
    const remaining = dailyBudget - dailyCost;
    if (wantCost > remaining + 0.0001) {
      grams = Math.floor(((remaining * 100) / food.pricePer100g) * 10) / 10;
      if (grams < 15) return null;
    }
    const nut = itemNutrition(food, grams);
    if (nut.calories <= 0) return null;
    dailyCost += (grams * food.pricePer100g) / 100;
    protein += nut.proteinG; calories += nut.calories;
    const cur = chosenMap.get(food.id) ?? { food, grams: 0, reason };
    cur.grams += grams; chosenMap.set(food.id, cur);
    return { food, grams, ...nut };
  }
  // Protein sources: primary covers ~65% of the non-breakfast need, secondary covers the rest.
  const needByProtein = proteins.slice(0, 2);
  if (needByProtein.length === 0) {
    // Fall back to any allowed food with the highest protein.
    const fallback = [...baseAllowed].sort((a, b) => b.per100.proteinG - a.per100.proteinG)[0];
    if (fallback) needByProtein.push(fallback);
  }
  needByProtein.forEach((f, i) => {
    const share = i === 0 ? 0.62 : 0.38;
    const gap = Math.max(0, needProtein - protein);
    const grams = Math.min(450, Math.max(40, Math.round(((gap * share) / Math.max(1, f.per100.proteinG)) * 100) / 10));
    addFood(f, grams, 'protein');
  });
  // If the budget was too small, try a cheaper protein source from the pool to close the gap.
  if (protein < needProtein * 0.85) {
    for (const f of proteinPool.slice(1, 8)) {
      if (protein >= needProtein * 0.95) break;
      const gap = needProtein - protein;
      const grams = Math.min(300, Math.max(30, Math.round((gap / Math.max(1, f.per100.proteinG)) * 100) / 10));
      const added = addFood(f, grams, 'protein');
      if (!added) continue;
    }
  }
  // Carbohydrates fill most of the remaining calorie target.
  const carbGoal = Math.min(tcarb, Math.max(0, (needCalories - calories) * 0.72 / 4));
  for (const f of carbs.slice(0, 2)) {
    if (calories >= needCalories * 0.88) break;
    const gapCarbs = Math.max(0, carbGoal - [...chosenMap.values()].reduce((t, c) => t + itemNutrition(c.food, c.grams).carbsG, 0));
    if (gapCarbs <= 2) break;
    const grams = Math.min(350, Math.max(40, Math.round((gapCarbs / Math.max(1, f.per100.carbsG)) * 50) / 10));
    addFood(f, grams, 'carb');
  }
  // Vegetables, fruit and a small amount of fat.
  if (vegs[0]) addFood(vegs[0], 150, 'vegetable');
  if (fruits[0]) addFood(fruits[0], 120, 'fruit');
  const remainingCal = Math.max(0, needCalories - calories);
  if (fats[0] && remainingCal > 30) {
    const grams = Math.min(25, Math.max(5, Math.round((remainingCal / Math.max(1, fats[0].per100.kcal)) * 100) / 10));
    addFood(fats[0], grams, 'fat');
  }
  if (breakfasts[0] && calories < needCalories * 0.82) {
    // A breakfast staple helps reach the calorie target and adds realistic meal structure.
    const f = breakfasts[0];
    const gap = Math.max(0, needCalories * 0.7 - calories);
    if (gap > 40) addFood(f, Math.min(180, Math.max(30, Math.round((gap / Math.max(1, f.per100.kcal)) * 80) / 10)), 'breakfast');
  }
  // If calories are still short, add a cheap calorie-dense carb within budget.
  if (calories < needCalories * 0.85 && carbs[2]) {
    const f = carbs[2];
    const grams = Math.min(300, Math.max(30, Math.round(((needCalories - calories) / Math.max(1, f.per100.kcal)) * 85) / 10));
    addFood(f, grams, 'carb');
  }
  const picked = [...chosenMap.values()];
  const items = picked.map(({ food, grams }) => {
    const nut = itemNutrition(food, grams);
    const costPerDay = (grams * food.pricePer100g) / 100;
    const serving = servingText(food, grams);
    return {
      id: food.id, name: food.name, unit: serving.unit, qtyPerDay: serving.qty, gramsPerDay: Math.round(grams),
      proteinG: Math.round(nut.proteinG), calories: Math.round(nut.calories), costPerDay: round2(costPerDay), monthlyCost: round2(costPerDay * days),
      veg: food.veg, category: food.category,
    };
  });
  const monthlyCost = Math.min(budget, round2(dailyCost * days));
  const totalProtein = Math.round(protein), totalCalories = Math.round(calories);
  // 7-day rotating menu: alternate top picks by day so the plan is not identical every day.
  const alt = { protein: proteins.slice(0, 4), carb: carbs.slice(0, 4), veg: vegs.slice(0, 4), fruit: fruits.slice(0, 4), fat: fats.slice(0, 2), breakfast: breakfasts.slice(0, 4) };
  const mealSlots = ['breakfast', 'lunch', 'snack', 'preworkout', 'postworkout', 'dinner'];
  const slotNotes = { breakfast: 'Start the day with protein and slow carbs.', lunch: 'Main meal: protein, carbs and vegetables.', snack: 'Fruit or a light snack.', preworkout: 'Small carb snack 60-90 minutes before training.', postworkout: 'Protein-rich food or shake after training.', dinner: 'Finish the day with protein and vegetables; adjust carbs to your remaining calories.' };
  const schedule = Array.from({ length: 7 }, (_, d) => ({
    day: d + 1,
    meals: mealSlots.map((slot) => {
      const provided = mealsProvided.includes(slot);
      if (provided) return { slot, provided: true, note: 'Provided meal (hostel, mess or family). Not charged to your food budget and not counted in the extra food total.', items: [], calories: 0, proteinG: 0, costInr: 0 };
      const uses = [];
      const push = (pool, grams, label) => {
        const f = pool.length ? pool[d % pool.length] : null;
        if (!f) return;
        const g = Math.round(grams);
        const nut = itemNutrition(f, g);
        const serving = servingText(f, g);
        uses.push({ name: f.name, qty: Math.round(serving.qty * 10) / 10, unit: serving.unit, grams: g, calories: Math.round(nut.calories), proteinG: Math.round(nut.proteinG * 10) / 10, carbsG: Math.round(nut.carbsG * 10) / 10, fatG: Math.round(nut.fatG * 10) / 10, costInr: round2((g * f.pricePer100g) / 100), label });
      };
      const daily = (reason) => picked.filter((p) => p.reason === reason).reduce((t, p) => t + p.grams, 0);
      if (slot === 'breakfast') { push(alt.breakfast, daily('breakfast') || 60, 'breakfast'); push(alt.fruit, daily('fruit') * 0.5 || 60, 'fruit'); }
      else if (slot === 'lunch') { push(alt.carb, (daily('carb') * 0.5) || 100, 'carb'); push(alt.protein, (daily('protein') * 0.45) || 80, 'protein'); push(alt.veg, (daily('vegetable') * 0.5) || 75, 'vegetable'); }
      else if (slot === 'dinner') { push(alt.carb, (daily('carb') * 0.5) || 100, 'carb'); push(alt.protein, (daily('protein') * 0.55) || 80, 'protein'); push(alt.veg, (daily('vegetable') * 0.5) || 75, 'vegetable'); }
      else if (slot === 'snack') { push(alt.fruit, daily('fruit') * 0.5 || 60, 'fruit'); push(alt.fat, daily('fat') * 0.5 || 10, 'fat'); }
      else if (slot === 'preworkout') { push(alt.fruit, 60, 'fruit'); }
      else if (slot === 'postworkout') { push(alt.protein, daily('protein') * 0.15 || 30, 'protein'); }
      const totals = uses.reduce((t, u) => ({ calories: t.calories + u.calories, proteinG: t.proteinG + u.proteinG, costInr: t.costInr + u.costInr }), { calories: 0, proteinG: 0, costInr: 0 });
      return { slot, provided: false, note: slotNotes[slot], items: uses, calories: Math.round(totals.calories), proteinG: Math.round(totals.proteinG), costInr: round2(totals.costInr) };
    }),
  }));
  // Weekly grocery list with affordable substitutions.
  const groceryList = items.map((it) => {
    const g = it.gramsPerDay * 7;
    return {
      name: it.name, qty: g >= 1000 ? Math.round((g / 1000) * 10) / 10 : Math.round(g), unit: g >= 1000 ? 'kg' : 'g',
      weeklyGrams: Math.round(g), weeklyCostInr: round2(it.costPerDay * 7), category: it.category,
    };
  }).sort((a, b) => b.weeklyCostInr - a.weeklyCostInr);
  const poolFor = { protein: proteins, carb: carbs, vegetable: vegs, fruit: fruits, fat: fats, breakfast: breakfasts };
  const swaps = [];
  for (const p of picked.slice(0, 8)) {
    const reason = p.reason === 'breakfast' ? 'breakfast' : p.reason;
    const options = (poolFor[reason] ?? []).filter((f) => f.id !== p.food.id).slice(0, 2);
    for (const o of options) {
      const nutOld = itemNutrition(p.food, 100), nutNew = itemNutrition(o, 100);
      swaps.push({ from: p.food.name, to: o.name, nutritionNote: `${Math.round(nutNew.proteinG)} g protein vs ${Math.round(nutOld.proteinG)} g per 100 g`, estimatedCostNote: `₹${round2(o.pricePer100g)} vs ₹${round2(p.food.pricePer100g)} per 100 g (estimate)` });
    }
  }
  const shortfall = totalProtein < needProtein * 0.9
    ? { proteinGapG: Math.round(needProtein - totalProtein), note: `This budget covers about ${totalProtein} g of the ${Math.round(needProtein)} g protein needed for the meals you pay for. Add cheap protein such as pulses, eggs, curd or soya, raise the food budget, or use the provided hostel/mess meals for part of the day.` }
    : totalCalories < needCalories * 0.85
      ? { proteinGapG: 0, note: `The budget covers protein, but calories reach about ${totalCalories} of ${Math.round(needCalories)} kcal. Add a cheap calorie source such as rice, roti, oats or banana within your budget.` }
      : null;
  const mealIdeas = schedule[0].meals.filter((m) => !m.provided).map((m) => `${m.slot === 'snack' ? 'Evening snack' : m.slot.replace('preworkout', 'Pre-workout').replace('postworkout', 'Post-workout').replace(/^./, (c) => c.toUpperCase())}: ${m.items.map((i) => `${i.name} (${i.qty} ${i.unit})`).join(', ') || 'see plan'}.`);
  return {
    days, dailyBudgetInr: round2(dailyBudget), monthlyBudgetInr: budget,
    targets: { calories: tcal, proteinG: tpro, carbsG: tcarb, fatG: tfat, fiberG: targets.fiberG ?? Math.round((tcal / 1000) * 14), waterMl: targets.waterMl },
    estimates: { bmr: targets.bmr, tdee: targets.tdee, completeProfile: targets.known },
    diet, hostelMeals, mealsProvided, cooking,
    coverage: { proteinG: totalProtein, calories: totalCalories, carbsG: Math.round(picked.reduce((t, p) => t + itemNutrition(p.food, p.grams).carbsG, 0)), fatG: Math.round(picked.reduce((t, p) => t + itemNutrition(p.food, p.grams).fatG, 0)) },
    shortfall, items, monthlyCost, withinBudget: monthlyCost <= budget + 0.01, mealIdeas, schedule, groceryList, swaps,
    note: 'All food prices are planning estimates in INR per 100 g for a typical Indian city and can differ by store, brand and season. Nutrients come from USDA FoodData Central and from curated Indian and supplement estimates. Targets are Mifflin-St Jeor estimates, not medical advice. Provided hostel or mess meals are not charged to your budget.',
  };
}
