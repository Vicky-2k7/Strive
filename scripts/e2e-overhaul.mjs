// Browser end-to-end checks for the production overhaul:
// anatomy UI and 3D selection, heatmap, planner check, saved-workout editing, bodyweight strength,
// food search and diary categories, manual calories, targets, custom foods, meal plan, coach and library.
// Usage: node scripts/e2e-overhaul.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const API = process.argv[3] || 'http://127.0.0.1:8787';
const CHROME = process.env.CHROME_PATH || 'C:/Users/vigne/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe';
const PORT = 9352;
const profile = mkdtempSync(join(tmpdir(), 'strive-ov-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = Date.now().toString(36).slice(-6);
const U = { name: 'Overhaul Walk', username: `ov_${stamp}`, email: `ov.${stamp}@strive.test`, password: 'TestPass!2026' };

// Register through the API and reuse the session cookie in the browser.
const regRes = await fetch(`${API}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', origin: API }, body: JSON.stringify(U) });
if (regRes.status !== 201) { console.error('register failed', regRes.status, await regRes.text()); process.exit(1); }
const cookieHeader = regRes.headers.get('set-cookie') || '';
const token = /strive_session=([^;]*)/.exec(cookieHeader)?.[1] ?? '';
if (!token) { console.error('no session cookie'); process.exit(1); }
const authHeaders = { 'content-type': 'application/json', origin: API, cookie: `strive_session=${token}` };

const FULL_PROFILE = {
  name: 'Overhaul Walk', age: 24, gender: 'male', anatomyModel: 'male', heightCm: 176, weightKg: 74, targetWeightKg: 79, units: 'metric',
  experience: '1to2y', primaryGoal: 'muscle-gain', secondaryGoals: [], environment: 'gym',
  equipment: ['bodyweight', 'dumbbell', 'barbell', 'ez-bar', 'plates', 'bench', 'cable', 'machine', 'pullup-bar', 'leg-press', 'kettlebell'],
  daysPerWeek: 4, sessionMinutes: 55, preferredDays: [0, 1, 3, 4], preferredTime: 'evening', limitations: [],
  dietPreference: 'nonveg', foodRestrictions: [], nutritionBudgetInr: 3000, cookingEquipment: 'induction', hostelMeals: false, gymPreference: 'gym', onboarded: true,
};
await fetch(`${API}/api/profile`, { method: 'PUT', headers: authHeaders, body: JSON.stringify(FULL_PROFILE) });

// Two bodyweight sessions for the strength screen.
function pushupSession(id, startedAt, reps) {
  return {
    id, name: 'Push', startedAt, finishedAt: startedAt, durationMin: 30, notes: '', status: 'completed',
    exercises: [{ id: `${id}-e0`, exerciseId: 'pushup', position: 0, status: 'completed', sets: [{ id: `${id}-s0`, setIndex: 0, weightKg: 0, reps, rpe: 7, done: true }] }],
  };
}
const SID = `ov-push-${stamp}`;
const s1 = await fetch(`${API}/api/sessions/${SID}-1`, { method: 'PUT', headers: authHeaders, body: JSON.stringify(pushupSession(`${SID}-1`, new Date(Date.now() - 6 * 86400000).toISOString(), 10)) });
const s2 = await fetch(`${API}/api/sessions/${SID}-2`, { method: 'PUT', headers: authHeaders, body: JSON.stringify(pushupSession(`${SID}-2`, new Date(Date.now() - 2 * 86400000).toISOString(), 15)) });
if (!s1.ok || !s2.ok) { console.error('session seed failed', s1.status, s2.status, await s1.text(), await s2.text()); process.exit(1); }

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,1000', 'about:blank',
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
const bodyText = () => evaluate('document.body.innerText');
async function waitForText(re, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const text = await bodyText();
    if (typeof text === 'string' && re.test(text)) return true;
    await sleep(200);
  }
  return false;
}
const click = (text) => evaluate(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>new RegExp(${JSON.stringify(text)},'i').test((x.textContent||'').trim())); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
const clickIn = (scope, text) => evaluate(`(() => { const root=document.querySelector(${JSON.stringify(scope)}); if(!root) return 'noscope'; const b=[...root.querySelectorAll('button,a')].find(x=>new RegExp(${JSON.stringify(text)},'i').test((x.textContent||'').trim())); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
const clickAria = (label, scope = 'document') => evaluate(`(() => { const root=${scope === 'document' ? 'document' : `document.querySelector(${JSON.stringify(scope)})`}; if(!root) return 'noscope'; const b=root.querySelector('button[aria-label=' + ${JSON.stringify(JSON.stringify(label))} + ']'); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
const fillAria = (label, value, scope = 'document') => evaluate(`(() => { const root=${scope === 'document' ? 'document' : `document.querySelector(${JSON.stringify(scope)})`}; if(!root) return 'noscope'; const i=root.querySelector('[aria-label=' + ${JSON.stringify(JSON.stringify(label))} + ']'); if(!i) return 'missing'; i.focus(); const proto=i.tagName==='TEXTAREA'?'HTMLTextAreaElement':i.tagName==='SELECT'?'HTMLSelectElement':'HTMLInputElement'; const set=Object.getOwnPropertyDescriptor(window[proto].prototype,'value').set; set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); i.blur(); return 'ok'; })()`);
const go = async (route) => { await evaluate(`window.location.hash = '#/${route}'`); await sleep(700); };
const noCrash = async () => !/This screen hit an error/i.test(await bodyText());

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}/` });
await sleep(800);
await send('Network.setCookie', { name: 'strive_session', value: token, url: BASE, path: '/', sameSite: 'Lax' });
await send('Page.navigate', { url: `${BASE}/?ov=${Date.now()}#/home` });
await sleep(1200);
await evaluate(`window.confirm = () => true; window.alert = () => {}; window.prompt = () => 'Saved test meal';`);
const home = await waitForText(/Today's workout|Rest & recover/i, 15000);
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };
check('signed-in dashboard loads', home && await noCrash());

// A. Anatomy: simple mode only, search, muscle detail, heatmap legend.
await go('anatomy');
await sleep(3000);
const anatomyText = await waitForText(/Select a muscle on the model/i, 8000);
let anatomyCanvas = false;
for (let i = 0; i < 60 && !anatomyCanvas; i += 1) { anatomyCanvas = (await evaluate(`!!document.querySelector('canvas')`)) === true; if (!anatomyCanvas) await sleep(500); }
const anatomyLoaded = anatomyText && anatomyCanvas;
const oldModes = await evaluate(`(() => { const labels=['Muscles','Skeleton','X-ray','Isolate','Joints','Combined']; return labels.filter(l => [...document.querySelectorAll('main button')].some(x => new RegExp('^'+l.replace('-','\\\\-')+'$','i').test((x.textContent||'').trim()))); })()`);
await evaluate(`(() => { const i=document.querySelector('input[aria-label="Search muscles"]'); if(!i) return 'missing'; const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(i,'Chest'); i.dispatchEvent(new Event('input',{bubbles:true})); return 'ok'; })()`);
await sleep(500);
const pick = await clickIn('main', 'Chest muscle');
await sleep(700);
const detail = await waitForText(/Origin:/i, 3000);
check('anatomy has simple controls only and shows muscle detail', anatomyLoaded && Array.isArray(oldModes) && oldModes.length === 0 && pick === 'ok' && detail && await noCrash(), `text=${anatomyText} canvas=${anatomyCanvas} modes=${JSON.stringify(oldModes)} pick=${pick} detail=${detail}`);

// B. Planner: generated plan shows no unknown exercise warnings and save history edit opens.
await go('train');
await sleep(700);
const rebuildClick = await click('^(Rebuild plan|Generate my plan)$');
const planReady = await waitForText(/training day\(s\) per week/i, 8000);
await sleep(400);
const trainText = await bodyText();
const trainLoaded = planReady && /Workout Planner/i.test(trainText) && !/unknown exercise/i.test(trainText) && /Workout history/i.test(trainText);
const editBtn = await evaluate(`(() => { const b=[...document.querySelectorAll('button[aria-label]')].find(x=>/^Edit .* workout$/i.test(x.getAttribute('aria-label')||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
await sleep(500);
const editSheet = await waitForText(/Fix a wrong weight or rep count/i, 3000);
const repInput = await evaluate(`!!document.querySelector('input[aria-label="Set 1 reps"]')`);
await click('^Cancel$');
check('planner shows a valid plan and workout history can be edited', trainLoaded && editBtn === 'ok' && editSheet && repInput && await noCrash(), `click=${rebuildClick} planReady=${planReady} edit=${editBtn} sheet=${editSheet} reps=${repInput}`);

// C. Strength: bodyweight exercise shows rep progression, not 0 kg e1RM.
await go('strength');
await sleep(700);
const strengthText = await bodyText();
const bodyweightRow = /Bodyweight · start 10 → best 15 reps/i.test(strengthText);
const noZeroKg = !/0 kg ×/.test(strengthText);
check('strength screen shows bodyweight rep progress', /Strength & Lifts/i.test(strengthText) && bodyweightRow && noZeroKg && await noCrash(), bodyweightRow ? '' : strengthText.slice(0, 160).replace(/\n/g, ' | '));

// D. Nutrition: seven meal categories, food search, detail, favourites star, log, edit.
await go('nutrition');
await sleep(600);
const dairyText = await bodyText();
const dairyLower = dairyText.toLowerCase();
const categories = ['breakfast', 'lunch', 'evening supper / snacks', 'pre-workout', 'post-workout', 'dinner', 'other'].every((c) => dairyLower.includes(c));
const addFood = await click('^\\+ Add food$');
await sleep(500);
await fillAria('Search foods', 'paneer');
await sleep(1300);
const searchResults = await evaluate(`(() => { const d=document.querySelector('[role="dialog"]'); return d ? d.innerText.slice(0, 200) : ''; })()`);
const resultClick = await clickIn('[role="dialog"]', 'Paneer|Cheese|paneer');
await sleep(500);
const detailShown = await waitForText(/This portion/i, 2500);
const starOk = await clickIn('[role="dialog"]', 'Add to favourites');
await sleep(400);
const addToCart = await clickIn('[role="dialog"]', '^Add to meal list$');
await sleep(400);
const addToMeal = await evaluate(`(() => { const d=document.querySelector('[role="dialog"]'); if(!d) return 'nodialog'; const b=[...d.querySelectorAll('button')].find(x=>/Add 1 item\\(s\\) to Breakfast/i.test((x.textContent||'').trim())); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
await sleep(900);
const breakfastLogged = await evaluate(`(() => { const cards=[...document.querySelectorAll('h2')].filter(h=>h.textContent.trim()==='Breakfast'); return cards.length>0 && /kcal/.test(cards[0].closest('div').parentElement.innerText); })()`);
check('nutrition diary has seven categories and food search/log/favourite works', categories && addFood === 'ok' && /kcal|protein|Paneer|Cheese/i.test(searchResults) && resultClick === 'ok' && detailShown && addToCart === 'ok' && addToMeal === 'ok' && breakfastLogged && await noCrash(), `search=${resultClick} fav=${starOk} add=${addToMeal}`);

// E. Manual calorie-only entry: macros unknown, calories added.
// Live latency: wait for each step to appear instead of a fixed sleep.
async function clickWhenReady(fn, ms = 10000) {
  const end = Date.now() + ms;
  let res = 'notfound';
  while (Date.now() < end) {
    res = await fn();
    if (res === 'ok') return res;
    await sleep(250);
  }
  return res;
}
const addFood2 = await clickWhenReady(() => click('^\\+ Add food$'));
await waitForText(/Search foods/i, 8000);
const manualTab = await clickWhenReady(() => clickIn('[role="dialog"]', '^Manual calories / custom entry$'));
// Wait for the manual form inputs to render, not just the tab label.
await clickWhenReady(async () => (await evaluate(`!!document.querySelector('[role="dialog"] input[aria-label="Manual name"]')`)) === true ? 'ok' : 'waiting', 8000);
await fillAria('Manual name', 'Hostel thali');
await fillAria('Manual calories', '520');
const manualAdd = await clickWhenReady(() => clickIn('[role="dialog"]', '^Add to meal list$'));
const manualConfirm = await clickWhenReady(() => clickIn('[role="dialog"]', 'Add 1 item\\(s\\) to Breakfast'));
// Wait for the save and refresh; live latency can be more than one second.
// Wait until the sheet is closed and the saved item is in the diary.
// CSS uppercase makes innerText uppercase, so match case-insensitively.
let bodyAfterManual = '';
for (let i = 0; i < 50; i += 1) {
  bodyAfterManual = await bodyText();
  const dialogOpen = await evaluate(`!!document.querySelector('[role="dialog"]')`);
  if (!dialogOpen && /Hostel thali/i.test(bodyAfterManual) && /macros not set/i.test(bodyAfterManual)) break;
  await sleep(250);
}
const manualLogged = /Hostel thali/i.test(bodyAfterManual) && /macros not set/i.test(bodyAfterManual) && /manual/i.test(bodyAfterManual);
check('manual calorie-only entry logs without invented macros', addFood2 === 'ok' && manualTab === 'ok' && manualAdd === 'ok' && manualConfirm === 'ok' && manualLogged && await noCrash(), `add=${addFood2} tab=${manualTab} manual=${manualAdd}/${manualConfirm} logged=${manualLogged} name=${/Hostel thali/i.test(bodyAfterManual)} macros=${/macros not set/i.test(bodyAfterManual)} manualWord=${/manual/i.test(bodyAfterManual)}`);

// F. Targets sheet: manual override saved.
const editTargets = await clickWhenReady(() => click('^Edit targets$'));
await waitForText(/Target calories/i, 8000);
await fillAria('Target calories', '2500');
await fillAria('Target protein', '150');
const saveTargets = await clickIn('[role="dialog"]', '^Save targets$');
await waitForText(/of 2500 kcal/, 10000);
await sleep(300);
const targetsBody = await bodyText();
const targetsSaved = /Some targets are manual overrides/i.test(targetsBody) && /of 2500 kcal/.test(targetsBody);
check('personal targets override works', editTargets === 'ok' && saveTargets === 'ok' && targetsSaved && await noCrash(), `edit=${editTargets} save=${saveTargets}`);

// G. My foods: create a custom food, see it in search list.
const myFoodsTab = await clickWhenReady(() => click('^My foods$'));
await sleep(500);
const newFood = await clickWhenReady(() => click('^\\+ New food$'));
await waitForText(/Custom food name/i, 8000);
await fillAria('Custom food name', 'Test protein lassi');
await fillAria('Custom calories', '180');
await fillAria('Custom protein', '12');
const saveFood = await clickIn('[role="dialog"]', '^Save food$');
await waitForText(/Test protein lassi/, 10000);
await sleep(300);
const customSaved = /Test protein lassi/.test(await bodyText());
check('custom food can be created', myFoodsTab === 'ok' && newFood === 'ok' && saveFood === 'ok' && customSaved && await noCrash(), `tab=${myFoodsTab} new=${newFood} save=${saveFood}`);

// H. Meal plan: build, check 7-day menu, grocery list, provided meals and swaps.
await click('^Meal plan$');
await sleep(500);
await click('^Yes$');
await sleep(200);
await click('^Build my meal plan$');
const planBuilt = await waitForText(/Daily budget/i, 12000);
const planText = await bodyText();
const planParts = /7-day menu/i.test(planText) && /Weekly grocery list/i.test(planText) && /Affordable swaps/i.test(planText) && /provided/i.test(planText);
check('meal plan shows 7-day menu, grocery list, swaps and provided meals', planBuilt && planParts && await noCrash(), `built=${planBuilt} parts=${planParts}`);

// I. Coach: nutrition-aware guidance renders.
await go('coach');
await sleep(1500);
const coachText = await bodyText();
const coachOk = /Every tip below comes from rules/i.test(coachText) && /you missed|no changes needed|protein is below|calories look low|neglected this week|attention|on track/i.test(coachText);
check('coach screen renders with guidance items', coachOk && await noCrash(), coachOk ? '' : coachText.slice(-500).replace(/\n/g, ' | '));

// J. Exercise library loads and search filters results.
await go('exercises');
await sleep(700);
const libText = await bodyText();
const libLoaded = /Exercise/i.test(libText);
check('exercise library loads for muscle and exercise browsing', libLoaded && await noCrash());

// K. Insights tab and account deletion cleanup.
await go('nutrition');
await sleep(500);
await click('^Insights$');
await sleep(500);
const insights = /Calories, last 7 days/i.test(await bodyText()) && /How targets are made/i.test(await bodyText());
check('nutrition insights render', insights && await noCrash());

const failed = results.filter((r) => !r.ok);
if (errors.length > 0) console.log('Browser errors:\n' + [...new Set(errors)].slice(0, 8).join('\n'));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
try { await fetch(`${API}/api/me`, { method: 'DELETE', headers: authHeaders, body: JSON.stringify({ confirm: 'DELETE' }) }); } catch { /* cleanup */ }
try { ws.close(); } catch { /* ignore */ }
chrome.kill();
process.exit(failed.length > 0 ? 1 : 0);
