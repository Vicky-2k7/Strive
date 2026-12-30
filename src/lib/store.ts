import { useSyncExternalStore } from 'react';
import type {
  AccessInfo, ActivityItem, AdminOverview, AppUser, BodyWeightLog, Challenge, ChallengeRankRow, CustomFood, Entitlement, FoodFavorite, FoodItem, LeaderRow, MealPlanResult, Measurement, NotificationItem, NutritionLog, NutritionTargets,
  PersonLite, PhotoMeta, Pricing, Profile, Program, Recipe, RecoveryLog, SavedMeal, SessionDoc, UserSettings,
} from '../types';

export type { AppUser } from '../types';

export interface AppState {
  phase: 'loading' | 'auth' | 'app';
  user: AppUser | null;
  profile: Profile | null;
  settings: UserSettings;
  program: Program | null;
  plans: Program[];
  sessions: SessionDoc[];
  weights: BodyWeightLog[];
  measurements: Measurement[];
  photos: PhotoMeta[];
  nutrition: NutritionLog[];
  customFoods: CustomFood[];
  recipes: Recipe[];
  savedMeals: SavedMeal[];
  nutritionTargets: NutritionTargets | null;
  foodFavorites: FoodFavorite[];
  recovery: RecoveryLog[];
  friends: PersonLite[];
  incoming: PersonLite[];
  outgoing: PersonLite[];
  blocked: PersonLite[];
  activity: ActivityItem[];
  challenges: Challenge[];
  notifications: NotificationItem[];
  entitlement: Entitlement;
  pricing: Pricing;
  access: AccessInfo | null;
  invite: { code: string } | null;
  offlineCount: number;
  syncing: boolean;
  toast: string | null;
  error: string | null;
  lastNewPRs: { exerciseId: string; kind: string; value: number; weightKg?: number; reps?: number | null }[];
}

const CACHE_KEY = 'strive-cache-v2';
const QUEUE_KEY = 'strive-queue-v2';
const LEGACY_KEY = 'strive-state-v1';

const defaultSettings: UserSettings = {
  theme: 'dark', privacy: { shareActivity: true, profileVisible: true, shareWeight: false, sharePhotos: false },
  notifications: { buddy: true, challenges: true, billing: true, records: true, reports: true, reminders: true },
};
const defaultPricing: Pricing = { currency: 'INR', monthlyInr: 149, yearlyInr: 999, note: '' };

let state: AppState = {
  phase: 'loading', user: null, profile: null, settings: defaultSettings, program: null, plans: [], sessions: [], weights: [], measurements: [], photos: [],
  nutrition: [], customFoods: [], recipes: [], savedMeals: [], nutritionTargets: null, foodFavorites: [], recovery: [], friends: [], incoming: [], outgoing: [], blocked: [], activity: [], challenges: [], notifications: [],
  entitlement: { plan: 'free', active: true }, pricing: defaultPricing, access: null, invite: null, offlineCount: 0, syncing: false, toast: null, error: null, lastNewPRs: [],
};
const listeners = new Set<() => void>();
function emit() { listeners.forEach((l) => l()); }
function set(patch: Partial<AppState>) { state = { ...state, ...patch }; if (state.phase === 'app' && state.user) cacheState(); emit(); }
function subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }
export function getState(): AppState { return state; }
export function useApp(): AppState { return useSyncExternalStore(subscribe, getState, getState); }

export function toast(message: string) {
  set({ toast: message });
  window.setTimeout(() => { if (getState().toast === message) set({ toast: null }); }, 3200);
}

export class ApiError extends Error {
  status: number; code?: string; body: Record<string, unknown>;
  constructor(status: number, message: string, body: Record<string, unknown> = {}) {
    super(message); this.status = status; this.body = body; this.code = body.code as string | undefined;
  }
}

export async function api<T = Record<string, unknown>>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method, credentials: 'same-origin',
      headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'You are offline. Your changes are saved on this device and will sync when the connection returns.', { code: 'offline' });
  }
  let data: Record<string, unknown> = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new ApiError(res.status, String(data.error ?? `Request failed (${res.status}).`), data);
  return data as T;
}

function cacheState() {
  try {
    const { user, profile, settings, program, plans, sessions, weights, measurements, photos, nutrition, customFoods, recipes, savedMeals, nutritionTargets, foodFavorites, recovery, friends, incoming, outgoing, blocked, activity, challenges, notifications, entitlement, pricing, access, invite } = state;
    localStorage.setItem(CACHE_KEY, JSON.stringify({ user, profile, settings, program, plans, sessions, weights, measurements, photos, nutrition, customFoods, recipes, savedMeals, nutritionTargets, foodFavorites, recovery, friends, incoming, outgoing, blocked, activity, challenges, notifications, entitlement, pricing, access, invite }));
  } catch { /* storage full or blocked */ }
}
function readCache(): Partial<AppState> | null {
  try { const raw = localStorage.getItem(CACHE_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function readQueue(): SessionDoc[] {
  try { const raw = localStorage.getItem(QUEUE_KEY); const list = raw ? JSON.parse(raw) : []; return Array.isArray(list) ? list : []; } catch { return []; }
}
function writeQueue(list: SessionDoc[]) {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  set({ offlineCount: list.length });
}

// ---------------------------------------------------------------------------
// Bootstrap and offline sync
// ---------------------------------------------------------------------------
export async function refreshBootstrap() {
  const data = await api<Record<string, unknown>>('/api/bootstrap');
  applyBootstrap(data);
}

function applyBootstrap(data: Record<string, unknown>) {
  // Keep queued local sessions that have not synced yet on top of server data.
  const queue = readQueue();
  const serverSessions = (data.sessions as SessionDoc[]) ?? [];
  const queuedIds = new Set(queue.map((s) => s.id));
  const sessions = [...serverSessions.filter((s) => !queuedIds.has(s.id)), ...queue];
  set({
    phase: 'app',
    user: data.user as AppState['user'], profile: (data.profile as Profile) ?? null, settings: (data.settings as UserSettings) ?? defaultSettings,
    program: (data.program as Program) ?? null, plans: (data.plans as Program[]) ?? [], sessions,
    weights: (data.weights as BodyWeightLog[]) ?? [], measurements: (data.measurements as Measurement[]) ?? [], photos: (data.photos as PhotoMeta[]) ?? [],
    nutrition: (data.nutrition as NutritionLog[]) ?? [], customFoods: (data.customFoods as CustomFood[]) ?? [], recipes: (data.recipes as Recipe[]) ?? [], savedMeals: (data.savedMeals as SavedMeal[]) ?? [],
    nutritionTargets: (data.nutritionTargets as NutritionTargets | null) ?? null, foodFavorites: (data.foodFavorites as FoodFavorite[]) ?? [], recovery: (data.recovery as RecoveryLog[]) ?? [],
    friends: (data.friends as PersonLite[]) ?? [], incoming: (data.incoming as PersonLite[]) ?? [], outgoing: (data.outgoing as PersonLite[]) ?? [], blocked: (data.blocked as PersonLite[]) ?? [],
    activity: (data.activity as ActivityItem[]) ?? [], challenges: (data.challenges as Challenge[]) ?? [], notifications: (data.notifications as NotificationItem[]) ?? [],
    entitlement: (data.entitlement as Entitlement) ?? { plan: 'free', active: true }, pricing: (data.pricing as Pricing) ?? defaultPricing, access: (data.access as AccessInfo) ?? null, invite: (data.invite as { code: string }) ?? null,
    offlineCount: queue.length, error: null,
  });
}

export async function init() {
  try {
    const me = await api<{ user: AppUser }>('/api/auth/me');
    if (me.user) await refreshBootstrap();
    else set({ phase: 'auth' });
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) {
      const cached = readCache();
      if (cached?.user) { set({ ...cached, phase: 'app', offlineCount: readQueue().length }); return; }
    }
    set({ phase: 'auth' });
  }
}

export async function flushQueue(): Promise<boolean> {
  const queue = readQueue();
  if (queue.length === 0) { set({ offlineCount: 0 }); return true; }
  if (state.syncing) return false;
  set({ syncing: true });
  const remaining: SessionDoc[] = [];
  let failed = false;
  for (const doc of queue) {
    if (failed) { remaining.push(doc); continue; }
    try {
      await api(`/api/sessions/${encodeURIComponent(doc.id)}`, 'PUT', doc);
    } catch (err) {
      failed = true;
      remaining.push(doc);
    }
  }
  writeQueue(remaining);
  set({ syncing: false });
  if (!failed) {
    try { await refreshBootstrap(); } catch { /* stay with local state */ }
    toast('Workout synced.');
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Auth actions
// ---------------------------------------------------------------------------
export async function registerAccount(input: { email: string; password: string; name: string; username: string; invite?: string }): Promise<{ recoveryCode: string }> {
  // Do not load the app yet: the recovery code screen must be shown first.
  return api<{ recoveryCode: string }>('/api/auth/register', 'POST', input);
}
export async function continueAfterRegister() {
  await refreshBootstrap();
}
export async function loginAccount(email: string, password: string) {
  await api('/api/auth/login', 'POST', { email, password });
  await refreshBootstrap();
}
export async function guestLogin() {
  await api('/api/auth/guest', 'POST', {});
  await refreshBootstrap();
}
export async function recoverPassword(email: string, recoveryCode: string, newPassword: string) {
  return api<{ ok: boolean; recoveryCode: string }>('/api/auth/recover', 'POST', { email, recoveryCode, newPassword });
}
export async function signOut() {
  try { await api('/api/auth/logout', 'POST', {}); } catch { /* offline */ }
  try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
  state = { ...state, phase: 'auth', user: null, profile: null, program: null, plans: [], sessions: [], weights: [], measurements: [], photos: [], nutrition: [], customFoods: [], recipes: [], savedMeals: [], nutritionTargets: null, foodFavorites: [], recovery: [], friends: [], incoming: [], outgoing: [], blocked: [], activity: [], challenges: [], notifications: [], entitlement: { plan: 'free', active: true }, access: null, invite: null, offlineCount: 0 };
  emit();
}
export function legacyLocalDataPresent(): boolean {
  try { return !!localStorage.getItem(LEGACY_KEY); } catch { return false; }
}
export async function importLegacyData(): Promise<string> {
  const raw = localStorage.getItem(LEGACY_KEY);
  if (!raw) throw new Error('No old local data found.');
  const res = await api<{ summary: { profile: boolean; plan: boolean; sessions: number; weights: number } }>('/api/import/legacy', 'POST', { state: JSON.parse(raw) });
  localStorage.removeItem(LEGACY_KEY);
  await refreshBootstrap();
  return `Imported profile: ${res.summary.profile ? 'yes' : 'no'}, plan: ${res.summary.plan ? 'yes' : 'no'}, workouts: ${res.summary.sessions}, weights: ${res.summary.weights}.`;
}

// ---------------------------------------------------------------------------
// Profile, settings, plan
// ---------------------------------------------------------------------------
export async function saveProfile(patch: Partial<Profile>) {
  const res = await api<{ profile: Profile }>('/api/profile', 'PUT', { ...(state.profile ?? {}), ...patch });
  set({ profile: res.profile });
}
let settingsSeq = 0;
let settingsChain: Promise<unknown> = Promise.resolve();
export function saveSettings(patch: Partial<UserSettings>): Promise<void> {
  // Apply at once so quick toggles (for example the theme button) never read old state.
  // Send saves one at a time so the server ends with the latest choice.
  const seq = ++settingsSeq;
  const prev = state.settings;
  const optimistic = { ...prev, ...patch };
  set({ settings: optimistic });
  applyTheme(optimistic.theme);
  const send = () => api<{ settings: UserSettings }>('/api/settings', 'PUT', patch);
  const p = settingsChain.then(send, send).then((res) => {
    if (seq === settingsSeq) { set({ settings: res.settings }); applyTheme(res.settings.theme); }
  }).catch((err) => {
    if (seq === settingsSeq) {
      const rolled = { ...state.settings } as Record<string, unknown>;
      for (const key of Object.keys(patch)) rolled[key] = (prev as unknown as Record<string, unknown>)[key];
      set({ settings: rolled as unknown as UserSettings });
      applyTheme((rolled as unknown as UserSettings).theme);
    }
    throw err;
  });
  settingsChain = p.catch(() => undefined);
  return p;
}
export function applyTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme;
}
export async function savePlan(plan: Program) {
  const res = await api<{ program: Program }>('/api/plan', 'PUT', plan);
  const plans = [res.program, ...state.plans.filter((p) => p.id !== res.program.id)].slice(0, 5);
  set({ program: res.program, plans });
}

// ---------------------------------------------------------------------------
// Workouts (offline-first)
// ---------------------------------------------------------------------------
export function cacheSessionLocally(doc: SessionDoc) {
  const sessions = [...state.sessions.filter((s) => s.id !== doc.id), doc];
  const queue = [...readQueue().filter((s) => s.id !== doc.id), doc];
  writeQueue(queue);
  set({ sessions });
}
export async function saveSession(doc: SessionDoc): Promise<{ offline: boolean; newPRs: AppState['lastNewPRs'] }> {
  cacheSessionLocally(doc);
  try {
    const res = await api<{ session: SessionDoc; newPRs: AppState['lastNewPRs'] }>(`/api/sessions/${encodeURIComponent(doc.id)}`, 'PUT', doc);
    writeQueue(readQueue().filter((s) => s.id !== doc.id));
    const sessions = [...state.sessions.filter((s) => s.id !== doc.id && s.id !== res.session.id), res.session];
    set({ sessions, lastNewPRs: res.newPRs ?? [] });
    return { offline: false, newPRs: res.newPRs ?? [] };
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) return { offline: true, newPRs: [] };
    throw err;
  }
}
export async function deleteSession(id: string) {
  set({ sessions: state.sessions.filter((s) => s.id !== id) });
  writeQueue(readQueue().filter((s) => s.id !== id));
  try { await api(`/api/sessions/${encodeURIComponent(id)}`, 'DELETE'); } catch (err) { if (!(err instanceof ApiError && err.status === 0)) throw err; }
  try { await refreshBootstrap(); } catch { /* offline */ }
}

// ---------------------------------------------------------------------------
// Tracking logs
// ---------------------------------------------------------------------------
export async function logWeight(date: string, weightKg: number, note?: string) {
  const res = await api<{ weights: BodyWeightLog[] }>('/api/weights', 'POST', { date, weightKg, note });
  set({ weights: res.weights });
}
export async function logMeasurement(date: string, m: Record<string, number | string | undefined>) {
  const res = await api<{ measurements: Measurement[] }>('/api/measurements', 'POST', { date, ...m });
  set({ measurements: res.measurements });
}
export async function uploadPhoto(date: string, dataUrl: string, label?: string) {
  const res = await api<{ photo: PhotoMeta }>('/api/photos', 'POST', { date, dataUrl, label });
  set({ photos: [res.photo, ...state.photos] });
}
export async function fetchPhotoData(id: string) {
  const res = await api<{ dataUrl: string }>(`/api/photos/${encodeURIComponent(id)}/data`);
  return res.dataUrl;
}
export async function deletePhoto(id: string) {
  await api(`/api/photos/${encodeURIComponent(id)}`, 'DELETE');
  set({ photos: state.photos.filter((p) => p.id !== id) });
}
export async function addNutrition(date: string, meal: string, items: Record<string, unknown>[]) {
  const res = await api<{ nutrition: NutritionLog[] }>('/api/nutrition', 'POST', { date, meal, items });
  set({ nutrition: res.nutrition });
}
export async function updateNutrition(id: string, patch: Record<string, unknown>) {
  const res = await api<{ nutrition: NutritionLog[] }>(`/api/nutrition/${encodeURIComponent(id)}`, 'PUT', patch);
  set({ nutrition: res.nutrition });
}
export async function deleteNutrition(id: string) {
  await api(`/api/nutrition/${encodeURIComponent(id)}`, 'DELETE');
  set({ nutrition: state.nutrition.filter((n) => n.id !== id) });
}
export async function searchFoods(q: string, opts: { category?: string; diet?: string; limit?: number; offset?: number } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (opts.category) params.set('category', opts.category);
  if (opts.diet) params.set('diet', opts.diet);
  if (opts.limit) params.set('limit', String(opts.limit));
  if (opts.offset) params.set('offset', String(opts.offset));
  return api<{ foods: FoodItem[]; total: number; query: string; attribution: string }>(`/api/food-db/search?${params.toString()}`);
}
export async function getFood(id: string) {
  const res = await api<{ food: FoodItem }>(`/api/food-db/${encodeURIComponent(id)}`);
  return res.food;
}
export async function saveNutritionTargets(targets: NutritionTargets) {
  const res = await api<{ targets: NutritionTargets }>('/api/nutrition/targets', 'PUT', targets);
  set({ nutritionTargets: res.targets });
}
export async function addFoodFavorite(key: string, name: string) {
  const res = await api<{ foodFavorites: FoodFavorite[] }>('/api/nutrition/favorites', 'POST', { key, name });
  set({ foodFavorites: res.foodFavorites });
}
export async function removeFoodFavorite(key: string) {
  const res = await api<{ foodFavorites: FoodFavorite[] }>(`/api/nutrition/favorites/${encodeURIComponent(key)}`, 'DELETE');
  set({ foodFavorites: res.foodFavorites });
}
export async function createCustomFood(input: Record<string, unknown>) {
  const res = await api<{ customFood: CustomFood }>('/api/custom-foods', 'POST', input);
  set({ customFoods: [res.customFood, ...state.customFoods] });
  return res.customFood;
}
export async function updateCustomFood(id: string, input: Record<string, unknown>) {
  const res = await api<{ customFood: CustomFood }>(`/api/custom-foods/${encodeURIComponent(id)}`, 'PUT', input);
  set({ customFoods: state.customFoods.map((c) => (c.id === id ? res.customFood : c)) });
  return res.customFood;
}
export async function deleteCustomFood(id: string) {
  await api(`/api/custom-foods/${encodeURIComponent(id)}`, 'DELETE');
  set({ customFoods: state.customFoods.filter((c) => c.id !== id) });
}
export async function createRecipe(input: Record<string, unknown>) {
  const res = await api<{ recipe: Recipe }>('/api/recipes', 'POST', input);
  set({ recipes: [res.recipe, ...state.recipes] });
  return res.recipe;
}
export async function updateRecipe(id: string, input: Record<string, unknown>) {
  const res = await api<{ recipe: Recipe }>(`/api/recipes/${encodeURIComponent(id)}`, 'PUT', input);
  set({ recipes: state.recipes.map((r) => (r.id === id ? res.recipe : r)) });
  return res.recipe;
}
export async function deleteRecipe(id: string) {
  await api(`/api/recipes/${encodeURIComponent(id)}`, 'DELETE');
  set({ recipes: state.recipes.filter((r) => r.id !== id) });
}
export async function createSavedMeal(input: Record<string, unknown>) {
  const res = await api<{ savedMeal: SavedMeal }>('/api/saved-meals', 'POST', input);
  set({ savedMeals: [res.savedMeal, ...state.savedMeals] });
  return res.savedMeal;
}
export async function deleteSavedMeal(id: string) {
  await api(`/api/saved-meals/${encodeURIComponent(id)}`, 'DELETE');
  set({ savedMeals: state.savedMeals.filter((m) => m.id !== id) });
}
export async function saveRecovery(entry: Record<string, unknown>) {
  const res = await api<{ recovery: RecoveryLog[] }>('/api/recovery', 'POST', entry);
  set({ recovery: res.recovery });
}

// ---------------------------------------------------------------------------
// Gym Bro social
// ---------------------------------------------------------------------------
export async function searchUsers(q: string): Promise<PersonLite[]> {
  const res = await api<{ users: PersonLite[] }>(`/api/users/search?q=${encodeURIComponent(q)}`);
  return res.users;
}
export async function friendAction(action: string, payload: Record<string, unknown>) {
  await api(`/api/friends/${action}`, 'POST', payload);
  await refreshBootstrap();
}
export async function friendSummary(id: string) {
  return api<{ id: string; shareActivity: boolean; stats: { workouts28d: number; consistencyPct: number; improvementPct: number; coveragePct: number; prsCount: number } | null }>(`/api/friends/${encodeURIComponent(id)}/summary`);
}
export async function fetchLeaderboard(period: 'week' | 'month') {
  return api<{ rows: LeaderRow[]; scoring: string }>(`/api/leaderboard?period=${period}`);
}
export async function createChallenge(input: Record<string, unknown>) {
  const res = await api<{ id: string }>('/api/challenges', 'POST', input);
  await refreshBootstrap();
  return res.id;
}
export async function joinChallenge(id: string) {
  await api(`/api/challenges/${encodeURIComponent(id)}/join`, 'POST', {});
  await refreshBootstrap();
}
export async function fetchChallengeDetail(id: string) {
  return api<{ challenge: Challenge; rankings: ChallengeRankRow[]; scoring: string }>(`/api/challenges/${encodeURIComponent(id)}`);
}
export async function markNotificationsRead(id?: string) {
  await api('/api/notifications/read', 'POST', id ? { id } : {});
  set({ notifications: state.notifications.map((n) => (!id || n.id === id ? { ...n, readAt: new Date().toISOString() } : n)) });
}

// ---------------------------------------------------------------------------
// Subscription, account
// ---------------------------------------------------------------------------
export async function requestCheckout(plan: 'monthly' | 'yearly') {
  return api<{ error: string; code: string; checkout: { plan: string; amountInr: number; currency: string }; activation: string }>('/api/subscription/checkout', 'POST', { plan });
}
export async function planMeal(input: Record<string, unknown>) {
  return api<MealPlanResult>('/api/nutrition/meal-plan', 'POST', input);
}
export function isPro(): boolean {
  return state.entitlement?.plan === 'pro' && state.entitlement?.active !== false;
}
// Server-controlled feature allocation. Entitlement.features is computed on the server for the
// current mode (Open Access, Freemium or Testing) and the account's verified plan.
export function hasFeature(feature: string): boolean {
  const e = state.entitlement;
  if (e?.features && feature in e.features) return !!e.features[feature];
  return e?.plan === 'pro' && e?.active !== false;
}
export async function submitFeedback(input: { category: string; message: string; contact?: string }) {
  return api<{ ok: boolean; id: string }>('/api/feedback', 'POST', input);
}
export async function submitContact(input: { name: string; email: string; message: string }) {
  return api<{ ok: boolean }>('/api/contact', 'POST', input);
}
export async function redeemPromo(code: string) {
  await api('/api/promo/redeem', 'POST', { code });
  await refreshBootstrap();
}
export async function restoreSubscription() {
  const res = await api<{ entitlement: Entitlement; restored: boolean; note: string }>('/api/subscription/restore', 'POST', {});
  await refreshBootstrap();
  return res;
}
export async function trackUsage(feature: string) {
  try { await api('/api/usage', 'POST', { feature }); } catch { /* usage tracking must never block the UI */ }
}
export async function fetchPublicAccess() {
  return api<{ access: AccessInfo; pricing: Pricing }>('/api/access');
}
export async function adminOverview() {
  return api<AdminOverview>('/api/admin/overview');
}
export async function adminUpdateConfig(patch: Record<string, unknown>) {
  return api<{ config: AdminOverview['config']; access: AccessInfo }>('/api/admin/config', 'PUT', patch);
}
export async function adminSimulate(plan: 'free' | 'pro' | 'off', userId?: string) {
  return api<{ ok: boolean; simulation: Record<string, string>; entitlement?: Entitlement }>('/api/admin/simulate', 'POST', { plan, userId });
}
export async function adminCreatePromo(input: { code?: string; days: number; maxUses: number }) {
  return api<{ promo: AdminOverview['promos'][number] }>('/api/admin/promo', 'POST', input);
}
export async function adminUpdatePromo(id: string, active: boolean) {
  return api('/api/admin/promo/' + encodeURIComponent(id), 'PUT', { active });
}
export async function adminGrantPromo(identifier: string, days: number) {
  return api<{ ok: boolean; username: string; until: string }>('/api/admin/promo/grant', 'POST', { identifier, days });
}
export async function adminSetFeedback(id: string, status: 'new' | 'reviewed' | 'closed') {
  return api('/api/admin/feedback/' + encodeURIComponent(id), 'PUT', { status });
}
export async function downloadExport() {
  const data = await api<Record<string, unknown>>('/api/me/export');
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `strive-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
export async function deleteAccount() {
  await api('/api/me', 'DELETE', { confirm: 'DELETE' });
  await signOut();
}

export function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

// Keep the offline queue syncing when connectivity returns.
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { void flushQueue(); });
}
