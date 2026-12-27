// STRIVE API worker module. All routes live under /api. Runs on Cloudflare Workers with D1.
// The same handler also runs in the local Bun development server (scripts/dev-api.mjs).
import { ensureSchema } from './schema.mjs';
import { seedClientData } from './clientdata.mjs';

const SESSION_DAYS = 30;
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const fail = (status, error, extra = {}) => json({ error, ...extra }, status);
const nowIso = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const uid = (prefix) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

function toHex(bytes) {
  return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomHex(n = 24) {
  const arr = new Uint8Array(n);
  crypto.getRandomValues(arr);
  return toHex(arr);
}
async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return toHex(digest);
}
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return toHex(bits);
}
const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
function normalizeUsername(v) {
  return String(v ?? '').trim().toLowerCase().replace(/^@/, '');
}
function validDate(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}
function num(v, min = -1e9, max = 1e9) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

// ---------------------------------------------------------------------------
// Session cookie helpers
// ---------------------------------------------------------------------------
function getCookie(request, name) {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return null;
}
async function createSession(env, userId) {
  const token = randomHex(32);
  const hash = await sha256(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').bind(hash, userId, expires, nowIso()).run();
  return { token, expires };
}
function cookieHeader(request, token, maxAgeSec) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `strive_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}
function ownerEmailMatch(env, email) {
  const list = String(env.OWNER_EMAILS ?? env.OWNER_EMAIL ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return !!email && list.includes(String(email).trim().toLowerCase());
}
function isOwnerAccount(env, row) {
  return !!row && (row.role === 'owner' || ownerEmailMatch(env, row.email));
}
async function currentUser(request, env) {
  const token = getCookie(request, 'strive_session');
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare('SELECT u.id, u.email, u.username, u.name, u.is_guest, u.role, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND u.deleted_at IS NULL').bind(hash).first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  return { id: row.id, email: row.email, username: row.username, name: row.name, isGuest: !!row.is_guest, isOwner: isOwnerAccount(env, row) };
}
async function rateLimit(env, key, limit, windowMs) {
  const now = Date.now();
  const row = await env.DB.prepare('SELECT window_start, count FROM rate_limits WHERE key = ?').bind(key).first();
  if (!row || now - Number(row.window_start) > windowMs) {
    await env.DB.prepare('INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1').bind(key, now).run();
    return true;
  }
  if (Number(row.count) >= limit) return false;
  await env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}
function clientIp(request) {
  return request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for') ?? 'local';
}

// ---------------------------------------------------------------------------
// Small DB helpers
// ---------------------------------------------------------------------------
async function getProfile(env, userId) {
  const row = await env.DB.prepare('SELECT data FROM profiles WHERE user_id = ?').bind(userId).first();
  return row ? JSON.parse(row.data) : null;
}
const NOTIFICATION_PREFS = ['buddy', 'challenges', 'billing', 'records', 'reports', 'reminders'];
async function getSettings(env, userId) {
  const row = await env.DB.prepare('SELECT data FROM settings WHERE user_id = ?').bind(userId).first();
  const base = {
    theme: 'dark', privacy: { shareActivity: true, profileVisible: true, shareWeight: false, sharePhotos: false },
    notifications: { buddy: true, challenges: true, billing: true, records: true, reports: true, reminders: true },
  };
  if (!row) return base;
  const saved = JSON.parse(row.data ?? '{}');
  return {
    ...base, ...saved,
    privacy: { ...base.privacy, ...(saved.privacy ?? {}) },
    notifications: { ...base.notifications, ...(saved.notifications ?? {}) },
  };
}
async function getProgram(env, userId) {
  const row = await env.DB.prepare('SELECT data FROM programs WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1').bind(userId).first();
  return row ? JSON.parse(row.data) : null;
}
// ---------------------------------------------------------------------------
// Feature entitlements: Open Access (default), Freemium and Testing modes
// ---------------------------------------------------------------------------
const FEATURE_DEFS = [
  { key: 'muscle_intel', label: 'Advanced muscle intelligence' },
  { key: 'advanced_heatmap', label: 'Advanced 3D heatmap modes' },
  { key: 'adaptive_coach', label: 'Adaptive coach plan changes' },
  { key: 'strength_analytics', label: 'Detailed strength analytics' },
  { key: 'meal_planner', label: 'Budget meal planner' },
  { key: 'recovery_trends', label: 'Detailed recovery trends' },
  { key: 'progress_photos', label: 'Private progress photos' },
  { key: 'advanced_reports', label: 'Weekly and monthly reports' },
  { key: 'custom_challenges', label: 'Custom challenge types' },
];
const CONFIG_KEYS = ['access_mode', 'monetization_enabled', 'ads_enabled', 'trial_days', 'feature_tiers', 'announcement', 'testing_simulation', 'price_monthly_inr', 'price_yearly_inr'];
async function getConfig(env) {
  const rows = await env.DB.prepare(`SELECT key, value FROM app_config WHERE key IN (${CONFIG_KEYS.map(() => '?').join(',')})`).bind(...CONFIG_KEYS).all();
  const map = Object.fromEntries((rows.results ?? []).map((r) => [r.key, r.value]));
  const modeRaw = ['open', 'freemium', 'testing'].includes(map.access_mode) ? map.access_mode : 'open';
  const monetizationEnabled = map.monetization_enabled === '1';
  let tiers = {};
  try { tiers = JSON.parse(map.feature_tiers || '{}'); } catch { tiers = {}; }
  const featureTiers = {};
  for (const f of FEATURE_DEFS) featureTiers[f.key] = tiers[f.key] === 'free' ? 'free' : 'pro';
  let simulation = {};
  try { simulation = JSON.parse(map.testing_simulation || '{}'); } catch { simulation = {}; }
  if (!simulation || typeof simulation !== 'object' || Array.isArray(simulation)) simulation = {};
  return {
    modeRaw,
    // Paid restrictions only apply when the owner has also enabled monetization.
    effectiveMode: modeRaw === 'freemium' && !monetizationEnabled ? 'open' : modeRaw,
    monetizationEnabled,
    adsEnabled: map.ads_enabled === '1',
    trialDays: Math.max(0, Math.min(365, Number(map.trial_days) || 0)),
    featureTiers,
    announcement: String(map.announcement || '').slice(0, 500),
    simulation,
    priceMonthlyInr: map.price_monthly_inr ? Number(map.price_monthly_inr) : null,
    priceYearlyInr: map.price_yearly_inr ? Number(map.price_yearly_inr) : null,
  };
}
function publicAccess(cfg) {
  return {
    mode: cfg.effectiveMode, configuredMode: cfg.modeRaw, monetizationEnabled: cfg.monetizationEnabled,
    adsEnabled: cfg.effectiveMode === 'freemium' && cfg.adsEnabled, trialDays: cfg.trialDays,
    announcement: cfg.announcement, features: FEATURE_DEFS.map((f) => ({ key: f.key, label: f.label, tier: cfg.featureTiers[f.key] })),
  };
}
async function ensureEntitlement(env, userOrId) {
  const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
  let row = await env.DB.prepare('SELECT * FROM entitlements WHERE user_id = ?').bind(userId).first();
  if (!row) {
    await env.DB.prepare("INSERT OR IGNORE INTO entitlements (user_id, plan, status, updated_at) VALUES (?, 'free', 'active', ?)").bind(userId, nowIso()).run();
    row = { user_id: userId, plan: 'free', status: 'active', source: null, current_period_end: null };
  }
  const baseActive = row.status === 'active' && (!row.current_period_end || new Date(row.current_period_end).getTime() > Date.now());
  const basePlan = baseActive ? row.plan : 'free';
  const cfg = await getConfig(env);
  let plan = basePlan;
  let source = baseActive ? row.source : null;
  let simulated = false;
  if (cfg.effectiveMode === 'open') {
    plan = 'pro';
    if (!(baseActive && basePlan === 'pro')) source = 'open_access';
  } else if (cfg.effectiveMode === 'testing') {
    const sim = cfg.simulation[userId];
    if (sim === 'free' || sim === 'pro') { plan = sim; source = 'testing_simulation'; simulated = true; }
    else { plan = 'pro'; source = 'open_access'; }
  }
  const features = {};
  for (const f of FEATURE_DEFS) features[f.key] = plan === 'pro' || cfg.featureTiers[f.key] === 'free';
  return {
    plan, active: true, source, currentPeriodEnd: row.current_period_end ?? null,
    mode: cfg.effectiveMode, simulated, features,
    limits: plan === 'pro' ? { buddies: null, routines: null } : { buddies: 1, routines: 3 },
    adsEnabled: cfg.effectiveMode === 'freemium' && cfg.adsEnabled, trialDays: cfg.trialDays,
  };
}
async function pricing(env) {
  const cfg = await getConfig(env);
  return {
    currency: 'INR',
    monthlyInr: cfg.priceMonthlyInr || Number(env.PRO_MONTHLY_INR) || 149,
    yearlyInr: cfg.priceYearlyInr || Number(env.PRO_YEARLY_INR) || 999,
    trialDays: cfg.trialDays,
    note: cfg.effectiveMode === 'freemium'
      ? 'Prices are configurable and can change. Payment provider is not connected yet.'
      : 'All STRIVE Pro features are free during launch. Shown prices are for future reference only; no payment is collected.',
  };
}
async function logUsage(env, userId, feature, meta = null) {
  await env.DB.prepare('INSERT INTO usage_events (id, user_id, feature, meta, created_at) VALUES (?, ?, ?, ?, ?)').bind(uid('use'), userId ?? null, String(feature).slice(0, 60), meta ? JSON.stringify(meta).slice(0, 500) : null, nowIso()).run();
}
async function notifyAllUsers(env, type, title, body) {
  const users = await env.DB.prepare('SELECT id FROM users WHERE deleted_at IS NULL').all();
  for (const u of users.results ?? []) await notify(env, u.id, type, title, body);
}
function notificationCategory(type) {
  if (String(type).startsWith('friend')) return 'buddy';
  if (type === 'challenge') return 'challenges';
  if (type === 'billing') return 'billing';
  if (type === 'pr') return 'records';
  if (type === 'report') return 'reports';
  return 'reminders';
}
async function notify(env, userId, type, title, body) {
  // Respect the user's per-category notification settings.
  const prefs = (await getSettings(env, userId)).notifications ?? {};
  if (prefs[notificationCategory(type)] === false) return;
  await env.DB.prepare('INSERT INTO notifications (id, user_id, type, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(uid('ntf'), userId, type, title, body, nowIso()).run();
}
async function addActivity(env, userId, type, text, refId = null) {
  const settings = await getSettings(env, userId);
  if (settings.privacy.shareActivity === false) return;
  await env.DB.prepare('INSERT INTO social_activity (id, user_id, type, text, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(uid('act'), userId, type, text, refId, nowIso()).run();
}

// ---------------------------------------------------------------------------
// Session documents, personal records
// ---------------------------------------------------------------------------
async function loadSessions(env, userId) {
  const sessRows = await env.DB.prepare('SELECT * FROM workout_sessions WHERE user_id = ? ORDER BY started_at ASC').bind(userId).all();
  const exRows = await env.DB.prepare('SELECT se.* FROM session_exercises se JOIN workout_sessions ws ON ws.id = se.session_id WHERE ws.user_id = ? ORDER BY se.position ASC').bind(userId).all();
  const setRows = await env.DB.prepare('SELECT * FROM exercise_sets WHERE user_id = ? ORDER BY set_index ASC').bind(userId).all();
  const exBySession = new Map();
  for (const r of exRows.results ?? []) {
    if (!exBySession.has(r.session_id)) exBySession.set(r.session_id, []);
    exBySession.get(r.session_id).push(r);
  }
  const setsByEx = new Map();
  for (const r of setRows.results ?? []) {
    if (!setsByEx.has(r.session_exercise_id)) setsByEx.set(r.session_exercise_id, []);
    setsByEx.get(r.session_exercise_id).push(r);
  }
  return (sessRows.results ?? []).map((s) => ({
    id: s.id,
    programDayId: s.program_day_id ?? undefined,
    name: s.name,
    startedAt: s.started_at,
    finishedAt: s.finished_at ?? undefined,
    durationMin: s.duration_min ?? undefined,
    notes: s.notes ?? undefined,
    sessionRpe: s.session_rpe ?? undefined,
    status: s.status,
    exercises: (exBySession.get(s.id) ?? []).map((e) => ({
      id: e.id,
      exerciseId: e.exercise_id,
      position: e.position,
      status: e.status,
      skipReason: e.skip_reason ?? undefined,
      replacedFrom: e.replaced_from ?? undefined,
      note: e.note ?? undefined,
      sets: (setsByEx.get(e.id) ?? []).map((x) => ({ id: x.id, setIndex: x.set_index, weightKg: x.weight_kg, reps: x.reps, rpe: x.rpe ?? undefined, done: !!x.done })),
    })),
  }));
}

// Epley estimated one-rep max. Deterministic and documented in docs/analytics.md.
function e1rm(weightKg, reps) {
  if (!(weightKg > 0) || !(reps > 0)) return 0;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}
function sessionBests(session) {
  const best = new Map();
  for (const ex of session.exercises ?? []) {
    const sets = (ex.sets ?? []).filter((s) => s.done && s.reps > 0);
    if (sets.length === 0) continue;
    let topWeight = 0, topE1rm = 0, topReps = 0, volume = 0;
    for (const s of sets) {
      topWeight = Math.max(topWeight, s.weightKg || 0);
      topE1rm = Math.max(topE1rm, e1rm(s.weightKg || 0, s.reps || 0));
      topReps = Math.max(topReps, s.reps || 0);
      volume += (s.weightKg || 0) * (s.reps || 0);
    }
    best.set(ex.exerciseId, { weight: topWeight, e1rm: topE1rm, reps: topReps, volume });
  }
  return best;
}
async function recomputePRs(env, userId) {
  const sessions = (await loadSessions(env, userId)).filter((s) => s.status !== 'abandoned' && s.finishedAt);
  const best = new Map();
  for (const s of sessions) {
    const b = sessionBests(s);
    b.forEach((v, exId) => {
      for (const kind of ['weight', 'e1rm', 'reps', 'volume']) {
        const value = v[kind];
        if (!(value > 0)) continue;
        const key = `${exId}|${kind}`;
        const prev = best.get(key);
        if (!prev || value > prev.value) {
          best.set(key, { exerciseId: exId, kind, value, weightKg: kind === 'reps' ? v.weight : v.weight, reps: kind === 'reps' ? v.reps : undefined, sessionId: s.id, achievedAt: s.finishedAt ?? s.startedAt });
        }
      }
    });
  }
  await env.DB.prepare('DELETE FROM personal_records WHERE user_id = ?').bind(userId).run();
  for (const rec of best.values()) {
    await env.DB.prepare('INSERT INTO personal_records (user_id, exercise_id, kind, value, weight_kg, reps, session_id, achieved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(userId, rec.exerciseId, rec.kind, rec.value, rec.weightKg ?? null, rec.reps ?? null, rec.sessionId, rec.achievedAt).run();
  }
  return best;
}
function sanitizeSession(body, userId) {
  if (!body || typeof body !== 'object') return null;
  const id = String(body.id ?? '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null;
  const name = String(body.name ?? 'Workout').slice(0, 120);
  const startedAt = new Date(body.startedAt);
  if (Number.isNaN(startedAt.getTime())) return null;
  const finishedAt = body.finishedAt ? new Date(body.finishedAt) : null;
  const status = ['completed', 'partial', 'abandoned'].includes(body.status) ? body.status : 'completed';
  const exercises = Array.isArray(body.exercises) ? body.exercises.slice(0, 30) : [];
  const cleanExercises = [];
  for (let i = 0; i < exercises.length; i += 1) {
    const ex = exercises[i] ?? {};
    const exId = String(ex.id ?? `${id}-e${i}`).slice(0, 80);
    if (!/^[A-Za-z0-9_:-]{1,80}$/.test(exId)) continue;
    const exStatus = ['completed', 'partial', 'skipped', 'replaced', 'pending'].includes(ex.status) ? ex.status : 'pending';
    const sets = (Array.isArray(ex.sets) ? ex.sets : []).slice(0, 20).map((s, j) => {
      const setId = String(s.id ?? `${exId}-s${j}`).slice(0, 90);
      return {
        id: /^[A-Za-z0-9_:-]{1,90}$/.test(setId) ? setId : `${id}-${i}-${j}-${Math.random().toString(36).slice(2, 6)}`,
        setIndex: j,
        weightKg: Math.max(0, Math.min(1000, Number(s.weightKg) || 0)),
        reps: Math.max(0, Math.min(500, Math.round(Number(s.reps) || 0))),
        rpe: s.rpe === undefined || s.rpe === null ? null : Math.max(1, Math.min(10, Number(s.rpe) || 7)),
        done: !!s.done,
      };
    });
    cleanExercises.push({
      id: exId,
      exerciseId: String(ex.exerciseId ?? '').slice(0, 60),
      status: exStatus,
      skipReason: ex.skipReason ? String(ex.skipReason).slice(0, 80) : null,
      replacedFrom: ex.replacedFrom ? String(ex.replacedFrom).slice(0, 60) : null,
      note: ex.note ? String(ex.note).slice(0, 300) : null,
      sets,
    });
  }
  const startedMs = startedAt.getTime();
  const finishedMs = finishedAt && !Number.isNaN(finishedAt.getTime()) ? finishedAt.getTime() : null;
  const duration = finishedMs ? Math.max(0, Math.round((finishedMs - startedMs) / 60000)) : Math.max(0, Math.round(Number(body.durationMin) || 0));
  return {
    id, userId, name, startedAt: startedAt.toISOString(), finishedAt: finishedMs ? new Date(finishedMs).toISOString() : null,
    durationMin: duration, notes: body.notes ? String(body.notes).slice(0, 1000) : null,
    sessionRpe: body.sessionRpe == null ? null : Math.max(1, Math.min(10, Number(body.sessionRpe) || 7)),
    status, programDayId: body.programDayId ? String(body.programDayId).slice(0, 80) : null, exercises: cleanExercises,
  };
}

// ---------------------------------------------------------------------------
// Challenge scoring (deterministic, based on real records)
// ---------------------------------------------------------------------------
const MAJOR_MUSCLES = ['pectoralis_major', 'latissimus_dorsi', 'rhomboid_major', 'deltoid_lateral', 'biceps_brachii', 'triceps_brachii', 'rectus_abdominis', 'quadriceps', 'hamstrings', 'gluteus_maximus', 'gastrocnemius_medial'];
const ALIAS = { quadriceps: ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'], hamstrings: ['biceps_femoris', 'semitendinosus', 'semimembranosus'] };
function expand(m) { return ALIAS[m] ?? [m]; }

function windowStats(sessions, startDate, endDate, profile) {
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${endDate}T23:59:59Z`).getTime();
  const inWindow = sessions.filter((s) => {
    const t = new Date(s.startedAt).getTime();
    return s.finishedAt && s.status !== 'abandoned' && t >= start && t <= end;
  });
  const days = Math.max(1, Math.round((end - start) / 86400000));
  const perWeek = Math.max(1, Math.min(7, Number(profile?.daysPerWeek) || 3));
  const expected = Math.max(1, Math.round((days / 7) * perWeek));
  const consistencyPct = Math.min(100, Math.round((inWindow.length / expected) * 100));
  // Strength improvement: first vs last e1rm per exercise inside the window (needs 2 sessions).
  const perExercise = new Map();
  for (const s of inWindow) {
    const b = sessionBests(s);
    b.forEach((v, exId) => {
      if (!(v.e1rm > 0)) return;
      if (!perExercise.has(exId)) perExercise.set(exId, []);
      perExercise.get(exId).push(v.e1rm);
    });
  }
  let improvementPct = 0;
  let counted = 0;
  for (const list of perExercise.values()) {
    if (list.length < 2) continue;
    improvementPct += Math.max(0, Math.min(50, ((list[list.length - 1] - list[0]) / list[0]) * 100));
    counted += 1;
  }
  improvementPct = counted ? Math.round((improvementPct / counted) * 10) / 10 : 0;
  // Muscle coverage: distinct muscle groups trained with at least one completed primary set.
  const muscles = new Set();
  for (const s of inWindow) {
    for (const ex of s.exercises ?? []) {
      const doneSets = (ex.sets ?? []).filter((x) => x.done && x.reps > 0).length;
      if (doneSets === 0) continue;
      for (const m of seedClientData.exerciseById[ex.exerciseId]?.primary ?? []) for (const id of expand(m)) muscles.add(id);
    }
  }
  const majorTrained = MAJOR_MUSCLES.filter((m) => muscles.has(m)).length;
  const coveragePct = Math.round((majorTrained / MAJOR_MUSCLES.length) * 100);
  return { sessions: inWindow, workouts: inWindow.length, expected, days, consistencyPct, improvementPct, coveragePct, majorTrained };
}

function challengeScore(type, stats, rules, sessions) {
  if (type === 'consistency') return stats.consistencyPct;
  if (type === 'workouts') return Math.min(100, Math.round((stats.workouts / Math.max(1, Number(rules.targetWorkouts) || stats.expected)) * 100));
  if (type === 'strength_pct') return Math.max(0, Math.min(100, Math.round(50 + stats.improvementPct * 2)));
  if (type === 'muscle_coverage') return stats.coveragePct;
  if (type === 'routine') {
    const routine = Array.isArray(rules.routine) ? rules.routine : [];
    if (routine.length === 0) return 0;
    const done = new Set();
    for (const s of sessions) for (const ex of s.exercises ?? []) if ((ex.sets ?? []).some((x) => x.done && x.reps > 0)) done.add(ex.exerciseId);
    return Math.round((routine.filter((id) => done.has(id)).length / routine.length) * 100);
  }
  return stats.consistencyPct;
}

// ---------------------------------------------------------------------------
// Budget meal planner (Pro)
// ---------------------------------------------------------------------------
function nutritionTargets(profile) {
  const w = Number(profile?.weightKg) || 70;
  const h = Number(profile?.heightCm) || 170;
  const age = Number(profile?.age) || 25;
  const sexConst = profile?.gender === 'female' ? -161 : 5;
  const bmr = 10 * w + 6.25 * h - 5 * age + sexConst;
  const base = w > 0 && profile?.weightKg ? bmr * 1.5 : 2100;
  const goal = profile?.primaryGoal ?? 'muscle-gain';
  let adj = 1.05;
  if (goal === 'fat-loss' || goal === 'weight-loss') adj = 0.82;
  else if (goal === 'muscle-gain' || goal === 'strength') adj = 1.1;
  const calories = Math.round((base * adj) / 10) * 10;
  const proteinG = Math.round(w * (goal === 'fat-loss' || goal === 'weight-loss' ? 1.9 : 1.7));
  const fatG = Math.round(w * 0.8);
  const carbsG = Math.max(80, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
  return { calories, proteinG, carbsG, fatG };
}
async function buildMealPlan(env, profile, input) {
  const foods = (await env.DB.prepare('SELECT * FROM foods').all()).results.map((f) => ({
    id: f.id, name: f.name, category: f.category, unit: f.unit, proteinG: f.protein_g, carbsG: f.carbs_g, fatG: f.fat_g, calories: f.calories, priceInr: f.price_inr, veg: !!f.veg, tags: JSON.parse(f.tags || '[]'),
  }));
  const targets = nutritionTargets(profile);
  const days = Math.max(1, Math.min(31, Math.round(Number(input.days) || 30)));
  const budget = Math.max(100, Math.min(100000, Number(input.budgetInr) || 1500));
  const diet = ['veg', 'nonveg', 'vegan', 'eggetarian'].includes(input.diet) ? input.diet : 'veg';
  const restrictions = new Set(Array.isArray(input.restrictions) ? input.restrictions : []);
  const hostelMeals = !!input.hostelMeals;
  const cooking = ['none', 'basic', 'kitchen'].includes(input.cooking) ? input.cooking : 'basic';
  const tags = new Set(foods.flatMap((f) => f.tags));
  let list = foods.filter((f) => {
    if (f.tags.includes('optional')) return false;
    if (diet === 'veg' && !f.veg) return false;
    if (diet === 'vegan' && (f.category === 'dairy' || !f.veg)) return false;
    if (diet === 'eggetarian' && !f.veg && f.id !== 'egg' && f.id !== 'egg_white') return false;
    if (cooking === 'none' && (f.tags.includes('hostel') === false && ['chicken', 'paneer', 'egg', 'egg_white', 'milk_toned', 'curd', 'banana', 'peanuts', 'bread', 'groundnut_chikki', 'sattu'].includes(f.id) === false)) return false;
    if (restrictions.has('lactose') && (f.category === 'dairy' || f.tags.includes('lactose'))) return false;
    if (restrictions.has('eggs') && (f.id === 'egg' || f.id === 'egg_white')) return false;
    if (restrictions.has('nuts') && (f.id === 'peanuts' || f.id === 'groundnut_chikki')) return false;
    if (restrictions.has('gluten') && ['roti', 'bread', 'oats'].includes(f.id)) return false;
    if (restrictions.has('soy') && f.id === 'soya_chunks') return false;
    return true;
  });
  // Hostel or cafeteria meals cover part of the daily need; the supplementary budget covers the rest.
  const coverFraction = hostelMeals ? 0.5 : 0;
  const needProtein = Math.max(0, Math.round(targets.proteinG * (1 - coverFraction)));
  const needCalories = Math.max(0, Math.round(targets.calories * (1 - coverFraction)));
  const dailyBudget = Math.round((budget / days) * 100) / 100;
  const proteinFoods = list.filter((f) => f.proteinG >= 5 && f.category !== 'fat').sort((a, b) => a.priceInr / a.proteinG - b.priceInr / b.proteinG);
  const carbFoods = list.filter((f) => f.carbsG >= 20).sort((a, b) => a.priceInr / a.carbsG - b.priceInr / b.carbsG);
  const fatFoods = list.filter((f) => (f.category === 'fat' || f.category === 'snack') && !f.tags.includes('optional')).sort((a, b) => a.priceInr - b.priceInr);
  const picked = [];
  let protein = 0, calories = 0, cost = 0;
  const tryAdd = (food, qty) => {
    const addCost = food.priceInr * qty;
    if (cost + addCost > dailyBudget + 0.001) return false;
    picked.push({ food, qty });
    protein += food.proteinG * qty;
    calories += food.calories * qty;
    cost += addCost;
    return true;
  };
  // 1) Cover protein with the cheapest suitable sources.
  for (const f of proteinFoods) {
    if (protein >= needProtein) break;
    const gap = needProtein - protein;
    let qty = Math.ceil(gap / Math.max(1, f.proteinG));
    qty = Math.max(1, Math.min(qty, 6));
    while (qty > 0 && !tryAdd(f, qty)) qty -= 1;
  }
  // 1b) If budget was too small for the protein target, fill remaining budget with the cheapest protein per rupee.
  if (protein < needProtein) {
    for (const f of proteinFoods) {
      while (protein < needProtein && tryAdd(f, 1)) { /* keep adding until budget stops it */ }
      if (protein >= needProtein) break;
    }
  }
  // 2) Fill calories with cheap carbs.
  for (const f of carbFoods) {
    if (calories >= needCalories) break;
    let qty = Math.max(1, Math.min(4, Math.ceil((needCalories - calories) / Math.max(1, f.calories))));
    while (qty > 0 && !tryAdd(f, qty)) qty -= 1;
  }
  // 3) Small amount of fat if budget allows.
  if (fatFoods.length > 0 && calories < needCalories) tryAdd(fatFoods[0], 1);
  const agg = new Map();
  for (const p of picked) {
    const cur = agg.get(p.food.id) ?? { ...p.food, qty: 0 };
    cur.qty += p.qty;
    agg.set(p.food.id, cur);
  }
  const items = [...agg.values()].map((f) => ({ id: f.id, name: f.name, unit: f.unit, qtyPerDay: f.qty, proteinG: Math.round(f.proteinG * f.qty), calories: Math.round(f.calories * f.qty), costPerDay: Math.round(f.priceInr * f.qty * 100) / 100, monthlyCost: Math.round(f.priceInr * f.qty * days * 100) / 100, veg: f.veg }));
  const monthlyCost = Math.round(cost * days * 100) / 100;
  return {
    days, dailyBudgetInr: dailyBudget, monthlyBudgetInr: budget,
    targets, diet, hostelMeals, cooking,
    coverage: { proteinG: Math.round(protein), calories: Math.round(calories) },
    shortfall: protein < needProtein ? { proteinGapG: Math.round(needProtein - protein), note: 'The budget is too small to reach the protein target with the allowed foods. Increase the budget, add eggs/pulses, or discuss cheaper options with a dietitian.' } : null,
    items, monthlyCost, withinBudget: monthlyCost <= budget + 0.01,
    mealIdeas: [
      hostelMeals ? 'Use the hostel breakfast and lunch for the covered half of the day.' : 'Breakfast: oats or poha with milk or curd and fruit.',
      `Lunch/dinner: roti or rice with dal or chana and mixed vegetables.`,
      `Add the listed protein foods across 2-3 meals to reach about ${Math.round(protein)} g protein per day from the plan.`,
    ],
    note: 'All food prices are planning estimates in INR for a typical Indian city and can differ by store and season. Macros are approximate typical values. This plan is general information, not medical or dietetic advice.',
  };
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------
const ctx = { env: null, user: null, request: null, params: {} };

async function register(request, env) {
  const ip = clientIp(request);
  if (!(await rateLimit(env, `register:${ip}`, 20, 10 * 60 * 1000))) return fail(429, 'Too many attempts. Wait a few minutes and try again.');
  const body = await request.json().catch(() => null);
  if (!body) return fail(400, 'Invalid request.');
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const name = String(body.name ?? '').trim().slice(0, 60);
  const username = normalizeUsername(body.username);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'Enter a valid email address.');
  if (password.length < 8) return fail(400, 'Use at least 8 characters for your password.');
  if (!name) return fail(400, 'Enter your name.');
  if (!USERNAME_RE.test(username)) return fail(400, 'Username must be 3-20 characters: lowercase letters, numbers, dot or underscore.');
  const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ? OR username = ?').bind(email, username).first();
  if (exists) return fail(409, 'This email or username is already in use.');
  const id = uid('usr');
  const salt = randomHex(16);
  const passHash = await hashPassword(password, salt);
  const recoveryCode = `${randomHex(3)}-${randomHex(3)}-${randomHex(3)}`.toUpperCase();
  const recoveryHash = await sha256(recoveryCode.toUpperCase());
  const role = ownerEmailMatch(env, email) ? 'owner' : 'user';
  await env.DB.prepare('INSERT INTO users (id, email, username, name, pass_hash, pass_salt, recovery_hash, is_guest, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)').bind(id, email, username, name, passHash, salt, recoveryHash, role, nowIso()).run();
  await env.DB.prepare("INSERT INTO entitlements (user_id, plan, status, updated_at) VALUES (?, 'free', 'active', ?)").bind(id, nowIso()).run();
  const inviteCode = String(body.invite ?? request.headers.get('x-strive-invite') ?? '').trim().toUpperCase();
  if (inviteCode) await acceptInvite(env, inviteCode, id, name);
  const { token } = await createSession(env, id);
  return json({ user: { id, email, username, name, isGuest: false, isOwner: role === 'owner' }, recoveryCode }, 201, { 'set-cookie': cookieHeader(request, token, SESSION_DAYS * 86400) });
}
async function acceptInvite(env, code, newUserId, newName) {
  const inv = await env.DB.prepare('SELECT user_id FROM invite_links WHERE code = ?').bind(code).first();
  if (!inv || inv.user_id === newUserId) return;
  const inviter = await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(inv.user_id).first();
  await env.DB.prepare("INSERT OR IGNORE INTO friendships (user_id, other_id, status, created_at) VALUES (?, ?, 'pending', ?)").bind(inv.user_id, newUserId, nowIso()).run();
  await notify(env, newUserId, 'friend_request', 'Gym Bro invitation', `${inviter?.name ?? 'A STRIVE user'} invited you to connect on STRIVE. Accept the request in Gym Bro.`);
}
async function guest(request, env) {
  const ip = clientIp(request);
  if (!(await rateLimit(env, `guest:${ip}`, 20, 10 * 60 * 1000))) return fail(429, 'Too many attempts. Wait a few minutes and try again.');
  const id = uid('gst');
  const username = `guest_${randomHex(4)}`;
  const name = 'Guest';
  await env.DB.prepare('INSERT INTO users (id, email, username, name, is_guest, created_at) VALUES (?, NULL, ?, ?, 1, ?)').bind(id, username, name, nowIso()).run();
  await env.DB.prepare("INSERT INTO entitlements (user_id, plan, status, updated_at) VALUES (?, 'free', 'active', ?)").bind(id, nowIso()).run();
  const { token } = await createSession(env, id);
  return json({ user: { id, email: null, username, name, isGuest: true } }, 201, { 'set-cookie': cookieHeader(request, token, SESSION_DAYS * 86400) });
}
async function login(request, env) {
  const ip = clientIp(request);
  if (!(await rateLimit(env, `login:${ip}`, 25, 10 * 60 * 1000))) return fail(429, 'Too many attempts. Wait a few minutes and try again.');
  const body = await request.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = String(body?.password ?? '');
  const row = await env.DB.prepare('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL').bind(email).first();
  // Always do a hash to keep timing similar whether the account exists or not.
  const hash = await hashPassword(password, row?.pass_salt ?? 'no-such-salt');
  if (!row || hash !== row.pass_hash) return fail(401, 'Wrong email or password.');
  if (ownerEmailMatch(env, row.email) && row.role !== 'owner') await env.DB.prepare("UPDATE users SET role = 'owner' WHERE id = ?").bind(row.id).run();
  const { token } = await createSession(env, row.id);
  return json({ user: { id: row.id, email: row.email, username: row.username, name: row.name, isGuest: false, isOwner: isOwnerAccount(env, row) } }, 200, { 'set-cookie': cookieHeader(request, token, SESSION_DAYS * 86400) });
}
async function recover(request, env) {
  const ip = clientIp(request);
  if (!(await rateLimit(env, `recover:${ip}`, 10, 10 * 60 * 1000))) return fail(429, 'Too many attempts. Wait a few minutes and try again.');
  const body = await request.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const code = String(body?.recoveryCode ?? '').trim().toUpperCase();
  const newPassword = String(body?.newPassword ?? '');
  if (newPassword.length < 8) return fail(400, 'Use at least 8 characters for the new password.');
  const row = await env.DB.prepare('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL').bind(email).first();
  if (!row || !row.recovery_hash) return fail(401, 'Email or recovery code is not correct.');
  if ((await sha256(code)) !== row.recovery_hash) return fail(401, 'Email or recovery code is not correct.');
  const salt = randomHex(16);
  const passHash = await hashPassword(newPassword, salt);
  const newCode = `${randomHex(3)}-${randomHex(3)}-${randomHex(3)}`.toUpperCase();
  await env.DB.prepare('UPDATE users SET pass_hash = ?, pass_salt = ?, recovery_hash = ? WHERE id = ?').bind(passHash, salt, await sha256(newCode), row.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id).run();
  return json({ ok: true, recoveryCode: newCode });
}
async function logout(request, env) {
  const token = getCookie(request, 'strive_session');
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true }, 200, { 'set-cookie': cookieHeader(request, '', 0) });
}
async function authMe(env, user) {
  const entitlement = await ensureEntitlement(env, user);
  return json({ user, entitlement, pricing: await pricing(env), access: publicAccess(await getConfig(env)) });
}

async function bootstrap(request, env, user) {
  const uid = user.id;
  const [profile, settings, program, allSessions, weights, measurements, photos, nutrition, recovery, friendRows, incoming, outgoing, blocked, activity, challengeRows, participantRows, notifications, entitlement, price, plansRows] = await Promise.all([
    getProfile(env, uid), getSettings(env, uid), getProgram(env, uid), loadSessions(env, uid),
    env.DB.prepare('SELECT id, date, weight_kg, note FROM body_weight_logs WHERE user_id = ? ORDER BY date ASC').bind(uid).all(),
    env.DB.prepare('SELECT id, date, data FROM body_measurements WHERE user_id = ? ORDER BY date ASC').bind(uid).all(),
    env.DB.prepare('SELECT id, date, label, mime FROM progress_photos WHERE user_id = ? ORDER BY date DESC').bind(uid).all(),
    env.DB.prepare('SELECT * FROM nutrition_logs WHERE user_id = ? AND date >= date("now", "-120 day") ORDER BY date DESC, created_at DESC LIMIT 800').bind(uid).all(),
    env.DB.prepare('SELECT * FROM recovery_logs WHERE user_id = ? ORDER BY date DESC LIMIT 180').bind(uid).all(),
    env.DB.prepare("SELECT u.id, u.username, u.name FROM friendships f JOIN users u ON u.id = f.other_id WHERE f.user_id = ? AND f.status = 'accepted'").bind(uid).all(),
    env.DB.prepare("SELECT u.id, u.username, u.name FROM friendships f JOIN users u ON u.id = f.user_id WHERE f.other_id = ? AND f.status = 'pending'").bind(uid).all(),
    env.DB.prepare("SELECT u.id, u.username, u.name FROM friendships f JOIN users u ON u.id = f.other_id WHERE f.user_id = ? AND f.status = 'pending'").bind(uid).all(),
    env.DB.prepare("SELECT u.id, u.username, u.name FROM friendships f JOIN users u ON u.id = f.other_id WHERE f.user_id = ? AND f.status = 'blocked'").bind(uid).all(),
    env.DB.prepare("SELECT a.id, a.user_id, a.type, a.text, a.created_at, u.username, u.name FROM social_activity a JOIN users u ON u.id = a.user_id WHERE a.user_id = ? OR a.user_id IN (SELECT other_id FROM friendships WHERE user_id = ? AND status = 'accepted') ORDER BY a.created_at DESC LIMIT 50").bind(uid, uid).all(),
    env.DB.prepare('SELECT c.* FROM challenges c JOIN challenge_participants p ON p.challenge_id = c.id WHERE p.user_id = ? ORDER BY c.created_at DESC').bind(uid).all(),
    env.DB.prepare('SELECT challenge_id, user_id, joined_at FROM challenge_participants').all(),
    env.DB.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(uid).all(),
    ensureEntitlement(env, uid), pricing(env),
    env.DB.prepare('SELECT id, data FROM programs WHERE user_id = ? ORDER BY updated_at DESC LIMIT 5').bind(uid).all(),
  ]);
  const invite = await ensureInvite(env, uid);
  const cfg = await getConfig(env);
  const friends = friendRows.results ?? [];
  // Only show activity from friends who allow activity sharing.
  const friendIds = new Set(friends.map((f) => f.id));
  const activityRows = (activity.results ?? []).filter((a) => a.user_id === uid || friendIds.has(a.user_id));
  const shareRows = friendIds.size > 0 ? await env.DB.prepare(`SELECT user_id, data FROM settings WHERE user_id IN (${friends.map(() => '?').join(',')})`).bind(...friends.map((f) => f.id)).all() : { results: [] };
  const shareMap = new Map((shareRows.results ?? []).map((r) => [r.user_id, JSON.parse(r.data)?.privacy?.shareActivity !== false]));
  const challengeList = (challengeRows.results ?? []).map((c) => ({
    id: c.id, ownerId: c.owner_id, name: c.name, type: c.type, description: c.description, startDate: c.start_date, endDate: c.end_date,
    rules: JSON.parse(c.rules || '{}'), isPrivate: !!c.is_private, createdAt: c.created_at,
    participants: (participantRows.results ?? []).filter((p) => p.challenge_id === c.id).map((p) => p.user_id),
  }));
  return json({
    user: { ...user, entitlement },
    profile, settings, program, plans: (plansRows.results ?? []).map((r) => ({ id: r.id, ...JSON.parse(r.data) })),
    sessions: allSessions,
    weights: (weights.results ?? []).map((w) => ({ id: w.id, date: w.date, weightKg: w.weight_kg, note: w.note ?? undefined })),
    measurements: (measurements.results ?? []).map((m) => ({ id: m.id, date: m.date, ...JSON.parse(m.data) })),
    photos: (photos.results ?? []).map((p) => ({ id: p.id, date: p.date, label: p.label ?? undefined, mime: p.mime })),
    nutrition: (nutrition.results ?? []).map((n) => ({ id: n.id, date: n.date, meal: n.meal, foodId: n.food_id, name: n.name, qty: n.qty, calories: n.calories, proteinG: n.protein_g, carbsG: n.carbs_g, fatG: n.fat_g, costInr: n.cost_inr ?? undefined })),
    recovery: (recovery.results ?? []).map((r) => ({ id: r.id, date: r.date, sleepHours: r.sleep_hours, sleepQuality: r.sleep_quality, soreness: r.soreness, fatigue: r.fatigue, notes: r.notes ?? undefined })),
    friends, incoming: incoming.results ?? [], outgoing: outgoing.results ?? [], blocked: blocked.results ?? [],
    activity: activityRows.map((a) => ({ id: a.id, userId: a.user_id, username: a.username, name: a.name, type: a.type, text: a.text, createdAt: a.created_at })),
    challenges: challengeList,
    notifications: (notifications.results ?? []).map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, readAt: n.read_at, createdAt: n.created_at })),
    entitlement: { ...entitlement, isOwner: !!user.isOwner }, pricing: price, access: publicAccess(cfg), invite,
    friendSharing: Object.fromEntries([...shareMap.entries()]),
  });
}

async function ensureInvite(env, userId) {
  const row = await env.DB.prepare('SELECT code FROM invite_links WHERE user_id = ?').bind(userId).first();
  if (row) return { code: row.code };
  const code = randomHex(4).toUpperCase();
  await env.DB.prepare('INSERT INTO invite_links (code, user_id, created_at) VALUES (?, ?, ?)').bind(code, userId, nowIso()).run();
  return { code };
}

async function putProfile(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail(400, 'Invalid profile.');
  const existing = (await getProfile(env, user.id)) ?? {};
  const merged = { ...existing, ...body };
  // Whitelist and clamp key fields.
  const clean = {
    name: String(merged.name ?? user.name).slice(0, 60),
    age: num(merged.age, 13, 110),
    gender: ['male', 'female', 'other'].includes(merged.gender) ? merged.gender : null,
    anatomyModel: merged.anatomyModel === 'female' ? 'female' : 'male',
    heightCm: num(merged.heightCm, 100, 250),
    weightKg: num(merged.weightKg, 25, 400),
    targetWeightKg: num(merged.targetWeightKg, 25, 400),
    units: merged.units === 'imperial' ? 'imperial' : 'metric',
    experience: String(merged.experience ?? 'never').slice(0, 20),
    primaryGoal: String(merged.primaryGoal ?? 'muscle-gain').slice(0, 30),
    secondaryGoals: Array.isArray(merged.secondaryGoals) ? merged.secondaryGoals.slice(0, 8).map(String) : [],
    environment: String(merged.environment ?? 'commercial-gym').slice(0, 30),
    equipment: Array.isArray(merged.equipment) ? merged.equipment.slice(0, 20).map(String) : [],
    daysPerWeek: Math.max(1, Math.min(7, Number(merged.daysPerWeek) || 3)),
    sessionMinutes: Math.max(15, Math.min(180, Number(merged.sessionMinutes) || 45)),
    preferredDays: Array.isArray(merged.preferredDays) ? merged.preferredDays.map(Number).filter((d) => d >= 0 && d <= 6) : [],
    preferredTime: String(merged.preferredTime ?? 'evening').slice(0, 20),
    limitations: Array.isArray(merged.limitations) ? merged.limitations.slice(0, 10).map(String) : [],
    dietPreference: String(merged.dietPreference ?? 'veg').slice(0, 20),
    foodRestrictions: Array.isArray(merged.foodRestrictions) ? merged.foodRestrictions.slice(0, 10).map(String) : [],
    nutritionBudgetInr: num(merged.nutritionBudgetInr, 100, 100000),
    cookingEquipment: String(merged.cookingEquipment ?? 'basic').slice(0, 20),
    hostelMeals: !!merged.hostelMeals,
    gymPreference: String(merged.gymPreference ?? 'gym').slice(0, 20),
    onboarded: !!merged.onboarded,
  };
  await env.DB.prepare('INSERT INTO profiles (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').bind(user.id, JSON.stringify(clean), nowIso()).run();
  return json({ profile: clean });
}

async function putPlan(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || !body.id) return fail(400, 'Invalid plan.');
  const plan = {
    id: String(body.id).slice(0, 80), name: String(body.name ?? 'My plan').slice(0, 120), split: String(body.split ?? 'fullbody').slice(0, 30),
    goal: String(body.goal ?? '').slice(0, 30), createdAt: body.createdAt ?? nowIso(),
    schedule: Array.isArray(body.schedule) ? body.schedule.map(Number).filter((d) => d >= 0 && d <= 6) : [],
    days: Array.isArray(body.days) ? body.days.slice(0, 14).map((d) => ({
      id: String(d.id).slice(0, 60), name: String(d.name ?? 'Day').slice(0, 80), focus: String(d.focus ?? '').slice(0, 120),
      exercises: Array.isArray(d.exercises) ? d.exercises.slice(0, 14).map((e) => ({
        exerciseId: String(e.exerciseId).slice(0, 60), sets: Math.max(1, Math.min(10, Number(e.sets) || 3)), reps: String(e.reps ?? '8-12').slice(0, 20),
        restSec: Math.max(15, Math.min(600, Number(e.restSec) || 90)), flagged: !!e.flagged,
      })) : [],
    })) : [],
  };
  // Free plan limit: 3 routines (training days per plan). Pro unlocks up to 7.
  const ent = await ensureEntitlement(env, user);
  if (ent.plan !== 'pro' && plan.days.length > 3) return fail(403, 'STRIVE Free includes up to 3 routines. STRIVE Pro unlocks up to 7.', { code: 'free_limit_routines', limit: 3 });
  await env.DB.prepare('INSERT INTO programs (id, user_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').bind(plan.id, user.id, JSON.stringify(plan), plan.createdAt, nowIso()).run();
  // Keep only the newest plan as the current plan.
  await env.DB.prepare('UPDATE programs SET updated_at = ? WHERE user_id = ? AND id = ?').bind(nowIso(), user.id, plan.id).run();
  return json({ program: plan });
}

async function saveSession(request, env, user, id) {
  let body;
  try { body = await request.json(); } catch { return fail(400, 'Invalid JSON.'); }
  const clean = sanitizeSession({ ...body, id }, user.id);
  if (!clean) return fail(400, 'Invalid session data.');
  // Only store exercises that exist in the catalogue; unknown ids are dropped.
  const knownRows = await env.DB.prepare('SELECT id FROM exercises').all();
  const known = new Set((knownRows.results ?? []).map((r) => r.id));
  clean.exercises = clean.exercises.filter((e) => known.has(e.exerciseId));
  const existing = await env.DB.prepare('SELECT user_id FROM workout_sessions WHERE id = ?').bind(clean.id).first();
  if (existing && existing.user_id !== user.id) return fail(403, 'This workout belongs to another user.');
  const before = await env.DB.prepare('SELECT exercise_id, kind, value FROM personal_records WHERE user_id = ?').bind(user.id).all();
  const beforeMap = new Map((before.results ?? []).map((r) => [`${r.exercise_id}|${r.kind}`, r.value]));
  const createdAt = existing ? (await env.DB.prepare('SELECT created_at FROM workout_sessions WHERE id = ?').bind(clean.id).first()).created_at : nowIso();
  await env.DB.prepare(`INSERT INTO workout_sessions (id, user_id, program_day_id, name, started_at, finished_at, duration_min, notes, session_rpe, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET program_day_id = excluded.program_day_id, name = excluded.name, started_at = excluded.started_at, finished_at = excluded.finished_at, duration_min = excluded.duration_min, notes = excluded.notes, session_rpe = excluded.session_rpe, status = excluded.status, updated_at = excluded.updated_at`)
    .bind(clean.id, user.id, clean.programDayId, clean.name, clean.startedAt, clean.finishedAt, clean.durationMin, clean.notes, clean.sessionRpe, clean.status, createdAt, nowIso()).run();
  await env.DB.prepare('DELETE FROM exercise_sets WHERE session_id = ?').bind(clean.id).run();
  await env.DB.prepare('DELETE FROM session_exercises WHERE session_id = ?').bind(clean.id).run();
  for (let i = 0; i < clean.exercises.length; i += 1) {
    const ex = clean.exercises[i];
    await env.DB.prepare('INSERT INTO session_exercises (id, session_id, exercise_id, position, status, skip_reason, replaced_from, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(ex.id, clean.id, ex.exerciseId, i, ex.status, ex.skipReason, ex.replacedFrom, ex.note).run();
    for (const s of ex.sets) {
      await env.DB.prepare('INSERT INTO exercise_sets (id, session_id, session_exercise_id, user_id, exercise_id, set_index, weight_kg, reps, rpe, done, performed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(s.id, clean.id, ex.id, user.id, ex.exerciseId, s.setIndex, s.weightKg, s.reps, s.rpe, s.done ? 1 : 0, clean.finishedAt ?? clean.startedAt).run();
    }
  }
  const after = await recomputePRs(env, user.id);
  const newPRs = [];
  after.forEach((rec, key) => {
    if (rec.sessionId !== clean.id) return;
    const prev = beforeMap.get(key);
    if (prev !== undefined && prev >= rec.value) return;
    if (rec.kind === 'volume' && prev === undefined) return; // volume baseline is not a headline record
    newPRs.push({ exerciseId: rec.exerciseId, kind: rec.kind, value: rec.value, weightKg: rec.weightKg, reps: rec.reps ?? null });
  });
  if (clean.status !== 'abandoned' && clean.finishedAt) {
    // Activity feed entry (replace the previous one for this session so edits do not duplicate).
    await env.DB.prepare("DELETE FROM social_activity WHERE user_id = ? AND ref_id = ? AND type = 'workout'").bind(user.id, clean.id).run();
    await addActivity(env, user.id, 'workout', `completed ${clean.name}`, clean.id);
    if (newPRs.some((p) => p.kind === 'e1rm' || p.kind === 'weight')) await addActivity(env, user.id, 'pr', `set a new personal record`, clean.id);
    // Notify accepted friends about a new workout (in-app only).
    const friends = await env.DB.prepare("SELECT other_id FROM friendships WHERE user_id = ? AND status = 'accepted'").bind(user.id).all();
    for (const f of friends.results ?? []) {
      const fs = await getSettings(env, f.other_id);
      if (fs.privacy.shareActivity === false) continue;
      await notify(env, f.other_id, 'friend_workout', 'Gym Bro workout', `${user.name} (${user.username}) completed ${clean.name}.`);
    }
  }
  const sessions = await loadSessions(env, user.id);
  const saved = sessions.find((s) => s.id === clean.id);
  return json({ session: saved, newPRs });
}
async function deleteSession(env, user, id) {
  const row = await env.DB.prepare('SELECT user_id FROM workout_sessions WHERE id = ?').bind(id).first();
  if (!row) return json({ ok: true });
  if (row.user_id !== user.id) return fail(403, 'This workout belongs to another user.');
  await env.DB.prepare('DELETE FROM exercise_sets WHERE session_id = ?').bind(id).run();
  await env.DB.prepare('DELETE FROM session_exercises WHERE session_id = ?').bind(id).run();
  await env.DB.prepare('DELETE FROM workout_sessions WHERE id = ?').bind(id).run();
  await env.DB.prepare("DELETE FROM social_activity WHERE user_id = ? AND ref_id = ?").bind(user.id, id).run();
  await recomputePRs(env, user.id);
  return json({ ok: true });
}

async function putWeight(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || !validDate(body.date)) return fail(400, 'A date (YYYY-MM-DD) is required.');
  const weight = num(body.weightKg, 25, 400);
  if (weight === null) return fail(400, 'Enter a weight between 25 and 400 kg.');
  const id = uid('bw');
  await env.DB.prepare('INSERT INTO body_weight_logs (id, user_id, date, weight_kg, note, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, date) DO UPDATE SET weight_kg = excluded.weight_kg, note = excluded.note').bind(id, user.id, body.date, weight, body.note ? String(body.note).slice(0, 200) : null, nowIso()).run();
  const rows = await env.DB.prepare('SELECT id, date, weight_kg, note FROM body_weight_logs WHERE user_id = ? ORDER BY date ASC').bind(user.id).all();
  return json({ weights: (rows.results ?? []).map((w) => ({ id: w.id, date: w.date, weightKg: w.weight_kg, note: w.note ?? undefined })) });
}
async function putMeasurement(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || !validDate(body.date)) return fail(400, 'A date is required.');
  const fields = ['chest', 'waist', 'hips', 'arm', 'thigh', 'calf', 'shoulders'];
  const data = {};
  for (const f of fields) { const n = num(body[f], 5, 300); if (n !== null) data[f] = n; }
  if (Object.keys(data).length === 0) return fail(400, 'Enter at least one measurement in cm.');
  if (body.notes) data.notes = String(body.notes).slice(0, 300);
  await env.DB.prepare('INSERT INTO body_measurements (id, user_id, date, data, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, date) DO UPDATE SET data = excluded.data').bind(uid('ms'), user.id, body.date, JSON.stringify(data), nowIso()).run();
  const rows = await env.DB.prepare('SELECT id, date, data FROM body_measurements WHERE user_id = ? ORDER BY date ASC').bind(user.id).all();
  return json({ measurements: (rows.results ?? []).map((m) => ({ id: m.id, date: m.date, ...JSON.parse(m.data) })) });
}
async function putPhoto(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || !validDate(body.date)) return fail(400, 'A date is required.');
  const dataUrl = String(body.dataUrl ?? '');
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return fail(400, 'Only JPEG, PNG or WebP images are allowed.');
  if (m[2].length > 600000) return fail(413, 'Photo is too large. Use a smaller image (under about 400 KB).');
  const id = uid('ph');
  await env.DB.prepare('INSERT INTO progress_photos (id, user_id, date, label, mime, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, user.id, body.date, body.label ? String(body.label).slice(0, 80) : null, m[1], m[2], nowIso()).run();
  return json({ photo: { id, date: body.date, label: body.label ?? undefined, mime: m[1] } }, 201);
}
async function getPhotoData(env, user, id) {
  const row = await env.DB.prepare('SELECT user_id, mime, data FROM progress_photos WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'Photo not found.');
  if (row.user_id !== user.id) return fail(403, 'Progress photos are private.');
  return json({ id, mime: row.mime, dataUrl: `data:${row.mime};base64,${row.data}` });
}
async function deletePhoto(env, user, id) {
  const row = await env.DB.prepare('SELECT user_id FROM progress_photos WHERE id = ?').bind(id).first();
  if (!row) return json({ ok: true });
  if (row.user_id !== user.id) return fail(403, 'Progress photos are private.');
  await env.DB.prepare('DELETE FROM progress_photos WHERE id = ?').bind(id).run();
  return json({ ok: true });
}
async function addNutrition(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || !validDate(body.date) || !Array.isArray(body.items)) return fail(400, 'Invalid food log.');
  const meal = ['breakfast', 'lunch', 'dinner', 'snack'].includes(body.meal) ? body.meal : 'snack';
  for (const item of body.items.slice(0, 30)) {
    const qty = Math.max(0.1, Math.min(50, Number(item.qty) || 1));
    const name = String(item.name ?? 'Food').slice(0, 80);
    await env.DB.prepare('INSERT INTO nutrition_logs (id, user_id, date, meal, food_id, name, qty, calories, protein_g, carbs_g, fat_g, cost_inr, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(uid('nl'), user.id, body.date, meal, item.foodId ? String(item.foodId).slice(0, 40) : null, name, qty, Math.max(0, Number(item.calories) || 0), Math.max(0, Number(item.proteinG) || 0), Math.max(0, Number(item.carbsG) || 0), Math.max(0, Number(item.fatG) || 0), item.costInr == null ? null : Math.max(0, Number(item.costInr) || 0), nowIso()).run();
  }
  const rows = await env.DB.prepare('SELECT * FROM nutrition_logs WHERE user_id = ? AND date >= date("now", "-120 day") ORDER BY date DESC, created_at DESC LIMIT 800').bind(user.id).all();
  return json({ nutrition: (rows.results ?? []).map((n) => ({ id: n.id, date: n.date, meal: n.meal, foodId: n.food_id, name: n.name, qty: n.qty, calories: n.calories, proteinG: n.protein_g, carbsG: n.carbs_g, fatG: n.fat_g, costInr: n.cost_inr ?? undefined })) }, 201);
}
async function deleteNutrition(env, user, id) {
  const row = await env.DB.prepare('SELECT user_id FROM nutrition_logs WHERE id = ?').bind(id).first();
  if (!row) return json({ ok: true });
  if (row.user_id !== user.id) return fail(403, 'Not allowed.');
  await env.DB.prepare('DELETE FROM nutrition_logs WHERE id = ?').bind(id).run();
  return json({ ok: true });
}
async function putRecovery(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || !validDate(body.date)) return fail(400, 'A date is required.');
  const clamp = (v, min, max, def) => { const n = num(v, min, max); return n === null ? def : n; };
  await env.DB.prepare(`INSERT INTO recovery_logs (id, user_id, date, sleep_hours, sleep_quality, soreness, fatigue, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, date) DO UPDATE SET sleep_hours = excluded.sleep_hours, sleep_quality = excluded.sleep_quality, soreness = excluded.soreness, fatigue = excluded.fatigue, notes = excluded.notes`)
    .bind(uid('rc'), user.id, body.date, clamp(body.sleepHours, 0, 16, 7), Math.round(clamp(body.sleepQuality, 1, 5, 3)), Math.round(clamp(body.soreness, 0, 10, 3)), Math.round(clamp(body.fatigue, 0, 10, 3)), body.notes ? String(body.notes).slice(0, 300) : null, nowIso()).run();
  const rows = await env.DB.prepare('SELECT * FROM recovery_logs WHERE user_id = ? ORDER BY date DESC LIMIT 180').bind(user.id).all();
  return json({ recovery: (rows.results ?? []).map((r) => ({ id: r.id, date: r.date, sleepHours: r.sleep_hours, sleepQuality: r.sleep_quality, soreness: r.soreness, fatigue: r.fatigue, notes: r.notes ?? undefined })) });
}

// ---------------------------------------------------------------------------
// Gym Bro social
// ---------------------------------------------------------------------------
async function searchUsers(request, env, user, url) {
  const q = normalizeUsername(url.searchParams.get('q') ?? '');
  if (q.length < 2) return json({ users: [] });
  const rows = await env.DB.prepare("SELECT u.id, u.username, u.name FROM users u WHERE u.deleted_at IS NULL AND u.id != ? AND (u.username LIKE ? OR lower(u.name) LIKE ?) LIMIT 12").bind(user.id, `%${q}%`, `%${q}%`).all();
  const list = [];
  for (const r of rows.results ?? []) {
    const st = await env.DB.prepare("SELECT data FROM settings WHERE user_id = ?").bind(r.id).first();
    const visible = !st || JSON.parse(st.data)?.privacy?.profileVisible !== false;
    if (visible) list.push({ id: r.id, username: r.username, name: r.name });
  }
  return json({ users: list });
}
async function freeBuddyLimitError(env, userIds) {
  for (const id of new Set(userIds)) {
    const ent = await ensureEntitlement(env, id);
    if (ent.plan === 'pro') continue;
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM friendships WHERE user_id = ? AND status = 'accepted'").bind(id).first();
    if (Number(row?.n ?? 0) >= 1) {
      return fail(403, 'STRIVE Free includes 1 Gym Bro. STRIVE Pro unlocks unlimited Gym Bros.', { code: 'free_limit_buddies', limit: 1 });
    }
  }
  return null;
}
async function friendAction(request, env, user, action) {
  const body = await request.json().catch(() => null);
  const targetId = String(body?.userId ?? '');
  let target = await env.DB.prepare('SELECT id, username, name FROM users WHERE id = ? AND deleted_at IS NULL').bind(targetId).first();
  if (!target && body?.username) target = await env.DB.prepare('SELECT id, username, name FROM users WHERE username = ? AND deleted_at IS NULL').bind(normalizeUsername(body.username)).first();
  if (!target || target.id === user.id) return fail(404, 'User not found.');
  const reverse = await env.DB.prepare('SELECT status FROM friendships WHERE user_id = ? AND other_id = ?').bind(target.id, user.id).first();
  if (action === 'request') {
    if (reverse?.status === 'blocked') return fail(403, 'You cannot send a request to this user.');
    const ownRow = await env.DB.prepare('SELECT status FROM friendships WHERE user_id = ? AND other_id = ?').bind(user.id, target.id).first();
    if (ownRow?.status === 'blocked') return fail(403, 'Unblock this user before you send a request.');
    if (reverse?.status === 'accepted') return fail(409, 'You are already Gym Bros.');
    if (reverse?.status === 'pending') {
      // They already asked you: accept instead.
      const limited = await freeBuddyLimitError(env, [user.id, target.id]);
      if (limited) return limited;
      await env.DB.prepare("UPDATE friendships SET status = 'accepted' WHERE user_id = ? AND other_id = ?").bind(target.id, user.id).run();
      await env.DB.prepare("INSERT OR REPLACE INTO friendships (user_id, other_id, status, created_at) VALUES (?, ?, 'accepted', ?)").bind(user.id, target.id, nowIso()).run();
      await notify(env, target.id, 'friend_accept', 'Gym Bro request accepted', `${user.name} accepted your Gym Bro request.`);
      return json({ ok: true, status: 'accepted' });
    }
    await env.DB.prepare("INSERT OR IGNORE INTO friendships (user_id, other_id, status, created_at) VALUES (?, ?, 'pending', ?)").bind(user.id, target.id, nowIso()).run();
    await notify(env, target.id, 'friend_request', 'New Gym Bro request', `${user.name} (${user.username}) sent you a Gym Bro request.`);
    return json({ ok: true, status: 'pending' });
  }
  if (action === 'accept') {
    const req = await env.DB.prepare("SELECT status FROM friendships WHERE user_id = ? AND other_id = ?").bind(target.id, user.id).first();
    if (!req || req.status !== 'pending') return fail(404, 'No pending request from this user.');
    const limited = await freeBuddyLimitError(env, [user.id, target.id]);
    if (limited) return limited;
    await env.DB.prepare("UPDATE friendships SET status = 'accepted' WHERE user_id = ? AND other_id = ?").bind(target.id, user.id).run();
    await env.DB.prepare("INSERT OR REPLACE INTO friendships (user_id, other_id, status, created_at) VALUES (?, ?, 'accepted', ?)").bind(user.id, target.id, nowIso()).run();
    await notify(env, target.id, 'friend_accept', 'Gym Bro request accepted', `${user.name} accepted your Gym Bro request.`);
    return json({ ok: true, status: 'accepted' });
  }
  if (action === 'decline') {
    await env.DB.prepare("DELETE FROM friendships WHERE user_id = ? AND other_id = ? AND status = 'pending'").bind(target.id, user.id).run();
    return json({ ok: true });
  }
  if (action === 'remove') {
    await env.DB.prepare("DELETE FROM friendships WHERE (user_id = ? AND other_id = ?) OR (user_id = ? AND other_id = ?)").bind(user.id, target.id, target.id, user.id).run();
    return json({ ok: true });
  }
  if (action === 'block') {
    await env.DB.prepare("DELETE FROM friendships WHERE (user_id = ? AND other_id = ?) OR (user_id = ? AND other_id = ?)").bind(user.id, target.id, target.id, user.id).run();
    await env.DB.prepare("INSERT OR REPLACE INTO friendships (user_id, other_id, status, created_at) VALUES (?, ?, 'blocked', ?)").bind(user.id, target.id, nowIso()).run();
    return json({ ok: true });
  }
  if (action === 'unblock') {
    await env.DB.prepare("DELETE FROM friendships WHERE user_id = ? AND other_id = ? AND status = 'blocked'").bind(user.id, target.id).run();
    return json({ ok: true });
  }
  if (action === 'report') {
    const reason = String(body?.reason ?? 'Other').slice(0, 200);
    await env.DB.prepare('INSERT INTO user_reports (id, reporter_id, reported_id, reason, created_at) VALUES (?, ?, ?, ?, ?)').bind(uid('rep'), user.id, target.id, reason, nowIso()).run();
    await env.DB.prepare("DELETE FROM friendships WHERE (user_id = ? AND other_id = ?) OR (user_id = ? AND other_id = ?)").bind(user.id, target.id, target.id, user.id).run();
    await env.DB.prepare("INSERT OR REPLACE INTO friendships (user_id, other_id, status, created_at) VALUES (?, ?, 'blocked', ?)").bind(user.id, target.id, nowIso()).run();
    return json({ ok: true });
  }
  return fail(400, 'Unknown action.');
}
async function friendSummary(env, user, targetId) {
  if (targetId !== user.id) {
    const rel = await env.DB.prepare("SELECT status FROM friendships WHERE user_id = ? AND other_id = ? AND status = 'accepted'").bind(user.id, targetId).first();
    if (!rel) return fail(403, 'Only accepted Gym Bros can view this summary.');
  }
  const settings = await getSettings(env, targetId);
  if (targetId !== user.id && settings.privacy.shareActivity === false) {
    return json({ id: targetId, shareActivity: false, stats: null });
  }
  const profile = await getProfile(env, targetId);
  const sessions = await loadSessions(env, targetId);
  const d = new Date();
  const end = d.toISOString().slice(0, 10);
  const start = new Date(d.getTime() - 27 * 86400000).toISOString().slice(0, 10);
  const stats = windowStats(sessions, start, end, profile);
  const prs = await env.DB.prepare('SELECT COUNT(*) AS n FROM personal_records WHERE user_id = ? AND kind = ?').bind(targetId, 'e1rm').first();
  return json({
    id: targetId, shareActivity: true,
    stats: { workouts28d: stats.workouts, consistencyPct: stats.consistencyPct, improvementPct: stats.improvementPct, coveragePct: stats.coveragePct, prsCount: Number(prs?.n ?? 0) },
  });
}
async function leaderboard(env, user, url) {
  const period = url.searchParams.get('period') === 'month' ? 'month' : 'week';
  const d = new Date();
  const end = d.toISOString().slice(0, 10);
  const start = new Date(d.getTime() - (period === 'month' ? 29 : 6) * 86400000).toISOString().slice(0, 10);
  const friends = await env.DB.prepare("SELECT other_id AS id FROM friendships WHERE user_id = ? AND status = 'accepted'").bind(user.id).all();
  const ids = [user.id, ...(friends.results ?? []).map((f) => f.id)];
  const rows = [];
  for (const id of ids) {
    const u = await env.DB.prepare('SELECT id, username, name FROM users WHERE id = ?').bind(id).first();
    if (!u) continue;
    if (id !== user.id) {
      const st = await getSettings(env, id);
      if (st.privacy.shareActivity === false) continue;
    }
    const profile = await getProfile(env, id);
    const sessions = await loadSessions(env, id);
    const stats = windowStats(sessions, start, end, profile);
    // Score rewards individual improvement and consistency, never absolute weight lifted.
    const score = Math.round(stats.consistencyPct * 0.6 + Math.min(100, stats.improvementPct * 2) * 0.4);
    rows.push({ id: u.id, username: u.username, name: u.name, isMe: id === user.id, score, workouts: stats.workouts, expected: stats.expected, consistencyPct: stats.consistencyPct, improvementPct: stats.improvementPct, coveragePct: stats.coveragePct });
  }
  rows.sort((a, b) => b.score - a.score || b.workouts - a.workouts || a.username.localeCompare(b.username));
  return json({ period, start, end, rows, scoring: 'Score = 60% consistency (completed vs planned sessions) + 40% average estimated strength improvement, capped at 100. Absolute weights are never compared.' });
}

// ---------------------------------------------------------------------------
// Challenges
// ---------------------------------------------------------------------------
const CHALLENGE_TYPES = ['consistency', 'workouts', 'strength_pct', 'muscle_coverage', 'routine'];
async function createChallenge(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body) return fail(400, 'Invalid challenge.');
  const name = String(body.name ?? '').trim().slice(0, 80);
  if (!name) return fail(400, 'Enter a challenge name.');
  const type = CHALLENGE_TYPES.includes(body.type) ? body.type : 'consistency';
  if (!validDate(body.startDate) || !validDate(body.endDate) || body.endDate < body.startDate) return fail(400, 'Choose a valid start and end date.');
  const rules = {
    targetWorkouts: Number(body.targetWorkouts) || undefined,
    routine: Array.isArray(body.routine) ? body.routine.slice(0, 20).map(String) : undefined,
    description: body.description ? String(body.description).slice(0, 300) : undefined,
  };
  const id = uid('chl');
  await env.DB.prepare('INSERT INTO challenges (id, owner_id, name, type, description, start_date, end_date, rules, is_private, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)').bind(id, user.id, name, type, String(body.description ?? '').slice(0, 300), body.startDate, body.endDate, JSON.stringify(rules), nowIso()).run();
  const ids = [user.id, ...(Array.isArray(body.participantIds) ? body.participantIds.map(String) : [])];
  for (const pid of [...new Set(ids)]) {
    if (pid !== user.id) {
      const rel = await env.DB.prepare("SELECT status FROM friendships WHERE user_id = ? AND other_id = ? AND status = 'accepted'").bind(user.id, pid).first();
      if (!rel) continue;
    }
    await env.DB.prepare('INSERT OR IGNORE INTO challenge_participants (challenge_id, user_id, joined_at) VALUES (?, ?, ?)').bind(id, pid, nowIso()).run();
    if (pid !== user.id) await notify(env, pid, 'challenge', 'New challenge', `${user.name} added you to the challenge "${name}".`);
  }
  return json({ id }, 201);
}
async function challengeDetail(env, user, id, url) {
  const c = await env.DB.prepare('SELECT * FROM challenges WHERE id = ?').bind(id).first();
  if (!c) return fail(404, 'Challenge not found.');
  const parts = await env.DB.prepare('SELECT p.user_id, p.joined_at, u.username, u.name FROM challenge_participants p JOIN users u ON u.id = p.user_id WHERE p.challenge_id = ?').bind(id).all();
  const isParticipant = (parts.results ?? []).some((p) => p.user_id === user.id);
  if (c.is_private && !isParticipant) return fail(403, 'This is a private challenge.');
  const rules = JSON.parse(c.rules || '{}');
  const end = url?.searchParams?.get('asof');
  const todayStr = validDate(end) ? end : today();
  const rankings = [];
  for (const p of parts.results ?? []) {
    const profile = await getProfile(env, p.user_id);
    const sessions = await loadSessions(env, p.user_id);
    const stats = windowStats(sessions, c.start_date, c.end_date, profile);
    const score = challengeScore(c.type, stats, rules, stats.sessions);
    rankings.push({ userId: p.user_id, username: p.username, name: p.name, isMe: p.user_id === user.id, score, workouts: stats.workouts, consistencyPct: stats.consistencyPct, improvementPct: stats.improvementPct, coveragePct: stats.coveragePct });
  }
  rankings.sort((a, b) => b.score - a.score || b.workouts - a.workouts || a.username.localeCompare(b.username));
  return json({
    challenge: { id: c.id, ownerId: c.owner_id, name: c.name, type: c.type, description: c.description, startDate: c.start_date, endDate: c.end_date, rules, isPrivate: !!c.is_private },
    rankings, asOf: todayStr,
    scoring: CHALLENGE_TYPE_NOTE[c.type] ?? '',
  });
}
const CHALLENGE_TYPE_NOTE = {
  consistency: 'Score = completed sessions divided by planned sessions (from your profile training days), capped at 100.',
  workouts: 'Score = completed sessions divided by the challenge target (or planned sessions), capped at 100.',
  strength_pct: 'Score = 50 + 2 × average estimated 1RM improvement % in the window (capped at 100). Only individual progress counts, never absolute weight.',
  muscle_coverage: 'Score = percentage of 11 major muscle groups trained with at least one completed set in the window.',
  routine: 'Score = percentage of the shared routine exercises completed at least once in the window.',
};
async function joinChallenge(env, user, id) {
  const c = await env.DB.prepare('SELECT id, owner_id, name, is_private FROM challenges WHERE id = ?').bind(id).first();
  if (!c) return fail(404, 'Challenge not found.');
  if (c.is_private && c.owner_id !== user.id) {
    const inv = await env.DB.prepare('SELECT 1 AS x FROM challenges c2 WHERE c2.id = ? AND (c2.owner_id = ? OR EXISTS (SELECT 1 FROM challenge_participants cp JOIN friendships f ON f.other_id = cp.user_id AND f.user_id = ? AND f.status = ? WHERE cp.challenge_id = c2.id))').bind(id, user.id, user.id, 'accepted').first();
    if (!inv) return fail(403, 'This private challenge is invite-only.');
  }
  await env.DB.prepare('INSERT OR IGNORE INTO challenge_participants (challenge_id, user_id, joined_at) VALUES (?, ?, ?)').bind(id, user.id, nowIso()).run();
  if (c.owner_id !== user.id) await notify(env, c.owner_id, 'challenge', 'Challenge joined', `${user.name} joined "${c.name}".`);
  return json({ ok: true });
}

// ---------------------------------------------------------------------------
// Export / delete
// ---------------------------------------------------------------------------
async function exportData(env, user) {
  const [profile, settings, program, sessions, weights, measurements, photos, nutrition, recovery, prs, challenges] = await Promise.all([
    getProfile(env, user.id), getSettings(env, user.id), getProgram(env, user.id), loadSessions(env, user.id),
    env.DB.prepare('SELECT id, date, weight_kg, note FROM body_weight_logs WHERE user_id = ? ORDER BY date').bind(user.id).all(),
    env.DB.prepare('SELECT id, date, data FROM body_measurements WHERE user_id = ? ORDER BY date').bind(user.id).all(),
    env.DB.prepare('SELECT id, date, label, mime FROM progress_photos WHERE user_id = ? ORDER BY date').bind(user.id).all(),
    env.DB.prepare('SELECT * FROM nutrition_logs WHERE user_id = ? ORDER BY date').bind(user.id).all(),
    env.DB.prepare('SELECT * FROM recovery_logs WHERE user_id = ? ORDER BY date').bind(user.id).all(),
    env.DB.prepare('SELECT * FROM personal_records WHERE user_id = ?').bind(user.id).all(),
    env.DB.prepare('SELECT c.* FROM challenges c JOIN challenge_participants p ON p.challenge_id = c.id WHERE p.user_id = ?').bind(user.id).all(),
  ]);
  return json({
    exportedAt: nowIso(), format: 'strive-export-v2', user, profile, settings, program, sessions,
    weights: weights.results ?? [], measurements: measurements.results ?? [], photos: photos.results ?? [],
    nutrition: nutrition.results ?? [], recovery: recovery.results ?? [], personalRecords: prs.results ?? [], challenges: challenges.results ?? [],
    note: 'Progress photo image data is not included in this export; download photos individually from Physique.',
  });
}
async function deleteAccount(request, env, user) {
  const body = await request.json().catch(() => null);
  if (body?.confirm !== 'DELETE') return fail(400, 'Send confirm: "DELETE" to delete your account.');
  await env.DB.prepare('DELETE FROM exercise_sets WHERE user_id = ?').bind(user.id).run();
  await env.DB.prepare('DELETE FROM session_exercises WHERE session_id IN (SELECT id FROM workout_sessions WHERE user_id = ?)').bind(user.id).run();
  const tables = ['workout_sessions', 'programs', 'profiles', 'settings', 'body_weight_logs', 'body_measurements', 'progress_photos', 'nutrition_logs', 'recovery_logs', 'personal_records', 'social_activity', 'challenge_participants', 'notifications', 'entitlements', 'sessions', 'invite_links', 'usage_events', 'ai_usage', 'feedback'];
  for (const t of tables) {
    await env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(user.id).run();
  }
  await env.DB.prepare('DELETE FROM friendships WHERE user_id = ? OR other_id = ?').bind(user.id, user.id).run();
  await env.DB.prepare('DELETE FROM challenges WHERE owner_id = ?').bind(user.id).run();
  await env.DB.prepare('DELETE FROM user_reports WHERE reporter_id = ? OR reported_id = ?').bind(user.id, user.id).run();
  await env.DB.prepare('UPDATE rate_limits SET count = 0 WHERE key LIKE ?').bind(`%-${user.id}`).run();
  await env.DB.prepare('DELETE FROM subscription_events WHERE user_id = ?').bind(user.id).run();
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
  return json({ ok: true }, 200, { 'set-cookie': cookieHeader(request, '', 0) });
}
async function importLegacy(request, env, user) {
  const body = await request.json().catch(() => null);
  const state = body?.state;
  if (!state || typeof state !== 'object') return fail(400, 'Invalid legacy data.');
  const summary = { profile: false, plan: false, sessions: 0, weights: 0 };
  if (state.profile && typeof state.profile === 'object') {
    await putProfile(new Request('http://internal/api/profile', { method: 'PUT', body: JSON.stringify({ ...state.profile, onboarded: true }) }), env, user);
    summary.profile = true;
  }
  if (state.program && state.program.id) {
    const days = (state.program.days ?? []).map((d, i) => ({ id: `legacy-${i}`, name: d.name ?? 'Day', focus: d.focus ?? '', exercises: (d.exercises ?? []).filter((e) => e.exerciseId).map((e) => ({ exerciseId: e.exerciseId, sets: e.sets ?? 3, reps: e.reps ?? '8-12', restSec: e.restSec ?? 90 })) }));
    const plan = { id: 'legacy-plan', name: state.program.name ?? 'Imported plan', split: state.program.split ?? 'fullbody', goal: state.program.goal ?? '', days, schedule: [], createdAt: state.program.createdAt ?? nowIso() };
    await putPlan(new Request('http://internal/api/plan', { method: 'PUT', body: JSON.stringify(plan) }), env, user);
    summary.plan = true;
  }
  for (const h of Array.isArray(state.history) ? state.history.slice(0, 500) : []) {
    if (!h?.startedAt) continue;
    const doc = {
      id: `legacy-${String(h.id ?? h.startedAt).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 50)}`,
      name: h.name ?? 'Workout', startedAt: h.startedAt, finishedAt: h.finishedAt ?? new Date(new Date(h.startedAt).getTime() + 45 * 60000).toISOString(), notes: h.notes, sessionRpe: h.rpe, status: 'completed',
      exercises: (h.exercises ?? []).map((ex, i) => ({
        id: `legacy-${i}-${String(h.id ?? 's').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30)}-${i}`.slice(0, 80),
        exerciseId: ex.exerciseId, status: ex.skipped ? 'skipped' : (ex.sets ?? []).some((s) => s.done) ? 'completed' : 'pending',
        sets: (ex.sets ?? []).map((s) => ({ weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, done: !!s.done })),
      })),
    };
    await saveSession(new Request('http://internal/api/sessions/x', { method: 'PUT', body: JSON.stringify(doc) }), env, user, doc.id);
    summary.sessions += 1;
  }
  for (const m of Array.isArray(state.measurements) ? state.measurements : []) {
    if (!m?.date || !(m.weightKg > 0)) continue;
    const date = String(m.date).slice(0, 10);
    if (!validDate(date)) continue;
    await env.DB.prepare('INSERT INTO body_weight_logs (id, user_id, date, weight_kg, note, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, date) DO UPDATE SET weight_kg = excluded.weight_kg').bind(uid('bw'), user.id, date, m.weightKg, null, nowIso()).run();
    summary.weights += 1;
  }
  return json({ ok: true, summary });
}

// ---------------------------------------------------------------------------
// Owner dashboard, feedback, promotional access and usage logging
// ---------------------------------------------------------------------------
function isUniqueErr(err) { return /UNIQUE constraint/i.test(err instanceof Error ? err.message : String(err)); }
async function adminConfig(env, cfg) {
  const price = await pricing(env);
  return {
    accessMode: cfg.modeRaw, effectiveMode: cfg.effectiveMode, monetizationEnabled: cfg.monetizationEnabled,
    adsEnabled: cfg.adsEnabled, trialDays: cfg.trialDays, featureTiers: cfg.featureTiers, announcement: cfg.announcement,
    simulation: cfg.simulation, pricing: { monthlyInr: price.monthlyInr, yearlyInr: price.yearlyInr, trialDays: cfg.trialDays, currency: price.currency },
    features: FEATURE_DEFS,
  };
}
async function adminOverview(request, env, user) {
  const cfg = await getConfig(env);
  const since7 = new Date(Date.now() - 7 * 86400000).toISOString();
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const q = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results ?? [];
  const one = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).first()) ?? {};
  const [users, totals, workoutTotals, active, returning, proRows, usage, ai, feedbackTotals, feedbackRows, promos] = await Promise.all([
    q("SELECT id, username, name, email, role, is_guest, created_at FROM users WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 100"),
    one("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN is_guest = 1 THEN 1 ELSE 0 END), 0) AS guests, COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS new30 FROM users WHERE deleted_at IS NULL", since30),
    one("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN started_at >= ? THEN 1 ELSE 0 END), 0) AS last7 FROM workout_sessions WHERE status != 'abandoned' AND finished_at IS NOT NULL", since7),
    one("SELECT COUNT(DISTINCT CASE WHEN started_at >= ? THEN user_id END) AS active7, COUNT(DISTINCT CASE WHEN started_at >= ? THEN user_id END) AS active30 FROM workout_sessions", since7, since30),
    one("SELECT COUNT(*) AS cohort, COALESCE(SUM(CASE WHEN EXISTS (SELECT 1 FROM workout_sessions ws WHERE ws.user_id = users.id AND ws.started_at >= ?) THEN 1 ELSE 0 END), 0) AS returned FROM users WHERE deleted_at IS NULL AND created_at < ?", since30, since30),
    one("SELECT COALESCE(SUM(CASE WHEN plan = 'pro' AND status = 'active' AND (current_period_end IS NULL OR current_period_end > ?) THEN 1 ELSE 0 END), 0) AS pro FROM entitlements", nowIso()),
    q("SELECT feature, COUNT(*) AS uses, COUNT(DISTINCT user_id) AS users FROM usage_events WHERE created_at >= ? GROUP BY feature ORDER BY uses DESC", since30),
    one("SELECT COUNT(*) AS requests, COALESCE(SUM(cost_inr), 0) AS costInr FROM ai_usage WHERE created_at >= ?", since30),
    one("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END), 0) AS open FROM feedback"),
    q("SELECT f.id, f.user_id, f.name, f.contact, f.category, f.message, f.status, f.created_at, u.username FROM feedback f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC LIMIT 50"),
    q('SELECT id, code, plan, days, max_uses, uses, active, created_at FROM promo_codes ORDER BY created_at DESC LIMIT 50'),
  ]);
  const total = Number(totals.total ?? 0); const active7 = Number(active.active7 ?? 0); const active30 = Number(active.active30 ?? 0);
  const cohort = Number(returning.cohort ?? 0); const returned = Number(returning.returned ?? 0);
  const workouts = Number(workoutTotals.total ?? 0);
  return json({
    admin: true,
    config: await adminConfig(env, cfg),
    stats: {
      usersTotal: total, guests: Number(totals.guests ?? 0), registered: total - Number(totals.guests ?? 0), newUsers30d: Number(totals.new30 ?? 0),
      activeUsers7d: active7, activeUsers30d: active30, workoutsTotal: workouts, workouts7d: Number(workoutTotals.last7 ?? 0),
      workoutsPerActiveUser7d: active7 > 0 ? Math.round((Number(workoutTotals.last7 ?? 0) / active7) * 10) / 10 : 0,
      returningPct: cohort > 0 ? Math.round((returned / cohort) * 100) : null,
      proSubscribers: Number(proRows.pro ?? 0), mode: cfg.effectiveMode,
    },
    usage: usage.map((u) => ({ feature: u.feature, uses: Number(u.uses ?? 0), users: Number(u.users ?? 0) })),
    ai: { requests: Number(ai.requests ?? 0), costInr: Math.round(Number(ai.costInr ?? 0) * 100) / 100, note: 'AI cost is recorded per assistant request. No paid AI provider is connected yet, so the measured cost is zero.' },
    feedback: { total: Number(feedbackTotals.total ?? 0), open: Number(feedbackTotals.open ?? 0), recent: feedbackRows },
    promos: promos.map((p) => ({ id: p.id, code: p.code, plan: p.plan, days: p.days, maxUses: p.max_uses, uses: p.uses, active: !!p.active, createdAt: p.created_at })),
    users: users.map((u) => ({ id: u.id, username: u.username, name: u.name, email: u.email, role: u.role, isGuest: !!u.is_guest, createdAt: u.created_at })),
  });
}
async function setConfigValue(env, key, value) {
  await env.DB.prepare('INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, String(value)).run();
}
async function adminUpdateConfig(request, env, user) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail(400, 'Invalid configuration.');
  const cur = await getConfig(env);
  if (body.accessMode !== undefined && !['open', 'freemium', 'testing'].includes(body.accessMode)) return fail(400, 'Access mode must be open, freemium or testing.');
  if (body.featureTiers !== undefined && (typeof body.featureTiers !== 'object' || Array.isArray(body.featureTiers) || body.featureTiers === null)) return fail(400, 'Feature tiers must be an object.');
  const mode = body.accessMode ?? cur.modeRaw;
  const monetization = body.monetizationEnabled !== undefined ? !!body.monetizationEnabled : cur.monetizationEnabled;
  if (mode === 'freemium' && !monetization) return fail(400, 'Turn on monetization before switching to Freemium mode. Paid restrictions need explicit owner approval.', { code: 'monetization_required' });
  if (body.priceMonthlyInr !== undefined) { const n = Number(body.priceMonthlyInr); if (!Number.isFinite(n) || n < 1 || n > 100000) return fail(400, 'Monthly price must be between 1 and 100000 INR.'); await setConfigValue(env, 'price_monthly_inr', Math.round(n)); }
  if (body.priceYearlyInr !== undefined) { const n = Number(body.priceYearlyInr); if (!Number.isFinite(n) || n < 1 || n > 1000000) return fail(400, 'Yearly price must be between 1 and 1000000 INR.'); await setConfigValue(env, 'price_yearly_inr', Math.round(n)); }
  if (body.trialDays !== undefined) { const n = Number(body.trialDays); if (!Number.isFinite(n) || n < 0 || n > 365) return fail(400, 'Trial days must be between 0 and 365.'); await setConfigValue(env, 'trial_days', Math.round(n)); }
  if (body.announcement !== undefined) await setConfigValue(env, 'announcement', String(body.announcement ?? '').slice(0, 500));
  if (body.adsEnabled !== undefined) await setConfigValue(env, 'ads_enabled', body.adsEnabled ? '1' : '0');
  await setConfigValue(env, 'monetization_enabled', monetization ? '1' : '0');
  await setConfigValue(env, 'access_mode', mode);
  if (body.featureTiers) {
    const next = { ...cur.featureTiers };
    const valid = new Set(FEATURE_DEFS.map((f) => f.key));
    for (const [key, tier] of Object.entries(body.featureTiers)) {
      if (!valid.has(key)) continue;
      if (tier === 'free' || tier === 'pro') next[key] = tier;
    }
    await setConfigValue(env, 'feature_tiers', JSON.stringify(next));
  }
  const cfg = await getConfig(env);
  if (cfg.modeRaw !== 'testing' && Object.keys(cfg.simulation).length > 0) await setConfigValue(env, 'testing_simulation', '{}');
  if (cfg.effectiveMode !== cur.effectiveMode) {
    if (cfg.effectiveMode === 'freemium') {
      await notifyAllUsers(env, 'billing', 'STRIVE Pro plans are coming', cfg.announcement || 'All Pro features were free during launch. Later, some Pro tools will need a STRIVE Pro plan. Your account, workouts, routines, progress records and Gym Bro connections stay safe.');
    } else if (cfg.effectiveMode === 'open') {
      await notifyAllUsers(env, 'billing', 'All Pro features are free', 'Open Access is active. Every STRIVE Pro feature is free for everyone, with no payment details needed.');
    }
  }
  await logUsage(env, user.id, 'admin_config');
  return json({ config: await adminConfig(env, cfg), access: publicAccess(cfg) });
}
async function adminSimulate(request, env, user) {
  const body = await request.json().catch(() => null);
  const cfg = await getConfig(env);
  if (cfg.modeRaw !== 'testing') return fail(409, 'Switch access mode to Testing to simulate Free and Pro accounts.', { code: 'testing_mode_required' });
  const targetId = body?.userId ? String(body.userId) : user.id;
  const target = targetId === user.id ? { id: user.id } : await env.DB.prepare('SELECT id FROM users WHERE id = ? AND deleted_at IS NULL').bind(targetId).first();
  if (!target) return fail(404, 'User not found.');
  const sim = { ...cfg.simulation };
  if (body?.plan === 'off' || body?.plan === null || body?.plan === undefined) delete sim[targetId];
  else if (body.plan === 'free' || body.plan === 'pro') sim[targetId] = body.plan;
  else return fail(400, 'Simulation plan must be free, pro or off.');
  await setConfigValue(env, 'testing_simulation', JSON.stringify(sim));
  const entitlement = targetId === user.id ? await ensureEntitlement(env, user) : undefined;
  return json({ ok: true, simulation: sim, entitlement });
}
async function createPromo(input, env) {
  let code = String(input.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) code = `STRIVE${randomHex(3).toUpperCase()}`;
  if (code.length < 4 || code.length > 20) return { error: 'Promo code must be 4 to 20 letters or numbers.' };
  const days = Math.max(1, Math.min(3650, Math.round(Number(input.days) || 30)));
  const maxUses = Math.max(1, Math.min(100000, Math.round(Number(input.maxUses) || 100)));
  const id = uid('promo');
  try {
    await env.DB.prepare('INSERT INTO promo_codes (id, code, plan, days, max_uses, uses, active, created_at) VALUES (?, ?, ?, ?, ?, 0, 1, ?)').bind(id, code, 'pro', days, maxUses, nowIso()).run();
  } catch (err) {
    if (isUniqueErr(err)) return { error: 'That promo code already exists.' };
    throw err;
  }
  return { promo: { id, code, plan: 'pro', days, maxUses, uses: 0, active: true, createdAt: nowIso() } };
}
async function adminCreatePromo(request, env, user) {
  const body = await request.json().catch(() => ({}));
  const result = await createPromo(body ?? {}, env);
  if (result.error) return fail(/exists/.test(result.error) ? 409 : 400, result.error);
  await logUsage(env, user.id, 'admin_promo');
  return json(result, 201);
}
async function adminUpdatePromo(request, env, user, id) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.active !== 'boolean') return fail(400, 'Send active: true or false.');
  const row = await env.DB.prepare('SELECT id FROM promo_codes WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'Promo code not found.');
  await env.DB.prepare('UPDATE promo_codes SET active = ? WHERE id = ?').bind(body.active ? 1 : 0, id).run();
  const p = await env.DB.prepare('SELECT * FROM promo_codes WHERE id = ?').bind(id).first();
  return json({ promo: { id: p.id, code: p.code, plan: p.plan, days: p.days, maxUses: p.max_uses, uses: p.uses, active: !!p.active, createdAt: p.created_at } });
}
async function adminGrantPromo(request, env, user) {
  const body = await request.json().catch(() => null);
  const identifier = String(body?.identifier ?? '').trim().toLowerCase().replace(/^@/, '');
  if (!identifier) return fail(400, 'Enter the email or username of the account.');
  const target = await env.DB.prepare('SELECT id, username, name FROM users WHERE deleted_at IS NULL AND (lower(email) = ? OR username = ?)').bind(identifier, identifier).first();
  if (!target) return fail(404, 'No account matches that email or username.');
  const days = Math.max(1, Math.min(3650, Math.round(Number(body?.days) || 30)));
  const until = new Date(Date.now() + days * 86400000).toISOString();
  await env.DB.prepare("INSERT INTO entitlements (user_id, plan, source, status, current_period_end, updated_at) VALUES (?, 'pro', 'promo', 'active', ?, ?) ON CONFLICT(user_id) DO UPDATE SET plan = 'pro', source = 'promo', status = 'active', current_period_end = excluded.current_period_end, updated_at = excluded.updated_at").bind(target.id, until, nowIso()).run();
  await notify(env, target.id, 'billing', 'Promotional STRIVE Pro access', `The STRIVE owner gave you Pro access for ${days} days.`);
  await logUsage(env, user.id, 'admin_promo_grant');
  return json({ ok: true, username: target.username, until });
}
async function redeemPromo(request, env, user) {
  if (!(await rateLimit(env, `redeem:${user.id}`, 10, 10 * 60 * 1000))) return fail(429, 'Too many attempts. Wait a few minutes and try again.');
  const body = await request.json().catch(() => null);
  const code = String(body?.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) return fail(400, 'Enter a promo code.');
  const row = await env.DB.prepare('SELECT * FROM promo_codes WHERE code = ?').bind(code).first();
  if (!row || !row.active) return fail(404, 'This promo code is not valid.');
  if (Number(row.uses) >= Number(row.max_uses)) return fail(409, 'This promo code has reached its limit.');
  const until = new Date(Date.now() + Number(row.days) * 86400000).toISOString();
  await env.DB.prepare('UPDATE promo_codes SET uses = uses + 1 WHERE id = ?').bind(row.id).run();
  await env.DB.prepare("INSERT INTO entitlements (user_id, plan, source, status, current_period_end, updated_at) VALUES (?, 'pro', ?, 'active', ?, ?) ON CONFLICT(user_id) DO UPDATE SET plan = 'pro', source = excluded.source, status = 'active', current_period_end = excluded.current_period_end, updated_at = excluded.updated_at").bind(user.id, `promo:${code}`, until, nowIso()).run();
  await notify(env, user.id, 'billing', 'Promo applied', `Your STRIVE Pro access is active for ${row.days} days.`);
  return json({ ok: true, until, entitlement: await ensureEntitlement(env, user) });
}
async function restoreSubscription(request, env, user) {
  const ent = await ensureEntitlement(env, user);
  const raw = await env.DB.prepare('SELECT * FROM entitlements WHERE user_id = ?').bind(user.id).first();
  const verified = !!raw && raw.plan === 'pro' && raw.status === 'active' && (!raw.current_period_end || new Date(raw.current_period_end).getTime() > Date.now());
  return json({ entitlement: ent, restored: verified, note: ent.mode === 'open' ? 'All Pro features are free during launch, so there is nothing to restore.' : verified ? 'Your active Pro entitlement was found on the server.' : 'No active paid subscription was found on the server.' });
}
async function submitFeedback(request, env, user) {
  if (!(await rateLimit(env, `feedback:${user.id}`, 30, 60 * 60 * 1000))) return fail(429, 'Too many messages. Try again later.');
  const body = await request.json().catch(() => null);
  const categories = ['general', 'bug', 'feature', 'billing', 'privacy', 'other'];
  const category = categories.includes(body?.category) ? body.category : 'general';
  const message = String(body?.message ?? '').trim();
  if (message.length < 5 || message.length > 2000) return fail(400, 'Write a message between 5 and 2000 characters.');
  const contact = String(body?.contact ?? '').trim().slice(0, 120) || null;
  const id = uid('fb');
  await env.DB.prepare('INSERT INTO feedback (id, user_id, name, contact, category, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, user.id, user.name ?? null, contact, category, message, 'new', nowIso()).run();
  return json({ ok: true, id }, 201);
}
async function submitContact(request, env) {
  const ip = clientIp(request);
  if (!(await rateLimit(env, `contact:${ip}`, 10, 60 * 60 * 1000))) return fail(429, 'Too many messages. Try again later.');
  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? '').trim().slice(0, 80);
  const email = String(body?.email ?? '').trim().toLowerCase().slice(0, 120);
  const message = String(body?.message ?? '').trim();
  if (!name) return fail(400, 'Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'Enter a valid email address.');
  if (message.length < 5 || message.length > 2000) return fail(400, 'Write a message between 5 and 2000 characters.');
  await env.DB.prepare('INSERT INTO feedback (id, user_id, name, contact, category, message, status, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?)').bind(uid('fb'), name, email, 'contact', message, 'new', nowIso()).run();
  return json({ ok: true }, 201);
}
async function adminFeedback(request, env, user) {
  const rows = (await env.DB.prepare('SELECT f.id, f.user_id, f.name, f.contact, f.category, f.message, f.status, f.created_at, u.username FROM feedback f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC LIMIT 200').all()).results ?? [];
  return json({ feedback: rows });
}
async function adminSetFeedback(request, env, user, id) {
  const body = await request.json().catch(() => null);
  if (!body || !['new', 'reviewed', 'closed'].includes(body.status)) return fail(400, 'Status must be new, reviewed or closed.');
  const row = await env.DB.prepare('SELECT id FROM feedback WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'Feedback not found.');
  await env.DB.prepare('UPDATE feedback SET status = ? WHERE id = ?').bind(body.status, id).run();
  return json({ ok: true });
}
async function trackUsage(request, env, user) {
  if (!(await rateLimit(env, `usage:${user.id}`, 300, 10 * 60 * 1000))) return fail(429, 'Too many usage events.');
  const body = await request.json().catch(() => null);
  const feature = String(body?.feature ?? '');
  if (!/^[a-z0-9_]{2,60}$/.test(feature)) return fail(400, 'Invalid feature name.');
  await logUsage(env, user.id, feature);
  if (feature === 'ai_assistant') {
    const cost = Math.max(0, Math.min(10000, Number(body?.costInr) || 0));
    await env.DB.prepare('INSERT INTO ai_usage (id, user_id, feature, requests, cost_inr, created_at) VALUES (?, ?, ?, 1, ?, ?)').bind(uid('aiu'), user.id, feature, cost, nowIso()).run();
  }
  return json({ ok: true });
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
const routes = [];
function route(method, pattern, handler, opts = {}) {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:[a-zA-Z]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)'; })}$`);
  routes.push({ method, re, keys, handler, auth: opts.auth !== false, feature: opts.feature ?? null, owner: !!opts.owner });
}

route('GET', '/api/health', async (request, env) => {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM exercises').first();
  return json({ ok: true, db: true, exercises: Number(row?.n ?? 0), time: nowIso() });
}, { auth: false });
route('POST', '/api/auth/register', register, { auth: false });
route('POST', '/api/auth/guest', guest, { auth: false });
route('POST', '/api/auth/login', login, { auth: false });
route('POST', '/api/auth/recover', recover, { auth: false });
route('POST', '/api/auth/logout', logout, { auth: false });
route('GET', '/api/auth/me', (request, env, user) => authMe(env, user));
route('GET', '/api/bootstrap', bootstrap);
route('PUT', '/api/profile', putProfile);
route('PUT', '/api/settings', async (request, env, user) => {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail(400, 'Invalid settings.');
  const cur = await getSettings(env, user.id);
  const notifications = { ...cur.notifications };
  for (const key of NOTIFICATION_PREFS) {
    if (body.notifications && typeof body.notifications === 'object' && body.notifications[key] !== undefined) notifications[key] = !!body.notifications[key];
  }
  const next = {
    theme: body.theme === 'light' ? 'light' : body.theme === 'dark' ? 'dark' : cur.theme,
    privacy: {
      shareActivity: body.privacy?.shareActivity !== undefined ? !!body.privacy.shareActivity : cur.privacy.shareActivity,
      profileVisible: body.privacy?.profileVisible !== undefined ? !!body.privacy.profileVisible : cur.privacy.profileVisible,
      shareWeight: false,
      sharePhotos: false,
    },
    notifications,
  };
  await env.DB.prepare('INSERT INTO settings (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data').bind(user.id, JSON.stringify(next)).run();
  return json({ settings: next });
});
route('PUT', '/api/plan', putPlan);
route('GET', '/api/sessions', async (request, env, user) => json({ sessions: await loadSessions(env, user.id) }));
route('PUT', '/api/sessions/:id', (request, env, user, params) => saveSession(request, env, user, params.id));
route('DELETE', '/api/sessions/:id', (request, env, user, params) => deleteSession(env, user, params.id));
route('POST', '/api/weights', putWeight);
route('POST', '/api/measurements', putMeasurement);
route('POST', '/api/photos', putPhoto);
route('GET', '/api/photos/:id/data', (request, env, user, params) => getPhotoData(env, user, params.id));
route('DELETE', '/api/photos/:id', (request, env, user, params) => deletePhoto(env, user, params.id));
route('POST', '/api/nutrition', addNutrition);
route('DELETE', '/api/nutrition/:id', (request, env, user, params) => deleteNutrition(env, user, params.id));
route('POST', '/api/recovery', putRecovery);
route('GET', '/api/foods', async (request, env) => {
  const rows = await env.DB.prepare('SELECT * FROM foods ORDER BY category, price_inr').all();
  return json({ foods: (rows.results ?? []).map((f) => ({ id: f.id, name: f.name, category: f.category, unit: f.unit, proteinG: f.protein_g, carbsG: f.carbs_g, fatG: f.fat_g, calories: f.calories, priceInr: f.price_inr, veg: !!f.veg, tags: JSON.parse(f.tags || '[]') })) });
}, { auth: false });
route('GET', '/api/muscles', async (request, env) => {
  const rows = await env.DB.prepare('SELECT * FROM muscles ORDER BY region, name').all();
  return json({ muscles: rows.results ?? [] });
}, { auth: false });
route('GET', '/api/exercises', async (request, env, _user, _p, request_, url) => {
  const q = (url?.searchParams?.get('muscle') ?? '').trim();
  let rows;
  if (q) {
    rows = await env.DB.prepare("SELECT e.* FROM exercises e JOIN exercise_muscles em ON em.exercise_id = e.id WHERE em.muscle_id = ? ORDER BY CASE em.role WHEN 'primary' THEN 0 ELSE 1 END, e.name").bind(q).all();
  } else {
    rows = await env.DB.prepare('SELECT * FROM exercises ORDER BY name').all();
  }
  return json({ exercises: rows.results ?? [] });
}, { auth: false });
route('GET', '/api/users/search', (request, env, user, _p, _r, url) => searchUsers(request, env, user, url));
route('POST', '/api/friends/:action', (request, env, user, params) => friendAction(request, env, user, params.action));
route('GET', '/api/friends/:id/summary', (request, env, user, params) => friendSummary(env, user, params.id));
route('GET', '/api/leaderboard', (request, env, user, _p, _r, url) => leaderboard(env, user, url));
route('GET', '/api/invite', async (request, env, user) => json(await ensureInvite(env, user.id)));
route('POST', '/api/challenges', createChallenge);
route('GET', '/api/challenges/:id', (request, env, user, params, req, url) => challengeDetail(env, user, params.id, url));
route('POST', '/api/challenges/:id/join', (request, env, user, params) => joinChallenge(env, user, params.id));
route('POST', '/api/notifications/read', async (request, env, user) => {
  const body = await request.json().catch(() => ({}));
  if (body?.id) await env.DB.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?').bind(nowIso(), String(body.id), user.id).run();
  else await env.DB.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').bind(nowIso(), user.id).run();
  return json({ ok: true });
});
route('GET', '/api/access', async (request, env) => json({ access: publicAccess(await getConfig(env)), pricing: await pricing(env) }), { auth: false });
route('GET', '/api/subscription', async (request, env, user) => json({ entitlement: await ensureEntitlement(env, user), pricing: await pricing(env) }));
route('POST', '/api/subscription/restore', restoreSubscription);
route('POST', '/api/subscription/checkout', async (request, env, user) => {
  const body = await request.json().catch(() => null);
  const plan = body?.plan === 'yearly' ? 'yearly' : 'monthly';
  const cfg = await getConfig(env);
  if (cfg.effectiveMode !== 'freemium') {
    return fail(409, 'All STRIVE Pro features are free during launch. No purchase is needed.', { code: 'no_payment_needed', mode: cfg.effectiveMode });
  }
  const price = await pricing(env);
  // No payment provider is connected. Never mark an account as Pro without a verified payment.
  return json({
    error: 'Payment provider is not connected yet. No payment was taken and your plan is still Free.',
    code: 'payment_unavailable',
    checkout: { plan, amountInr: plan === 'yearly' ? price.yearlyInr : price.monthlyInr, currency: 'INR' },
    activation: 'Connect a payment provider secret (for example Razorpay or Cashfree keys set as Worker secrets) and add a server-side webhook that inserts an entitlements row after signature verification.',
  }, 503);
});
route('GET', '/api/entitlement/check', async (request, env, user) => {
  const e = await ensureEntitlement(env, user);
  return json({ plan: e.plan, pro: e.plan === 'pro' && e.active, mode: e.mode, features: e.features, simulated: e.simulated });
});
route('POST', '/api/nutrition/meal-plan', async (request, env, user) => { return mealPlanHandler(request, env, user); }, { feature: 'meal_planner' });
route('POST', '/api/feedback', submitFeedback);
route('POST', '/api/contact', submitContact, { auth: false });
route('POST', '/api/usage', trackUsage);
route('POST', '/api/promo/redeem', redeemPromo);
// Owner-only administrative dashboard. OWNER_EMAIL / OWNER_EMAILS (Worker secret) marks the owner account.
route('GET', '/api/admin/overview', adminOverview, { owner: true });
route('PUT', '/api/admin/config', adminUpdateConfig, { owner: true });
route('POST', '/api/admin/simulate', adminSimulate, { owner: true });
route('GET', '/api/admin/feedback', adminFeedback, { owner: true });
route('PUT', '/api/admin/feedback/:id', (request, env, user, params) => adminSetFeedback(request, env, user, params.id), { owner: true });
route('POST', '/api/admin/promo', adminCreatePromo, { owner: true });
route('PUT', '/api/admin/promo/:id', (request, env, user, params) => adminUpdatePromo(request, env, user, params.id), { owner: true });
route('POST', '/api/admin/promo/grant', adminGrantPromo, { owner: true });
route('GET', '/api/me/export', (request, env, user) => exportData(env, user));
route('DELETE', '/api/me', deleteAccount);
route('POST', '/api/import/legacy', importLegacy);

async function mealPlanHandler(request, env, user) {
  const body = await request.json().catch(() => ({}));
  const profile = await getProfile(env, user.id);
  const plan = await buildMealPlan(env, profile, body);
  await logUsage(env, user.id, 'meal_planner');
  return json(plan);
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return null;
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = request.headers.get('origin');
    if (origin) {
      try { if (new URL(origin).host !== url.host) return fail(403, 'Cross-origin request blocked.'); } catch { return fail(403, 'Cross-origin request blocked.'); }
    }
  }
  try {
    await ensureSchema(env);
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = r.re.exec(url.pathname);
      if (!m) continue;
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      let user = null;
      if (r.auth) {
        user = await currentUser(request, env);
        if (!user) return fail(401, 'Sign in to continue.', { code: 'unauthenticated' });
      }
      if (r.owner && !user.isOwner) return fail(403, 'Owner access only.', { code: 'owner_only' });
      if (r.feature) {
        const e = await ensureEntitlement(env, user);
        if (!e.features?.[r.feature] && !(e.plan === 'pro' && e.active)) return fail(403, 'This feature needs STRIVE Pro.', { code: 'pro_required', feature: r.feature });
      }
      const res = await r.handler(request, env, user, params, request, url);
      return res ?? fail(404, 'Not found.');
    }
    return fail(404, 'Unknown API route.');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/UNIQUE constraint/i.test(message)) return fail(409, 'That record already exists.');
    return fail(500, 'Server error.', { detail: message.slice(0, 200) });
  }
}
