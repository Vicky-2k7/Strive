// Browser check for the owner-only admin dashboard. Runs headless Chrome against the Vite dev server.
// The dev API must run with OWNER_EMAIL=owner@strive.test (see package.json dev note in README).
// Usage: node scripts/e2e-admin.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const CHROME = process.env.CHROME_PATH || 'C:/Users/vigne/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe';
const PORT = 9343;
const profile = mkdtempSync(join(tmpdir(), 'strive-admin-'));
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
    const text = await evaluate('document.body.innerText.slice(0, 4000)');
    if (typeof text === 'string' && re.test(text)) return true;
    await sleep(250);
  }
  return false;
}
const click = (text) => evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>new RegExp(${JSON.stringify(text)},'i').test(x.textContent||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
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
  const body = { email: 'owner@strive.test', password: 'owner-password-long', name: 'Owner', username: 'striveowner' };
  let r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) r = await fetch('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const me = await r.json();
  await fetch('/api/profile', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Owner', age: 30, gender: 'male', heightCm: 175, weightKg: 75, primaryGoal: 'muscle-gain', daysPerWeek: 4, onboarded: true }) });
  return { status: r.status, isOwner: me?.user?.isOwner };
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
const clicked = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('div')].filter((d) => d.children.length === 2 && /Budget meal planner/.test(d.textContent || '') && /meal_planner/.test(d.textContent || ''));
  const row = rows[rows.length - 1];
  if (!row) return 'norow';
  const btn = [...row.querySelectorAll('button')].find((b) => /^Free$/.test((b.textContent || '').trim()));
  if (!btn) return 'nobtn';
  btn.click(); return 'ok';
})()`);
await sleep(1400);
const afterFree = await evaluate(`(async () => (await (await fetch('/api/access')).json()).access.features.find((f) => f.key === 'meal_planner')?.tier)()`);
check('feature allocation toggle saves to the server', clicked === 'ok' && afterFree === 'free', `clicked=${clicked} tier=${afterFree}`);

const restoreClick = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('div')].filter((d) => d.children.length === 2 && /Budget meal planner/.test(d.textContent || '') && /meal_planner/.test(d.textContent || ''));
  const row = rows[rows.length - 1];
  if (!row) return 'norow';
  const btn = [...row.querySelectorAll('button')].find((b) => /^Pro$/.test((b.textContent || '').trim()));
  if (!btn) return 'nobtn';
  btn.click(); return 'ok';
})()`);
await sleep(1400);
const afterPro = await evaluate(`(async () => (await (await fetch('/api/access')).json()).access.features.find((f) => f.key === 'meal_planner')?.tier)()`);
check('feature allocation restores to Pro', restoreClick === 'ok' && afterPro === 'pro', `clicked=${restoreClick} tier=${afterPro}`);

// Testing mode simulation buttons appear only in Testing mode.
const modeSwitch = await evaluate(`(() => {
  const sel = document.querySelector('select');
  if (!sel) return 'nosel';
  sel.value = 'testing';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  return 'ok';
})()`);
await sleep(300);
const save = await click('Save configuration');
await sleep(1600);
const simText = await bodyText();
check('testing mode exposes account simulation controls', modeSwitch === 'ok' && save === 'ok' && /Simulate Free/i.test(simText) && /Simulate Pro/i.test(simText));

// Return to Open Access Mode and clear simulation.
await evaluate(`(() => { const sel = document.querySelector('select'); if (!sel) return; sel.value = 'open'; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
await sleep(300);
await click('Save configuration');
await sleep(1600);
const restored = await evaluate(`(async () => (await fetch('/api/access')).json())().then(r => r.access.mode)`);
check('mode returns to Open Access after testing', restored === 'open', `mode=${restored}`);

console.log('\nConsole errors/exceptions:', errors.length ? `\n${errors.slice(0, 10).join('\n')}` : 'none');
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
ws.close(); chrome.kill();
process.exit(failed.length ? 1 : 0);
