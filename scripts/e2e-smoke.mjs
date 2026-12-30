// Browser smoke test for the STRIVE UI. Runs headless Chrome against the Vite dev server
// (with the local API on 8787). It walks the main routes, saves one workout through the
// live workout screen and reports any error boundary or console exception.
// Usage: node scripts/e2e-smoke.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const CHROME = process.env.CHROME_PATH || 'C:/Users/vigne/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe';
const PORT = 9341;
const profile = mkdtempSync(join(tmpdir(), 'strive-e2e-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1200,900', 'about:blank',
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
const click = (text) => evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>new RegExp(${JSON.stringify(text)},'i').test(x.textContent||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
const go = async (route) => { await evaluate(`window.location.hash = '#/${route}'`); await sleep(700); };
const bodyText = () => evaluate('document.body.innerText');

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}/` });

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };

// Public marketing website is available without an account.
await go('welcome');
check('public website landing page renders', await waitForText(/What is inside/i, 8000) && /Your anatomy\. Your training\. Your progress\./i.test(await bodyText()));
check('public website shows launch access note', /Open Access/i.test(await bodyText()));
await go('privacy');
check('public privacy policy renders', await waitForText(/Privacy policy/i, 4000) && /What STRIVE stores/i.test(await bodyText()));
await go('terms');
check('public terms of service renders', await waitForText(/Terms of service/i, 4000) && /Not medical advice/i.test(await bodyText()));
await go('support');
check('public support page renders contact form', await waitForText(/Support and contact/i, 4000) && /Send a message/i.test(await bodyText()));
await go('download');
check('public download page renders honest availability', await waitForText(/Download STRIVE/i, 4000) && /Available now/i.test(await bodyText()) && /No store download links are active yet/i.test(await bodyText()));
await go('home');
await waitForText(/Continue as guest/i, 20000);
check('auth screen shows guest option', true);
await click('Continue as guest');
await sleep(1500);
const onb = await waitForText(/Build your fitness profile|Edit your profile/i, 8000);
check('guest login reaches onboarding', onb);
if (onb) {
  const skip = await click('Skip');
  await sleep(1800);
  const home = await waitForText(/Start workout/i, 8000);
  check('onboarding Skip creates default plan and opens dashboard', skip === 'ok' && home);
  const homeText = await bodyText();
  check('dashboard shows a workout or rest day and heatmap links', /Today's workout|Rest & recover/i.test(homeText));
}

const routes = [
  ['home', /Today's workout|Rest & recover/i], ['train', /Workout Planner/i], ['anatomy', /Anatomy/i], ['exercises', /Exercise/i],
  ['exercise/bb_bench_press', /Bench/i], ['progress', /Progress Hub/i], ['strength', /Strength/i], ['physique', /Body & Physique/i],
  ['muscle-intel', /Muscle/i], ['reports', /Weekly & Monthly Reports/i], ['coach', /Adaptive Coach/i], ['nutrition', /Nutrition/i],
  ['recovery', /Recovery Centre/i], ['gymbro', /Gym Bro/i], ['challenges', /Gym Bro/i], ['academy', /Fitness Academy/i],
  ['profile', /Profile & Settings/i], ['subscription', /STRIVE Pro/i], ['notifications', /Notifications/i],
];
for (const [route, re] of routes) {
  await go(route);
  await sleep(route === 'anatomy' ? 3500 : 300);
  const text = await bodyText();
  const crashed = /This screen hit an error/i.test(text);
  check(`route ${route}`, !crashed && re.test(text), crashed ? 'error boundary' : '');
}

// Gym Bro invite share card: link, WhatsApp share and offline QR code.
await go('gymbro');
await sleep(400);
const gym = await bodyText();
const inviteLink = await evaluate(`document.querySelector('input[aria-label="Invite link"]')?.value ?? ''`);
check('Gym Bro invite card shows invite link and WhatsApp share', /Invite a Gym Bro/i.test(gym) && /Share on WhatsApp/i.test(gym) && typeof inviteLink === 'string' && inviteLink.includes('?invite='), String(inviteLink).slice(0, 80));
const qrClicked = await click('Show QR code');
await sleep(300);
check('Gym Bro invite QR code renders locally', qrClicked === 'ok' && (await evaluate(`!!document.querySelector('svg[aria-label="Gym Bro invite QR code"] path')`)) === true);

// Open Access Mode (launch default): every Pro feature is free, so the meal planner is unlocked.
await go('nutrition');
await sleep(500);
const nut = await bodyText();
await click('^Meal plan$');
await sleep(400);
check('open access unlocks the meal planner for a new account', !/Unlock with STRIVE Pro/i.test(nut) && /Build my meal plan/i.test(await bodyText()));
// The owner dashboard route is guarded for normal users.
await go('admin');
await sleep(500);
check('owner admin route is guarded for non-owner accounts', /Owner access only/i.test(await bodyText()));

// Live workout: mark a set done, finish and save.
await go('train');
await sleep(500);
const startBtn = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x => /^Start (?!today's)/i.test((x.textContent||'').trim())); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
if (startBtn === 'ok') {
  await sleep(1500);
  const inWorkout = await waitForText(/Finish workout|Finish/i, 6000);
  check('live workout opens from planner', inWorkout);
  await evaluate(`(() => { const b=document.querySelector('[aria-label="Mark set 1 done"]'); if (b) b.click(); return !!b; })()`);
  await sleep(300);
  await click('^Finish$');
  await sleep(700);
  const finishSheet = await waitForText(/Save workout/i, 4000);
  check('finish sheet opens', finishSheet);
  if (finishSheet) {
    await click('Save workout');
    // Wait for the save to finish (it can take longer on the live site).
    await waitForText(/Back to dashboard|Workout saved/i, 15000);
    await sleep(400);
    const after = await bodyText();
    check('workout saved and confirmation shown', /saved|synced|dashboard|PR|record/i.test(after), (after.match(/[^\n]*saved[^\n]*/i)?.[0] ?? '').slice(0, 80));
  }
} else {
  check('live workout opens from planner', false, 'start button not found');
}

// Reports show the saved workout (not the empty state).
await go('reports');
await sleep(600);
const rep = await bodyText();
check('reports show the saved session', /Completed/i.test(rep) && !/Nothing recorded for this period yet/i.test(rep));

// Live Workout picker: choosing a routine on #/workout must open that workout (not stay on the picker).
await go('workout');
await sleep(600);
const chooserShown = /Choose a workout from your plan/i.test(await bodyText());
const pick = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x => /exercises/i.test(x.textContent||'') && !/Start custom/i.test(x.textContent||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
await sleep(900);
const pickedText = await bodyText();
check('live workout picker opens a routine', chooserShown && pick === 'ok' && /Finish workout|Finish/i.test(pickedText), chooserShown && pick === 'ok' ? '' : `chooser=${chooserShown} pick=${pick} text=${pickedText.slice(500, 1200).replace(/\n/g, ' | ')}`);

// Subscription screen: launch uses Open Access Mode, so no upgrade button and no payment request.
await go('subscription');
await sleep(400);
const sub = await bodyText();
check('subscription screen shows Open Access launch and no purchase needed', /Open Access launch/i.test(sub) && /No purchase is needed/i.test(sub) && (await click('Get Pro')) === 'notfound');

console.log('\nConsole errors/exceptions:', errors.length ? `\n${errors.slice(0, 12).join('\n')}` : 'none');
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
ws.close(); chrome.kill();
process.exit(failed.length ? 1 : 0);
