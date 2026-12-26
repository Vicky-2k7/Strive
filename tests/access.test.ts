import { describe, expect, test } from 'bun:test';
import { makeClient, makeTestEnv, registerUser } from './helpers';

async function registerOwner(env: any) {
  env.OWNER_EMAIL = 'owner@strive.test';
  const client = makeClient(env);
  const res = await client.post('/api/auth/register', {
    email: 'owner@strive.test', password: 'owner-password-long', name: 'Owner', username: 'striveowner',
  });
  if (res.status !== 201) throw new Error(`owner register failed: ${res.status} ${JSON.stringify(res.data)}`);
  return { client, id: res.data.user.id as string };
}

async function setConfig(env: any, key: string, value: string) {
  await env.DB.prepare('INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
}

describe('open access mode and owner admin dashboard', () => {
  test('Open Access Mode is the default: all Pro features are free and no upgrade is required', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.entitlement.mode).toBe('open');
    expect(boot.data.entitlement.plan).toBe('pro');
    expect(boot.data.entitlement.source).toBe('open_access');
    expect(Object.values(boot.data.entitlement.features).every(Boolean)).toBe(true);
    expect(boot.data.access.mode).toBe('open');
    await a.client.put('/api/profile', { name: 'Athlete', age: 22, gender: 'male', heightCm: 175, weightKg: 70 });
    const plan = await a.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 });
    expect(plan.status).toBe(200);
    // Feature use is recorded on the server for the owner dashboard.
    const usage = await env.DB.prepare("SELECT COUNT(*) AS n FROM usage_events WHERE user_id = ? AND feature = 'meal_planner'").bind(a.id).first();
    expect(Number(usage.n)).toBe(1);
  });

  test('admin routes are owner-only and reject normal users and guests', async () => {
    const env = makeTestEnv();
    const owner = await registerOwner(env);
    const normal = await registerUser(env);
    const guest = makeClient(env);
    await guest.post('/api/auth/guest', {});
    expect((await normal.client.get('/api/admin/overview')).status).toBe(403);
    expect((await normal.client.get('/api/admin/overview')).data.code).toBe('owner_only');
    expect((await normal.client.put('/api/admin/config', { accessMode: 'open' })).status).toBe(403);
    expect((await normal.client.post('/api/admin/promo', { days: 30 })).status).toBe(403);
    expect((await guest.get('/api/admin/overview')).status).toBe(403);
    expect((await owner.client.get('/api/admin/overview')).status).toBe(200);
    expect((await normal.client.get('/api/auth/me')).data.user.isOwner).toBe(false);
    expect((await owner.client.get('/api/auth/me')).data.user.isOwner).toBe(true);
  });

  test('owner sees real aggregate stats, usage, feedback, promo codes and zero AI cost', async () => {
    const env = makeTestEnv();
    const owner = await registerOwner(env);
    const a = await registerUser(env);
    await a.client.put('/api/profile', { name: 'Athlete', age: 22, gender: 'male', heightCm: 175, weightKg: 70 });
    await a.client.put('/api/sessions/sess-owner-1', {
      id: 'sess-owner-1', name: 'Push', startedAt: new Date().toISOString(), finishedAt: new Date(Date.now() + 40 * 60000).toISOString(),
      status: 'completed', exercises: [{ id: 'e0', exerciseId: 'bb_bench_press', position: 0, status: 'completed', sets: [{ id: 's0', setIndex: 0, weightKg: 50, reps: 8, done: true }] }],
    });
    await a.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 });
    await a.client.post('/api/feedback', { category: 'feature', message: 'Please add a weekly summary card.' });
    const anon = makeClient(env);
    expect((await anon.post('/api/contact', { name: 'Visitor', email: 'visitor@example.com', message: 'I have a question about STRIVE.' })).status).toBe(201);
    const overview = await owner.client.get('/api/admin/overview');
    expect(overview.status).toBe(200);
    expect(overview.data.stats.usersTotal).toBe(2);
    expect(overview.data.stats.registered).toBe(2);
    expect(overview.data.stats.activeUsers7d).toBe(1);
    expect(overview.data.stats.workoutsTotal).toBe(1);
    expect(overview.data.stats.mode).toBe('open');
    expect(overview.data.usage.some((u: any) => u.feature === 'meal_planner' && u.uses === 1)).toBe(true);
    expect(overview.data.ai.requests).toBe(0);
    expect(overview.data.ai.costInr).toBe(0);
    expect(overview.data.feedback.total).toBe(2);
    expect(overview.data.feedback.recent.some((f: any) => f.category === 'contact')).toBe(true);
    expect(overview.data.users.some((u: any) => u.email === 'owner@strive.test' && u.role === 'owner')).toBe(true);
    // Mark one feedback item as reviewed.
    const fb = overview.data.feedback.recent.find((f: any) => f.category === 'feature');
    expect((await owner.client.put(`/api/admin/feedback/${fb.id}`, { status: 'reviewed' })).status).toBe(200);
    const after = await owner.client.get('/api/admin/feedback');
    expect(after.data.feedback.find((f: any) => f.id === fb.id).status).toBe('reviewed');
  });

  test('owner switches modes and pricing without a rebuild; paid restrictions need monetization on', async () => {
    const env = makeTestEnv();
    const owner = await registerOwner(env);
    const a = await registerUser(env);
    // Freemium without monetization is rejected.
    const bad = await owner.client.put('/api/admin/config', { accessMode: 'freemium' });
    expect(bad.status).toBe(400);
    expect(bad.data.code).toBe('monetization_required');
    // Enable monetization, set configurable pricing and trial, then switch to Freemium.
    const ok = await owner.client.put('/api/admin/config', {
      accessMode: 'freemium', monetizationEnabled: true, priceMonthlyInr: 199, priceYearlyInr: 1499, trialDays: 7, adsEnabled: true,
      announcement: 'STRIVE Pro arrives next month.',
    });
    expect(ok.status).toBe(200);
    expect(ok.data.config.effectiveMode).toBe('freemium');
    expect(ok.data.access.adsEnabled).toBe(true);
    const sub = await a.client.get('/api/subscription');
    expect(sub.data.entitlement.plan).toBe('free');
    expect(sub.data.entitlement.mode).toBe('freemium');
    expect(sub.data.pricing.monthlyInr).toBe(199);
    expect(sub.data.pricing.yearlyInr).toBe(1499);
    expect(sub.data.pricing.trialDays).toBe(7);
    // Users are notified before paid restrictions start.
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.notifications.some((n: any) => /Pro plans are coming/i.test(n.title) && /STRIVE Pro arrives next month/i.test(n.body))).toBe(true);
    // Meal planner is gated again in Freemium mode.
    await a.client.put('/api/profile', { name: 'Athlete', age: 22, gender: 'male', heightCm: 175, weightKg: 70 });
    expect((await a.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 })).status).toBe(403);
    // Feature allocation can be changed: make only the meal planner free.
    const alloc = await owner.client.put('/api/admin/config', { featureTiers: { meal_planner: 'free' } });
    expect(alloc.data.config.featureTiers.meal_planner).toBe('free');
    expect(alloc.data.config.featureTiers.muscle_intel).toBe('pro');
    expect((await a.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 })).status).toBe(200);
    const check = await a.client.get('/api/entitlement/check');
    expect(check.data.features.meal_planner).toBe(true);
    expect(check.data.features.muscle_intel).toBe(false);
    // Switching back to Open Access unlocks everything and notifies users.
    const back = await owner.client.put('/api/admin/config', { accessMode: 'open' });
    expect(back.data.config.effectiveMode).toBe('open');
    expect((await a.client.get('/api/bootstrap')).data.entitlement.plan).toBe('pro');
    expect((await a.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 })).status).toBe(200);
    // In Open Access Mode ads are never shown.
    expect(back.data.access.adsEnabled).toBe(false);
  });

  test('users can turn off individual notification categories', async () => {
    const env = makeTestEnv();
    const owner = await registerOwner(env);
    const a = await registerUser(env);
    const st = await a.client.put('/api/settings', { notifications: { billing: false, buddy: true } });
    expect(st.status).toBe(200);
    expect(st.data.settings.notifications.billing).toBe(false);
    expect(st.data.settings.notifications.buddy).toBe(true);
    // Owner switches to Freemium: a is notified, a user with billing off is not.
    const b = await registerUser(env);
    await b.client.put('/api/settings', { notifications: { billing: false } });
    await owner.client.put('/api/admin/config', { accessMode: 'freemium', monetizationEnabled: true });
    const bootA = await a.client.get('/api/bootstrap');
    expect(bootA.data.notifications.some((n: any) => n.type === 'billing')).toBe(false);
    expect((await b.client.get('/api/bootstrap')).data.notifications.some((n: any) => n.type === 'billing')).toBe(false);
    // A user who keeps billing on does receive it, and other categories still work.
    const c = await registerUser(env);
    await c.client.put('/api/settings', { notifications: { billing: false } });
    await owner.client.put('/api/admin/config', { accessMode: 'open' });
    expect((await c.client.get('/api/bootstrap')).data.notifications.some((n: any) => n.type === 'billing')).toBe(false);
    const d = await registerUser(env);
    await owner.client.put('/api/admin/config', { accessMode: 'freemium', monetizationEnabled: true });
    expect((await d.client.get('/api/bootstrap')).data.notifications.some((n: any) => n.type === 'billing')).toBe(true);
  });

  test('Testing mode lets the owner simulate Free and Pro accounts', async () => {
    const env = makeTestEnv();
    const owner = await registerOwner(env);
    const normal = await registerUser(env);
    expect((await owner.client.post('/api/admin/simulate', { plan: 'free' })).status).toBe(409);
    await setConfig(env, 'access_mode', 'testing');
    await owner.client.put('/api/profile', { name: 'Owner', age: 30, gender: 'male', heightCm: 175, weightKg: 75 });
    const simFree = await owner.client.post('/api/admin/simulate', { plan: 'free' });
    expect(simFree.status).toBe(200);
    expect(simFree.data.entitlement.plan).toBe('free');
    expect(simFree.data.entitlement.simulated).toBe(true);
    expect(simFree.data.entitlement.source).toBe('testing_simulation');
    const denied = await owner.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 });
    expect(denied.status).toBe(403);
    expect(denied.data.code).toBe('pro_required');
    const simPro = await owner.client.post('/api/admin/simulate', { plan: 'pro' });
    expect(simPro.data.entitlement.plan).toBe('pro');
    expect((await owner.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 })).status).toBe(200);
    const simOff = await owner.client.post('/api/admin/simulate', { plan: 'off' });
    expect(simOff.data.entitlement.plan).toBe('pro');
    expect(simOff.data.entitlement.simulated).toBe(false);
    // Normal users cannot use the testing controls and keep free launch access in Testing mode.
    expect((await normal.client.post('/api/admin/simulate', { plan: 'free' })).status).toBe(403);
    expect((await normal.client.get('/api/bootstrap')).data.entitlement.plan).toBe('pro');
  });
});

describe('promotional access, feedback and account deletion', () => {
  test('owner creates promo codes; users redeem them and limits/disable are enforced', async () => {
    const env = makeTestEnv();
    const owner = await registerOwner(env);
    const a = await registerUser(env);
    const b = await registerUser(env);
    await setConfig(env, 'access_mode', 'freemium');
    await setConfig(env, 'monetization_enabled', '1');
    const created = await owner.client.post('/api/admin/promo', { code: 'LAUNCH30', days: 30, maxUses: 1 });
    expect(created.status).toBe(201);
    expect(created.data.promo.code).toBe('LAUNCH30');
    const dup = await owner.client.post('/api/admin/promo', { code: 'LAUNCH30' });
    expect(dup.status).toBe(409);
    const redeemed = await a.client.post('/api/promo/redeem', { code: 'launch30' });
    expect(redeemed.status).toBe(200);
    expect(redeemed.data.entitlement.plan).toBe('pro');
    expect(redeemed.data.entitlement.source).toBe('promo:LAUNCH30');
    expect((await a.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 })).status).toBe(200);
    // Limit reached.
    expect((await b.client.post('/api/promo/redeem', { code: 'LAUNCH30' })).status).toBe(409);
    // New code, disable it, then it cannot be redeemed.
    const second = await owner.client.post('/api/admin/promo', { code: 'PAUSED', days: 7 });
    expect((await owner.client.put(`/api/admin/promo/${second.data.promo.id}`, { active: false })).status).toBe(200);
    expect((await b.client.post('/api/promo/redeem', { code: 'PAUSED' })).status).toBe(404);
    expect((await b.client.post('/api/promo/redeem', { code: 'NOPE' })).status).toBe(404);
    // Owner can grant promotional access directly by username.
    const grant = await owner.client.post('/api/admin/promo/grant', { identifier: b.user.username, days: 14 });
    expect(grant.status).toBe(200);
    expect((await b.client.get('/api/subscription')).data.entitlement.plan).toBe('pro');
  });

  test('feedback, public contact, usage tracking and export/deletion stay consistent', async () => {
    const env = makeTestEnv();
    const owner = await registerOwner(env);
    const a = await registerUser(env);
    expect((await a.client.post('/api/feedback', { category: 'bug', message: 'x' })).status).toBe(400);
    expect((await a.client.post('/api/feedback', { category: 'bug', message: 'The update button did not save my note.' })).status).toBe(201);
    expect((await makeClient(env).post('/api/contact', { name: 'Visitor', email: 'not-an-email', message: 'Hello there' })).status).toBe(400);
    expect((await makeClient(env).post('/api/contact', { name: 'Visitor', email: 'visitor@example.com', message: 'Hello STRIVE team.' })).status).toBe(201);
    expect((await a.client.post('/api/usage', { feature: 'Bad Feature!' })).status).toBe(400);
    expect((await a.client.post('/api/usage', { feature: 'ai_assistant', costInr: 0.25 })).status).toBe(200);
    const overview = await owner.client.get('/api/admin/overview');
    expect(overview.data.usage.find((u: any) => u.feature === 'ai_assistant').uses).toBe(1);
    expect(overview.data.ai.requests).toBe(1);
    expect(overview.data.ai.costInr).toBe(0.25);
    // Account deletion removes the user's feedback and usage events but not the public contact message.
    await a.client.del('/api/me', { confirm: 'DELETE' });
    const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM feedback WHERE user_id = ?').bind(a.id).first();
    expect(Number(left.n)).toBe(0);
    const usageLeft = await env.DB.prepare('SELECT COUNT(*) AS n FROM usage_events WHERE user_id = ?').bind(a.id).first();
    expect(Number(usageLeft.n)).toBe(0);
    const contactLeft = await env.DB.prepare("SELECT COUNT(*) AS n FROM feedback WHERE category = 'contact'").first();
    expect(Number(contactLeft.n)).toBe(1);
  });
});

describe('free plan limits in Freemium mode', () => {
  test('free accounts are limited to 3 routines and 1 Gym Bro; Pro unlocks both', async () => {
    const env = makeTestEnv();
    const owner = await registerOwner(env);
    await setConfig(env, 'access_mode', 'freemium');
    await setConfig(env, 'monetization_enabled', '1');
    const a = await registerUser(env);
    const b = await registerUser(env);
    const c = await registerUser(env);
    const d = await registerUser(env);
    const planOf = (n: number) => ({
      id: `plan-${n}`, name: 'My plan', days: Array.from({ length: n }, (_, i) => ({ id: `day-${i}`, name: `Day ${i}`, focus: 'Full body', exercises: [] })), schedule: [0, 1, 2, 3].slice(0, n),
    });
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.entitlement.plan).toBe('free');
    expect(boot.data.entitlement.limits).toEqual({ buddies: 1, routines: 3 });
    // More than 3 routines is rejected for a Free account.
    const tooMany = await a.client.put('/api/plan', planOf(4));
    expect(tooMany.status).toBe(403);
    expect(tooMany.data.code).toBe('free_limit_routines');
    expect((await a.client.put('/api/plan', planOf(3))).status).toBe(200);
    // First Gym Bro is allowed; a second one is rejected for both sides of the request.
    expect((await b.client.post('/api/friends/request', { userId: a.id })).status).toBe(200);
    expect((await a.client.post('/api/friends/accept', { userId: b.id })).status).toBe(200);
    expect((await c.client.post('/api/friends/request', { userId: a.id })).status).toBe(200);
    const denied = await a.client.post('/api/friends/accept', { userId: c.id });
    expect(denied.status).toBe(403);
    expect(denied.data.code).toBe('free_limit_buddies');
    expect((await a.client.get('/api/bootstrap')).data.friends.length).toBe(1);
    // Auto-accepting an incoming request also respects the limit of the other account.
    expect((await a.client.post('/api/friends/request', { userId: c.id })).status).toBe(403);
    expect((await d.client.post('/api/friends/request', { userId: a.id })).status).toBe(200);
    // Owner grant makes the account Pro: both limits are lifted.
    expect((await owner.client.post('/api/admin/promo/grant', { identifier: a.user.username, days: 14 })).status).toBe(200);
    const bootPro = await a.client.get('/api/bootstrap');
    expect(bootPro.data.entitlement.plan).toBe('pro');
    expect(bootPro.data.entitlement.limits).toEqual({ buddies: null, routines: null });
    expect((await a.client.post('/api/friends/accept', { userId: c.id })).status).toBe(200);
    expect((await a.client.post('/api/friends/accept', { userId: d.id })).status).toBe(200);
    expect((await a.client.put('/api/plan', planOf(4))).status).toBe(200);
  });
});
