import { describe, expect, test } from 'bun:test';
import { makeClient, makeTestEnv, registerUser } from './helpers';

function todayKey(offsetDays = 0) {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function makeSessionDoc(id: string, opts: { weight?: number; reps?: number; date?: Date; name?: string } = {}) {
  const start = opts.date ?? new Date();
  const w = opts.weight ?? 40; const r = opts.reps ?? 10;
  return {
    id, name: opts.name ?? 'Push', startedAt: start.toISOString(), finishedAt: new Date(start.getTime() + 40 * 60000).toISOString(), durationMin: 40,
    notes: '', status: 'completed',
    exercises: [{
      id: `${id}-e0`, exerciseId: 'bb_bench_press', position: 0, status: 'completed',
      sets: [
        { id: `${id}-s0`, setIndex: 0, weightKg: w, reps: r, rpe: 8, done: true },
        { id: `${id}-s1`, setIndex: 1, weightKg: w, reps: r, rpe: 8, done: true },
      ],
    }],
  };
}

const PRO_FEATURES = ['muscle intelligence', 'heatmap', 'coach', 'strength analytics', 'meal planner'];

describe('auth and sessions', () => {
  test('health check is public; protected routes need a session', async () => {
    const env = makeTestEnv();
    const anon = makeClient(env);
    const health = await anon.get('/api/health');
    expect(health.status).toBe(200);
    expect((await anon.get('/api/bootstrap')).status).toBe(401);
    expect((await anon.put('/api/profile', {})).status).toBe(401);
    expect((await anon.get('/api/auth/me')).status).toBe(401);
  });

  test('register, me, logout, login and password recovery with a recovery code', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    expect(a.recoveryCode).toMatch(/^[A-F0-9]{6}-[A-F0-9]{6}-[A-F0-9]{6}$/);
    const me = await a.client.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.data.user.email).toBe(a.user.email);
    expect(me.data.user.pass_hash).toBeUndefined();
    expect(me.data.user.pass_salt).toBeUndefined();
    // Duplicate email or username is rejected.
    const dup = await makeClient(env).post('/api/auth/register', { email: a.user.email, password: 'another-password-1', name: 'Dup', username: 'othername' });
    expect(dup.status).toBe(409);
    const weak = await makeClient(env).post('/api/auth/register', { email: 'weak@example.com', password: '123', name: 'Weak', username: 'weakling' });
    expect(weak.status).toBe(400);
    // Logout then me fails.
    expect((await a.client.post('/api/auth/logout')).status).toBe(200);
    expect((await a.client.get('/api/auth/me')).status).toBe(401);
    // Wrong password fails, correct password works.
    expect((await a.client.post('/api/auth/login', { email: a.user.email, password: 'wrong-password' })).status).toBe(401);
    expect((await a.client.post('/api/auth/login', { email: a.user.email, password: a.password })).status).toBe(200);
    // Recovery code resets the password and returns a new code.
    const fresh = makeClient(env);
    const badCode = await fresh.post('/api/auth/recover', { email: a.user.email, recoveryCode: 'AAAAAA-BBBBBB-CCCCCC', newPassword: 'new-password-123' });
    expect([400, 401]).toContain(badCode.status);
    const rec = await fresh.post('/api/auth/recover', { email: a.user.email, recoveryCode: a.recoveryCode, newPassword: 'new-password-123' });
    expect(rec.status).toBe(200);
    expect(rec.data.recoveryCode).not.toBe(a.recoveryCode);
    // Old password no longer works, new one does, and the old recovery code is dead.
    expect((await makeClient(env).post('/api/auth/login', { email: a.user.email, password: a.password })).status).toBe(401);
    expect((await makeClient(env).post('/api/auth/login', { email: a.user.email, password: 'new-password-123' })).status).toBe(200);
    expect([400, 401]).toContain((await makeClient(env).post('/api/auth/recover', { email: a.user.email, recoveryCode: a.recoveryCode, newPassword: 'third-password-1' })).status);
  });

  test('guest login creates a usable guest account', async () => {
    const env = makeTestEnv();
    const c = makeClient(env);
    const res = await c.post('/api/auth/guest', {});
    expect(res.status).toBe(201);
    expect(res.data.user.isGuest).toBe(true);
    const boot = await c.get('/api/bootstrap');
    expect(boot.status).toBe(200);
    // Open Access Mode is the launch default: every Pro feature is free for guests too.
    expect(boot.data.entitlement.plan).toBe('pro');
    expect(boot.data.entitlement.mode).toBe('open');
    expect(boot.data.entitlement.source).toBe('open_access');
  });

  test('cross-origin state-changing requests are blocked', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const res = await a.client.req('POST', '/api/sessions/x', { id: 'x', name: 'X' }, { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });
});

describe('profile, settings, plan and bootstrap', () => {
  test('bootstrap returns the full app state with private defaults', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.status).toBe(200);
    for (const key of ['user', 'profile', 'settings', 'program', 'sessions', 'weights', 'photos', 'nutrition', 'recovery', 'friends', 'challenges', 'notifications', 'entitlement', 'pricing']) {
      expect(boot.data).toHaveProperty(key);
    }
    // Privacy defaults: sharing off for weight/photos, sharing of activity can be turned off by the user.
    expect(boot.data.settings.privacy.shareWeight).toBe(false);
    expect(boot.data.settings.privacy.sharePhotos).toBe(false);
    expect(boot.data.pricing.monthlyInr).toBe(149);
    expect(boot.data.pricing.yearlyInr).toBe(999);
  });

  test('profile, plan and settings save and come back', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const profile = { name: 'Scenario Athlete', age: 22, gender: 'male', experience: '1to2y', primaryGoal: 'muscle-gain', daysPerWeek: 6, sessionMinutes: 60, preferredDays: [0, 1, 2, 3, 4, 5], limitations: [], equipment: ['dumbbell', 'bodyweight'], onboarded: true };
    const putP = await a.client.put('/api/profile', profile);
    expect(putP.status).toBe(200);
    expect(putP.data.profile.onboarded).toBe(true);
    expect(putP.data.profile.daysPerWeek).toBe(6);
    // Clamping of out-of-range values.
    const clamp = await a.client.put('/api/profile', { ...profile, age: 5, daysPerWeek: 99 });
    expect(clamp.data.profile.age).toBe(13);
    expect(clamp.data.profile.daysPerWeek).toBe(7);
    const plan = { id: 'prog-test', name: '6-day Push / Pull / Legs', split: 'ppl', goal: 'muscle-gain', schedule: [0, 1, 2, 3, 4, 5], createdAt: new Date().toISOString(), days: [{ id: 'ppl-0', name: 'Push', focus: 'Chest, shoulders, triceps', exercises: [{ exerciseId: 'bb_bench_press', sets: 4, reps: '8–12', restSec: 90 }] }] };
    expect((await a.client.put('/api/plan', plan)).status).toBe(200);
    const st = await a.client.put('/api/settings', { theme: 'light', privacy: { shareActivity: false } });
    expect(st.status).toBe(200);
    expect(st.data.settings.theme).toBe('light');
    expect(st.data.settings.privacy.shareActivity).toBe(false);
    expect(st.data.settings.privacy.shareWeight).toBe(false);
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.profile.experience).toBe('1to2y');
    expect(boot.data.program.id).toBe('prog-test');
    expect(boot.data.settings.theme).toBe('light');
  });

  test('unknown exercise ids are rejected or dropped from sessions (validation)', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const bad = makeSessionDoc('sess-bad');
    bad.exercises[0].exerciseId = 'not_a_real_exercise';
    const res = await a.client.put('/api/sessions/sess-bad', bad);
    if (res.status === 200) {
      expect(res.data.session.exercises.length).toBe(0);
    } else {
      expect([400, 422]).toContain(res.status);
    }
    const badJson = await a.client.req('PUT', '/api/sessions/sess-bad2', 'not parsed body');
    expect(badJson.status).toBe(400);
  });
});

describe('offline-first workouts, idempotency and PRs', () => {
  test('saving the same session twice creates no duplicate and no duplicate PR', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const doc = makeSessionDoc('sess-offline-1', { weight: 60, reps: 8 });
    const first = await a.client.put('/api/sessions/sess-offline-1', doc);
    expect(first.status).toBe(200);
    expect(first.data.newPRs.length).toBeGreaterThan(0);
    expect(first.data.newPRs[0].exerciseId).toBe('bb_bench_press');
    const again = await a.client.put('/api/sessions/sess-offline-1', doc);
    expect(again.status).toBe(200);
    expect(again.data.newPRs.length).toBe(0);
    const sessions = await a.client.get('/api/sessions');
    expect(sessions.data.sessions.length).toBe(1);
    expect(sessions.data.sessions[0].exercises[0].sets.length).toBe(2);
    const prs = await env.DB.prepare('SELECT * FROM personal_records WHERE user_id = ?').bind(a.id).all();
    const e1rm = prs.results!.filter((r: any) => r.exercise_id === 'bb_bench_press' && r.kind === 'e1rm');
    expect(e1rm.length).toBe(1);
    expect(e1rm[0].value).toBeCloseTo(60 * (1 + 8 / 30), 1);
  });

  test('a heavier later session creates a new PR and bootstrap returns the session', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    await a.client.put('/api/sessions/sess-a', makeSessionDoc('sess-a', { weight: 50, reps: 8, date: new Date(Date.now() - 86400000) }));
    const second = await a.client.put('/api/sessions/sess-b', makeSessionDoc('sess-b', { weight: 55, reps: 8 }));
    expect(second.status).toBe(200);
    const prNew = second.data.newPRs.find((p: any) => p.exerciseId === 'bb_bench_press' && p.kind === 'e1rm');
    expect(prNew).toBeDefined();
    expect(prNew.weightKg).toBe(55);
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.sessions.length).toBe(2);
    expect(boot.data.activity.length).toBeGreaterThanOrEqual(1);
    expect(boot.data.activity.some((a: any) => a.type === 'workout')).toBe(true);
  });

  test('a user cannot overwrite or delete another user\'s session', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const b = await registerUser(env);
    const r1 = await a.client.put('/api/sessions/sess-owned', makeSessionDoc('sess-owned'));
    expect(r1.status).toBe(200);
    const steal = await b.client.put('/api/sessions/sess-owned', makeSessionDoc('sess-owned', { weight: 999 }));
    expect(steal.status).toBe(403);
    const del = await b.client.del('/api/sessions/sess-owned');
    expect(del.status).toBe(403);
    const still = await a.client.get('/api/sessions');
    expect(still.data.sessions.length).toBe(1);
    expect(still.data.sessions[0].exercises[0].sets[0].weightKg).toBe(40);
    // The owner can delete it.
    expect((await a.client.del('/api/sessions/sess-owned')).status).toBe(200);
    expect((await a.client.get('/api/sessions')).data.sessions.length).toBe(0);
  });
});

describe('privacy and Gym Bro social', () => {
  test('body weight, photos and nutrition are private; friend summary shows only shared stats', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const b = await registerUser(env);
    const outsider = await registerUser(env);
    await a.client.put('/api/profile', { name: 'A', age: 22, gender: 'male', heightCm: 175, weightKg: 72, daysPerWeek: 4 });
    await a.client.post('/api/weights', { date: todayKey(), weightKg: 72.5, note: 'private' });
    await a.client.post('/api/nutrition', { date: todayKey(), meal: 'Lunch', items: [{ name: 'Dal', qty: 1, calories: 175, proteinG: 12, carbsG: 30, fatG: 1, costInr: 9 }] });
    const photo = await a.client.post('/api/photos', { date: todayKey(), dataUrl: 'data:image/jpeg;base64,AAAA', label: 'private photo' });
    expect(photo.status).toBe(201);
    const photoId = photo.data.photo.id;
    await a.client.put('/api/sessions/sess-a', makeSessionDoc('sess-a'));
    // Friend request from B to A, accepted by A.
    expect((await b.client.post('/api/friends/request', { userId: a.id })).status).toBe(200);
    expect((await a.client.post('/api/friends/accept', { userId: b.id })).status).toBe(200);
    const sum = await b.client.get(`/api/friends/${a.id}/summary`);
    expect(sum.status).toBe(200);
    expect(sum.data.shareActivity).toBe(true);
    expect(Object.keys(sum.data.stats).sort()).toEqual(['consistencyPct', 'coveragePct', 'improvementPct', 'prsCount', 'workouts28d']);
    expect(sum.data.stats.workouts28d).toBeGreaterThanOrEqual(1);
    const raw = JSON.stringify(sum.data);
    expect(raw).not.toContain('72.5');
    expect(raw).not.toContain('private photo');
    expect(raw).not.toContain('Dal');
    expect(raw).not.toContain('body');
    // Outsider and non-friends cannot read the summary.
    expect((await outsider.client.get(`/api/friends/${a.id}/summary`)).status).toBe(403);
    // Photos and weight are not readable by another user.
    expect((await b.client.get(`/api/photos/${photoId}/data`)).status).toBe(403);
    expect((await b.client.del(`/api/photos/${photoId}`)).status).toBe(403);
    expect((await a.client.get(`/api/photos/${photoId}/data`)).status).toBe(200);
    // Friend bootstrap data does not include the other user's private logs.
    const bootB = await b.client.get('/api/bootstrap');
    expect(bootB.data.weights).toEqual([]);
    expect(bootB.data.photos).toEqual([]);
    expect(bootB.data.nutrition).toEqual([]);
  });

  test('activity sharing off hides the friend from summary, leaderboard and activity feed', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const b = await registerUser(env);
    await a.client.put('/api/sessions/sess-a', makeSessionDoc('sess-a'));
    expect((await b.client.post('/api/friends/request', { userId: a.id })).status).toBe(200);
    expect((await a.client.post('/api/friends/accept', { userId: b.id })).status).toBe(200);
    await a.client.put('/api/settings', { privacy: { shareActivity: false, profileVisible: false } });
    const sum = await b.client.get(`/api/friends/${a.id}/summary`);
    expect(sum.status).toBe(200);
    expect(sum.data.shareActivity).toBe(false);
    expect(sum.data.stats).toBeNull();
    const board = await b.client.get('/api/leaderboard?period=week');
    expect(board.status).toBe(200);
    expect(board.data.rows.some((r: any) => r.id === a.id)).toBe(false);
    expect(board.data.rows.some((r: any) => r.id === b.id)).toBe(true);
    expect(typeof board.data.scoring).toBe('string');
    expect(board.data.scoring).toMatch(/consistency/i);
    // Hidden profile does not appear in search.
    const search = await b.client.get('/api/users/search?q=tester');
    expect(search.data.users.some((u: any) => u.id === a.id)).toBe(false);
    // Re-enable activity sharing: a returns to the leaderboard.
    await a.client.put('/api/settings', { privacy: { shareActivity: true, profileVisible: true } });
    const board2 = await b.client.get('/api/leaderboard?period=week');
    expect(board2.data.rows.some((r: any) => r.id === a.id)).toBe(true);
    expect((await b.client.get('/api/users/search?q=tester')).data.users.some((u: any) => u.id === a.id)).toBe(true);
  });

  test('block removes friendship, prevents requests and allows unblock', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const b = await registerUser(env);
    await b.client.post('/api/friends/request', { userId: a.id });
    await a.client.post('/api/friends/accept', { userId: b.id });
    expect((await b.client.get('/api/friends/' + a.id + '/summary')).status).toBe(200);
    expect((await b.client.post('/api/friends/block', { userId: a.id })).status).toBe(200);
    expect((await b.client.post('/api/friends/request', { userId: a.id })).status).toBe(403);
    const bootB = await b.client.get('/api/bootstrap');
    expect(bootB.data.friends.length).toBe(0);
    expect(bootB.data.blocked.some((u: any) => u.id === a.id)).toBe(true);
    expect((await b.client.post('/api/friends/unblock', { userId: a.id })).status).toBe(200);
    expect((await b.client.get('/api/bootstrap')).data.blocked.length).toBe(0);
  });
});

describe('challenges', () => {
  test('private challenge is invite-only, scores use only individual progress, and members are ranked', async () => {
    const env = makeTestEnv();
    const owner = await registerUser(env);
    const friend = await registerUser(env);
    const stranger = await registerUser(env);
    await owner.client.put('/api/profile', { name: 'Owner', daysPerWeek: 3 });
    await friend.client.put('/api/profile', { name: 'Friend', daysPerWeek: 3 });
    await owner.client.put('/api/sessions/sess-o1', makeSessionDoc('sess-o1', { weight: 40 }));
    await owner.client.put('/api/sessions/sess-o2', makeSessionDoc('sess-o2', { weight: 45 }));
    await friend.client.put('/api/sessions/sess-f1', makeSessionDoc('sess-f1', { weight: 100, date: new Date(Date.now() - 86400000) }));
    await friend.client.put('/api/sessions/sess-f2', makeSessionDoc('sess-f2', { weight: 112.5 }));
    await friend.client.post('/api/friends/request', { userId: owner.id });
    await owner.client.post('/api/friends/accept', { userId: friend.id });
    const start = todayKey(-7); const end = todayKey(7);
    const created = await owner.client.post('/api/challenges', {
      name: 'December consistency club', type: 'consistency', startDate: start, endDate: end, description: 'Stay on plan', participantIds: [friend.id],
    });
    expect(created.status).toBe(201);
    const cid = created.data.id;
    // Outsider cannot view or join the private challenge.
    expect((await stranger.client.get(`/api/challenges/${cid}`)).status).toBe(403);
    expect((await stranger.client.post(`/api/challenges/${cid}/join`)).status).toBe(403);
    // A friend of a participant (owner) can join a private challenge via invite; stranger cannot.
    const detail = await friend.client.get(`/api/challenges/${cid}`);
    expect(detail.status).toBe(200);
    expect(detail.data.challenge.name).toBe('December consistency club');
    expect(detail.data.rankings.length).toBe(2);
    expect(detail.data.scoring).toMatch(/planned sessions/i);
    for (const row of detail.data.rankings) {
      expect(row.score).toBeGreaterThanOrEqual(0);
      expect(row.score).toBeLessThanOrEqual(100);
    }
    // The leader with heavier absolute weight does not automatically win strength_pct: only improvement counts.
    const sc = await owner.client.post('/api/challenges', { name: 'Strength progress', type: 'strength_pct', startDate: todayKey(-30), endDate: todayKey(2), participantIds: [friend.id] });
    expect(sc.status).toBe(201);
    const scDetail = await owner.client.get(`/api/challenges/${sc.data.id}`);
    expect(scDetail.data.scoring).toMatch(/never absolute weight/i);
    const ownerRow = scDetail.data.rankings.find((r: any) => r.isMe);
    const friendRow = scDetail.data.rankings.find((r: any) => !r.isMe);
    expect(ownerRow).toBeDefined(); expect(friendRow).toBeDefined();
    // Both improved by the same percentage, so scores match even though the friend lifts much heavier.
    expect(Math.abs(ownerRow.score - friendRow.score)).toBeLessThanOrEqual(1);
    // Validation: bad dates rejected.
    expect((await owner.client.post('/api/challenges', { name: 'Bad', type: 'consistency', startDate: end, endDate: start })).status).toBe(400);
    expect((await owner.client.post('/api/challenges', { name: '', type: 'consistency', startDate: start, endDate: end })).status).toBe(400);
    // Challenge appears in friend bootstrap and notifications were created.
    const bootFriend = await friend.client.get('/api/bootstrap');
    expect(bootFriend.data.challenges.some((c: any) => c.id === cid)).toBe(true);
    expect(bootFriend.data.notifications.some((n: any) => n.type === 'challenge')).toBe(true);
  });
});

async function setMode(env: any, mode: 'open' | 'freemium' | 'testing', monetization = false) {
  await env.DB.prepare("UPDATE app_config SET value = ? WHERE key = 'access_mode'").bind(mode).run();
  await env.DB.prepare("UPDATE app_config SET value = ? WHERE key = 'monetization_enabled'").bind(monetization ? '1' : '0').run();
}

describe('freemium gating and honest payments', () => {
  test('in Freemium mode free users get pro_required for the meal planner; verified Pro opens it', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    // Paid restrictions only apply when the owner turns on Freemium mode and monetization.
    await setMode(env, 'freemium', true);
    await a.client.put('/api/profile', { name: 'Veg Athlete', age: 22, gender: 'male', heightCm: 175, weightKg: 70, primaryGoal: 'muscle-gain', dietPreference: 'veg', nutritionBudgetInr: 2500 });
    const denied = await a.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', days: 30 });
    expect(denied.status).toBe(403);
    expect(denied.data.code).toBe('pro_required');
    // Grant Pro directly in the database (as a verified payment webhook would).
    await env.DB.prepare("UPDATE entitlements SET plan = 'pro', status = 'active', source = 'test' WHERE user_id = ?").bind(a.id).run();
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.entitlement.plan).toBe('pro');
    const allowed = await a.client.post('/api/nutrition/meal-plan', { budgetInr: 2500, diet: 'veg', restrictions: ['eggs'], cooking: 'basic', days: 30 });
    expect(allowed.status).toBe(200);
    const plan = allowed.data;
    expect(plan.days).toBe(30);
    expect(plan.items.length).toBeGreaterThan(0);
    expect(plan.withinBudget).toBe(true);
    expect(plan.monthlyCost).toBeLessThanOrEqual(2500 + 0.01);
    expect(plan.items.every((i: any) => i.veg)).toBe(true);
    for (const it of plan.items) {
      expect(it.monthlyCost).toBeCloseTo(it.costPerDay * 30, 0);
    }
    expect(plan.targets.calories).toBeGreaterThan(2000);
    expect(plan.targets.proteinG).toBeGreaterThan(100);
    expect(plan.mealIdeas.length).toBeGreaterThan(0);
    expect(plan.note).toMatch(/estimates/i);
    // A tiny budget reports a shortfall honestly.
    const tiny = await a.client.post('/api/nutrition/meal-plan', { budgetInr: 400, diet: 'veg', days: 30 });
    expect(tiny.status).toBe(200);
    expect(tiny.data.withinBudget).toBe(true);
    if (tiny.data.coverage.proteinG < tiny.data.targets.proteinG * 0.9) {
      expect(tiny.data.shortfall).not.toBeNull();
      expect(tiny.data.shortfall.proteinGapG).toBeGreaterThan(0);
    }
  });

  test('in Open Access Mode checkout says no purchase is needed; in Freemium mode it never fakes a payment', async () => {
    // Launch default: Open Access Mode, no purchase needed and no fake payment.
    const openEnv = makeTestEnv();
    const openUser = await registerUser(openEnv);
    const openRes = await openUser.client.post('/api/subscription/checkout', { plan: 'monthly' });
    expect(openRes.status).toBe(409);
    expect(openRes.data.code).toBe('no_payment_needed');
    expect((await openUser.client.get('/api/bootstrap')).data.entitlement.plan).toBe('pro');

    const env = makeTestEnv();
    const a = await registerUser(env);
    await setMode(env, 'freemium', true);
    const res = await a.client.post('/api/subscription/checkout', { plan: 'monthly' });
    expect(res.status).toBe(503);
    expect(res.data.code).toBe('payment_unavailable');
    expect(res.data.checkout.amountInr).toBe(149);
    expect(res.data.activation).toMatch(/webhook/i);
    const yearly = await a.client.post('/api/subscription/checkout', { plan: 'yearly' });
    expect(yearly.status).toBe(503);
    expect(yearly.data.checkout.amountInr).toBe(999);
    // Entitlement stays free after a failed checkout.
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.entitlement.plan).toBe('free');
    expect(boot.data.entitlement.mode).toBe('freemium');
    // Pricing is configurable by environment variables.
    const customEnv = makeTestEnv();
    customEnv.PRO_MONTHLY_INR = '199'; customEnv.PRO_YEARLY_INR = '1499';
    const b = await registerUser(customEnv);
    const sub = await b.client.get('/api/subscription');
    expect(sub.data.pricing.monthlyInr).toBe(199);
    expect(sub.data.pricing.yearlyInr).toBe(1499);
    expect(PRO_FEATURES.length).toBe(5);
  });
});

describe('data export, account deletion and legacy import', () => {
  test('export includes the user\'s own data and nothing else', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    await a.client.put('/api/sessions/sess-x', makeSessionDoc('sess-x'));
    await a.client.post('/api/weights', { date: todayKey(), weightKg: 71 });
    const exp = await a.client.get('/api/me/export');
    expect(exp.status).toBe(200);
    expect(exp.data.sessions?.length ?? exp.data.workoutSessions?.length ?? 1).toBeGreaterThanOrEqual(1);
    const raw = JSON.stringify(exp.data);
    expect(raw).toContain('sess-x');
    expect(raw).not.toContain('pass_hash');
    expect(raw).not.toContain('password');
  });

  test('account deletion needs confirmation, removes the user and ends the session', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    await a.client.put('/api/sessions/sess-y', makeSessionDoc('sess-y'));
    expect((await a.client.del('/api/me', { confirm: 'no' })).status).toBe(400);
    expect((await a.client.del('/api/me', { confirm: 'DELETE' })).status).toBe(200);
    expect((await a.client.get('/api/auth/me')).status).toBe(401);
    expect((await makeClient(env).post('/api/auth/login', { email: a.user.email, password: a.password })).status).toBe(401);
    const rows = await env.DB.prepare('SELECT COUNT(*) AS n FROM workout_sessions WHERE user_id = ?').bind(a.id).first();
    expect(rows.n).toBe(0);
  });

  test('legacy local data import maps old state into the account', async () => {
    const env = makeTestEnv();
    const a = await registerUser(env);
    const started = new Date().toISOString();
    const legacy = {
      state: {
        profile: { name: 'Old User', age: 21, gender: 'male', primaryGoal: 'fat-loss', daysPerWeek: 4 },
        program: { id: 'old-prog', name: 'Old plan', split: 'upper_lower', goal: 'fat-loss', createdAt: started, days: [{ name: 'Upper A', focus: 'Push', exercises: [{ exerciseId: 'db_bench_press', sets: 3, reps: '8-12', restSec: 90 }] }] },
        history: [{ id: 'h1', name: 'Upper A', startedAt: started, finishedAt: started, exercises: [{ exerciseId: 'db_bench_press', sets: [{ weightKg: 20, reps: 10, done: true }] }] }],
        measurements: [{ date: todayKey(), weightKg: 68.5 }],
      },
    };
    const res = await a.client.post('/api/import/legacy', legacy);
    expect(res.status).toBe(200);
    expect(res.data.summary).toEqual({ profile: true, plan: true, sessions: 1, weights: 1 });
    // Importing again does not duplicate sessions or weights.
    const again = await a.client.post('/api/import/legacy', legacy);
    expect(again.data.summary.sessions).toBe(1);
    expect(again.data.summary.weights).toBe(1);
    const boot = await a.client.get('/api/bootstrap');
    expect(boot.data.profile.name).toBe('Old User');
    expect(boot.data.program.name).toBe('Old plan');
    expect(boot.data.sessions.length).toBe(1);
    expect(boot.data.weights.length).toBe(1);
    expect(boot.data.weights[0].weightKg).toBe(68.5);
    expect((await a.client.post('/api/import/legacy', { state: null })).status).toBe(400);
  });
});
