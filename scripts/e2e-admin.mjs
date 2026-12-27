// Browser check for the owner-only admin dashboard. Runs headless Chrome against the Vite dev server or a live URL.
// The API must list the owner email in OWNER_EMAIL or OWNER_EMAILS.
// Defaults to the local dev owner (owner@strive.test). Override with E2E_OWNER_EMAIL, E2E_OWNER_PASSWORD,
// E2E_OWNER_NAME and E2E_OWNER_USERNAME for a live owner account.
// Usage: node scripts/e2e-admin.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const CHROME = process.env.CHROME_PATH || 'C:/Users/vigne/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe';
const PORT = 9343;
const profile = mkdtempSync(join(tmpdir(), 'strive-admin-'));
const OWNER_EMAIL = process.env.E2E_OWNER_EMAIL || 'owner@strive.test';
const OWNER_PASSWORD = process.env.E2E_OWNER_PASSWORD || 'owner-password-long';
const OWNER_NAME = process.env.E2E_OWNER_NAME || 'Owner';
const OWNER_USERNAME = process.env.E2E_OWNER_USERNAME || 'striveowner';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1200,1000', 'about:blank',
], { stdio: 'ignore' });

async function getTarget() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* retry */ }
    await sleep(250);
  }
  throw new Error('no devtools target');
}

const ws = new WebSocket(await getTarget());
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(`EXCEPTION: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 200)}`);
};
function send(method, params = {}) {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise((resolve) => pending.set(mid, resolve));
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) return `ERR ${res.result.exceptionDetails.exception?.description ?? res.result.exceptionDetails.text}`;
  return res.result?.result?.value;
}
async function waitForText(re, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const text = await evaluate('document.body.innerText');
    if (typeof text === 'string' && re.test(text)) return true;
    await sleep(250);
  }
  return false;
}
const click = (text) => evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>new RegExp(${JSON.stringify(text)},'i').test(x.textContent||'')); if(!b) return 'notfound'; if(b.disabled) return 'disabled'; b.click(); return 'ok'; })()`);
const go = async (route) => { await evaluate(`window.location.hash = '#/${route}'`); await sleep(700); };
const bodyText = () => evaluate('document.body.innerText');

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}/` });
await sleep(1500);

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };

// Sign in as the configured owner account (register once if it does not exist).
const login = await evaluate(`(async () => {
  const body = { email: ${JSON.stringify(OWNER_EMAIL)}, password: ${JSON.stringify(OWNER_PASSWORD)}, name: ${JSON.stringify(OWNER_NAME)}, username: ${JSON.stringify(OWNER_USERNAME)} };
  let r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) r = await fetch('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const me = await r.json();
  await fetch('/api/profile', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: ${JSON.stringify(OWNER_NAME)}, age: 30, gender: 'male', heightCm: 175, weightKg: 75, primaryGoal: 'muscle-gain', daysPerWeek: 4, onboarded: true }) });
  return { status: r.status, isOwner: me?.user?.isOwner, email: me?.user?.email, name: me?.user?.name };
})()`);
check('owner account signs in with isOwner=true', login?.isOwner === true, JSON.stringify(login));

// Full page load so the app reads the new session cookie and starts at #/admin.
await send('Page.navigate', { url: `${BASE}/?owner=1#/admin` });
await sleep(2200);
const loaded = await waitForText(/Access mode and monetization/i, 10000);
check('owner admin dashboard loads', loaded && /Owner Admin/i.test(await bodyText()));
const text = await bodyText();
check('dashboard shows stats, access modes and feature allocation', /Open Access/i.test(text) && /Feature allocation/i.test(text) && /Budget meal planner/i.test(text) && /Accounts/i.test(text));
check('dashboard shows promo, feedback, usage and AI cost sections', /Promotional access codes/i.test(text) && /User feedback and messages/i.test(text) && /Feature usage/i.test(text) && /AI operating cost/i.test(text));

// Change one feature allocation from the UI, confirm the server value, then restore it.
const waitFor = async (fn, ms = 9000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(250);
  }
  return false;
};
const featureTier = () => evaluate(`(async () => (await (await fetch('/api/access')).json()).access.features.find((f) => f.key === 'meal_planner')?.tier)()`);
const clickTier = async (label) => {
  // The dashboard disables its buttons while a save is in flight; wait for the enabled button first.
  await waitFor(() => evaluate(`(() => {
    const rows = [...document.querySelectorAll('div')].filter((d) => d.children.length === 2 && /Budget meal planner/.test(d.textContent || '') && /meal_planner/.test(d.textContent || ''));
    const row = rows[rows.length - 1];
    if (!row) return false;
    const btn = [...row.querySelectorAll('button')].find((b) => new RegExp('^' + ${JSON.stringify(label)} + '$').test((b.textContent || '').trim()));
    return !!btn && !btn.disabled;
  })()`));
  return evaluate(`(() => {
  const rows = [...document.querySelectorAll('div')].filter((d) => d.children.length === 2 && /Budget meal planner/.test(d.textContent || '') && /meal_planner/.test(d.textContent || ''));
  const row = rows[rows.length - 1];
  if (!row) return 'norow';
  const btn = [...row.querySelectorAll('button')].find((b) => new RegExp('^' + ${JSON.stringify(label)} + '$').test((b.textContent || '').trim()));
  if (!btn) return 'nobtn';
  if (btn.disabled) return 'disabled';
  btn.click(); return 'ok';
})()`);
};
const clicked = await clickTier('Free');
const freeOk = await waitFor(async () => (await featureTier()) === 'free');
const afterFree = await featureTier();
check('feature allocation toggle saves to the server', clicked === 'ok' && freeOk && afterFree === 'free', `clicked=${clicked} tier=${afterFree}`);

const restoreClick = await clickTier('Pro');
const proOk = await waitFor(async () => (await featureTier()) === 'pro');
const afterPro = await featureTier();
check('feature allocation restores to Pro', restoreClick === 'ok' && proOk && afterPro === 'pro', `clicked=${restoreClick} tier=${afterPro}`);

// Testing mode simulation buttons appear only in Testing mode.
// Wait for the previous save to finish (Save configuration is enabled again) before changing the mode.
await waitFor(() => evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(x => /Save configuration/i.test(x.textContent || '')); return !!b && !b.disabled; })()`));
const modeSwitch = await evaluate(`(() => {
  const sel = document.querySelector('select');
  if (!sel) return 'nosel';
  sel.value = 'testing';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  return 'ok';
})()`);
await sleep(300);
const save = await click('Save configuration');
// Wait for the testing card (unique "Stop simulation" button), not the mode dropdown text.
const simShown = await waitForText(/Stop simulation/i, 12000);
const simText = await bodyText();
check('testing mode exposes account simulation controls', modeSwitch === 'ok' && save === 'ok' && simShown && /Simulate Free/i.test(simText) && /Simulate Pro/i.test(simText), `switch=${modeSwitch} save=${save} shown=${simShown}`);

// Return to Open Access Mode and clear simulation.
await waitFor(() => evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(x => /Save configuration/i.test(x.textContent || '')); return !!b && !b.disabled; })()`));
await evaluate(`(() => { const sel = document.querySelector('select'); if (!sel) return; sel.value = 'open'; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
await sleep(300);
const saveOpen = await click('Save configuration');
const openOk = await waitFor(async () => (await evaluate(`(async () => (await (await fetch('/api/access')).json()).access.mode)()`)) === 'open');
const restored = await evaluate(`(async () => (await (await fetch('/api/access')).json()).access.mode)()`);
check('mode returns to Open Access after testing', saveOpen === 'ok' && openOk && restored === 'open', `mode=${restored}`);

console.log('\nConsole errors/exceptions:', errors.length ? `\n${errors.slice(0, 10).join('\n')}` : 'none');
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
ws.close(); chrome.kill();
process.exit(failed.length ? 1 : 0);
