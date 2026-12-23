import { useSyncExternalStore } from 'react';
import type { AppState, Profile } from '../types';

const KEY = 'strive-state-v1';

export const ALL_EQUIPMENT = [
  'bodyweight', 'dumbbell', 'barbell', 'ez-bar', 'plates', 'bench', 'cable', 'machine', 'smith', 'leg-press', 'band', 'pullup-bar', 'kettlebell',
] as const;

export function guestProfile(name = 'Guest'): Profile {
  return {
    name,
    age: undefined,
    gender: undefined,
    anatomyModel: 'male',
    heightCm: undefined,
    weightKg: undefined,
    units: 'metric',
    experience: 'never',
    primaryGoal: 'muscle-gain',
    secondaryGoals: [],
    environment: 'commercial-gym',
    equipment: [...ALL_EQUIPMENT],
    daysPerWeek: 6,
    sessionMinutes: 45,
    preferredTime: 'evening',
    cardioPreference: 'walking',
    limitations: [],
    skipFrequency: 'sometimes',
    skipCauses: [],
    motivationStyle: 'firm',
    preferredSplit: 'auto',
  };
}

export function emptyProfile(): Profile {
  return {
    ...guestProfile(''),
    daysPerWeek: 3,
    equipment: ['bodyweight'],
    environment: 'commercial-gym',
    preferredSplit: 'auto',
  };
}

function defaultState(): AppState {
  return {
    version: 1,
    user: null,
    profile: null,
    onboardStep: 0,
    onboardDone: false,
    program: null,
    activeSession: null,
    history: [],
    cardio: [],
    measurements: [],
    checkins: [],
    skips: [],
    customWorkouts: [],
    savedExercises: [],
    accounts: [],
    selectedDayId: null,
    settings: { depth: 'beginner', reminderTime: null, quietHours: true, pro: false },
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return { ...defaultState(), ...parsed, settings: { ...defaultState().settings, ...(parsed.settings ?? {}) } };
  } catch {
    return defaultState();
  }
}

let state: AppState = load();
const listeners = new Set<() => void>();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage may be full or blocked; keep the in-memory state
  }
}

export function getState(): AppState {
  return state;
}

export function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  save();
  listeners.forEach((l) => l());
}

export function resetAll() {
  state = defaultState();
  save();
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useApp(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

// ---------------------------------------------------------------------------
// Local account handling.
// NOTE: accounts are stored only in this browser (localStorage). This is not a
// cloud backend. Passwords are salted and hashed with SHA-256 before storage.
// ---------------------------------------------------------------------------
function toHex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  try {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return toHex(digest);
  } catch {
    // crypto.subtle is unavailable in some non-secure contexts; use the fallback below.
  }
  // Fallback for non-secure contexts: simple FNV-style hash (still not plaintext).
  let h = 2166136261;
  for (const b of data) {
    h ^= b;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0').repeat(8).slice(0, 64);
}

function randomSalt() {
  const arr = new Uint8Array(16);
  try {
    crypto.getRandomValues(arr);
  } catch {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function registerAccount(email: string, password: string, name: string): Promise<{ ok: boolean; error?: string }> {
  email = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Enter a valid email address.' };
  if (password.length < 8) return { ok: false, error: 'Use at least 8 characters for your password.' };
  if (!name.trim()) return { ok: false, error: 'Enter your name.' };
  const s = getState();
  if (s.accounts.some((a) => a.email === email)) return { ok: false, error: 'An account with this email already exists on this device.' };
  const salt = randomSalt();
  const passHash = await hashPassword(password, salt);
  setState({
    accounts: [...s.accounts, { email, name: name.trim(), passHash, salt }],
    user: { name: name.trim(), email, kind: 'account' },
  });
  return { ok: true };
}

export async function loginAccount(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  email = email.trim().toLowerCase();
  const acc = getState().accounts.find((a) => a.email === email);
  if (!acc) return { ok: false, error: 'No account found for this email on this device.' };
  const h = await hashPassword(password, acc.salt);
  if (h !== acc.passHash) return { ok: false, error: 'Wrong password. Try again.' };
  setState({ user: { name: acc.name, email: acc.email, kind: 'account' } });
  return { ok: true };
}

export function signOut() {
  const s = getState();
  setState({ user: null, profile: null, onboardDone: false, onboardStep: 0, program: null, activeSession: null });
  void s;
}

export async function deleteAccount() {
  // Remove the account record and all local data for this user.
  const s = getState();
  const email = s.user?.email;
  setState({
    accounts: s.accounts.filter((a) => a.email !== email),
  });
  resetAll();
}

export function exportData(): string {
  return JSON.stringify(getState(), null, 2);
}

export function importData(json: string): { ok: boolean; error?: string } {
  try {
    const parsed = JSON.parse(json) as Partial<AppState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.version) return { ok: false, error: 'This file is not a STRIVE export.' };
    setState({ ...defaultState(), ...parsed });
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not read this file. Check that it is valid JSON.' };
  }
}

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
