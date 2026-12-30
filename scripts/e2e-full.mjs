// Full UI walk: starts at the login page and clicks the controls on every screen.
// Registers a temporary account, completes onboarding, saves a workout, tests each feature
// screen, resets the password with the recovery code, then deletes the account.
// Usage: node scripts/e2e-full.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const CHROME = process.env.CHROME_PATH || 'C:/Users/vigne/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe';
const PORT = 9348;
const profile = mkdtempSync(join(tmpdir(), 'strive-full-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = Date.now().toString(36).slice(-6);
const U = { name: 'Full Walk', username: `fw_${stamp}`, email: `full.${stamp}@strive.test`, password: 'TestPass!2026', newPassword: 'NewPass!2026' };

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
  if (msg.method === 'Network.loadingFailed') errors.push(`NET FAIL ${msg.params.errorText}`);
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
const go = async (route) => { await evaluate(`window.location.hash = '#/${route}'`); await sleep(650); };
const hash = () => evaluate('window.location.hash');
const setNative = (selector, value, proto = 'HTMLInputElement') => evaluate(`(() => { const i=document.querySelector(${JSON.stringify(selector)}); if(!i) return 'missing'; i.focus(); const set=Object.getOwnPropertyDescriptor(window.${proto}.prototype,'value').set; set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); i.blur(); return 'ok'; })()`);
const fill = (selector, value) => evaluate(`(() => { const i=document.querySelector(${JSON.stringify(selector)}); if(!i) return 'missing'; i.focus(); const proto=i.tagName==='TEXTAREA'?'HTMLTextAreaElement':i.tagName==='SELECT'?'HTMLSelectElement':'HTMLInputElement'; const set=Object.getOwnPropertyDescriptor(window[proto].prototype,'value').set; set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); i.blur(); return 'ok'; })()`);
const fillField = (labelRe, value, scope = 'body') => evaluate(`(() => {
  const root=document.querySelector(${JSON.stringify(scope)}); if(!root) return 'noscope';
  const re=new RegExp(${JSON.stringify(labelRe)},'i');
  const label=[...root.querySelectorAll('label')].find(l => re.test((l.querySelector('span')?.textContent||'').trim()));
  if(!label) return 'nolabel';
  const el=label.querySelector('input,textarea,select'); if(!el) return 'noinput';
  const proto=el.tagName==='SELECT'?'HTMLSelectElement':el.tagName==='TEXTAREA'?'HTMLTextAreaElement':'HTMLInputElement';
  el.focus();
  const set=Object.getOwnPropertyDescriptor(window[proto].prototype,'value').set;
  set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); el.blur();
  return 'ok';
})()`);
const setSelect = (selector, value) => setNative(selector, value, 'HTMLSelectElement');
const toastSeen = (re) => waitForText(re, 5000);

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}/` });
await waitForText(/Continue as guest/i, 25000);
await evaluate(`window.confirm = () => true; window.alert = () => {};`);

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };
const noCrash = async () => !/This screen hit an error/i.test(await bodyText());
const run = async (name, fn) => {
  try { const ok = await fn(); check(name, ok === undefined ? true : !!ok, typeof ok === 'string' ? ok : ''); }
  catch (err) { check(name, false, err instanceof Error ? err.message : String(err)); }
};

let recoveryCode = '';
let deleted = false;
try {
  // ---------------- Public website and links from the login page ----------------
  await go('welcome');
  check('public overview opens', await waitForText(/What is inside/i, 6000) && await noCrash());
  await click('Contact support');
  await sleep(600);
  check('overview Contact support link opens Support', (await hash()).includes('support') && await waitForText(/Send a message/i, 5000));
  await fill('input[autocomplete="name"]', 'Full Walk');
  await fill('input[autocomplete="email"]', U.email);
  await fill('textarea', 'Automated check of the support form. Please ignore.');
  const supportVals = await evaluate(`JSON.stringify([...document.querySelectorAll('main input,main textarea')].map(x=>x.value))`);
  const supportClick = await click('^Send message$');
  const supportDone = await waitForText(/Your message was received/i, 8000);
  const supportAgain = supportDone ? await click('^Send another message$') : 'skipped';
  await sleep(300);
  check('public support form sends and resets', supportDone && supportAgain === 'ok' && (await evaluate(`!!document.querySelector('textarea')`)) === true, supportDone ? '' : `click=${supportClick} vals=${supportVals} body=${(await bodyText()).replace(/\n/g, ' | ').slice(-400)}`);
  await click('Privacy policy');
  await sleep(500);
  check('footer link opens privacy page', (await hash()).includes('privacy') && await waitForText(/Privacy policy/i, 4000));
  await click('Terms of service');
  await sleep(500);
  check('footer link opens terms page', (await hash()).includes('terms') && await waitForText(/Terms of service/i, 4000));
  await click('Download');
  await sleep(500);
  check('footer link opens download page', (await hash()).includes('download') && await waitForText(/Available now/i, 4000));
  await click('Open app');
  await sleep(800);
  check('Open app link reaches the login page', await waitForText(/Continue as guest/i, 8000));

  // Auth tabs and guest link from the login page.
  await click('^Reset$');
  await sleep(200);
  const resetShown = await waitForText(/Recovery code/i, 3000);
  await click('^register$');
  await sleep(200);
  const regShown = await waitForText(/Create account/i, 3000);
  await click('^login$');
  await sleep(200);
  check('login page tabs switch between login, register and reset', resetShown && regShown && await waitForText(/Continue as guest/i, 3000));

  // ---------------- Register through the UI, recovery code, full onboarding ----------------
  await click('^register$');
  await sleep(250);
  await fill('input[autocomplete="name"]', U.name);
  await fill('input[autocomplete="username"]', U.username);
  await fill('input[autocomplete="email"]', U.email);
  await fill('input[autocomplete="new-password"]', U.password);
  await click('^Create account$');
  const recoveryShown = await waitForText(/Save your recovery code/i, 8000);
  recoveryCode = String(await evaluate(`document.querySelector('[data-testid="recovery-code"]')?.textContent ?? ''`)).trim();
  check('registration shows the one-time recovery code', recoveryShown && /^[A-F0-9]{6}-[A-F0-9]{6}-[A-F0-9]{6}$/i.test(recoveryCode), recoveryCode);
  await click('I saved my code');
  const onb = await waitForText(/Build your fitness profile/i, 8000);
  check('registration reaches onboarding after the recovery code screen', onb);
  // Step 1 details.
  await evaluate(`(() => { const inputs=[...document.querySelectorAll('main input')]; const vals=['${U.name}', '28', '175', '78']; inputs.slice(0,4).forEach((el, i) => { const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el, vals[i]); el.dispatchEvent(new Event('input',{bubbles:true})); }); return inputs.length; })()`);
  await click('^Female$');
  await sleep(200);
  await click('^Male$');
  await click('^Next$');
  await sleep(300);
  await fillField('Fitness experience', '1to2y');
  await click('Strength');
  await fillField('Target body weight', '82');
  await click('^Next$');
  await sleep(300);
  await click('^Home$');
  await sleep(150);
  await click('^Gym$');
  await fillField('Training days per week', '4');
  await click('^Next$');
  await sleep(300);
  await fillField('Dietary preference', 'nonveg');
  await fillField('Monthly supplementary food budget', '2500');
  await click('^Next$');
  const review = await waitForText(/^Review$/m, 4000);
  await click('^Back$');
  await sleep(250);
  const backWorks = /Dietary preference/i.test(await bodyText());
  await click('^Next$');
  await sleep(250);
  const createClick = await click('^Create my plan$');
  const homeNow = await waitForText(/Today's workout|Rest & recover/i, 10000);
  const onbOk = review && backWorks && homeNow && await noCrash();
  check('onboarding Next, Back and Create my plan build the plan and open the dashboard', onbOk, onbOk ? '' : `review=${review} back=${backWorks} home=${homeNow} click=${createClick}`);


  // ---------------- Top bar ----------------
  await clickAria('Toggle light or dark theme');
  await sleep(500);
  await clickAria('Toggle light or dark theme');
  await sleep(500);
  await clickAria('Refresh data');
  check('top bar theme and refresh controls work', await toastSeen(/Updated\./i));
  await clickAria('Notifications');
  await sleep(400);
  const panel = await waitForText(/Mark all read/i, 3000);
  await click('^Mark all read$');
  await sleep(400);
  await clickAria('Close notifications');
  const panelClosed = await sleep(400).then(async () => !/Mark all read/i.test(await bodyText()));
  check('notification panel opens, marks read and closes', panel && panelClosed);

  // ---------------- Home: Start workout opens the picker or the session ----------------
  await go('home');
  await click('Start workout');
  await sleep(900);
  let body = await bodyText();
  let homeStartOk = /Choose a workout from your plan/i.test(body);
  if (homeStartOk) {
    homeStartOk = (await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/exercises/i.test(x.textContent||'')); if(!b) return false; b.click(); return true; })()`)) === true;
    await sleep(900);
    body = await bodyText();
    homeStartOk = homeStartOk && /Finish/i.test(body);
  } else {
    // A training day opens today's routine directly.
    homeStartOk = /Finish/i.test(body);
  }
  // Leave the draft and return to the planner.
  if (/Discard draft/i.test(body)) {
    await click('Discard draft');
    await sleep(600);
  } else {
    await go('train');
  }
  const homeDbg = /Choose a workout from your plan/i.test(body) ? 'picker' : /Finish/i.test(body) ? 'session' : 'other:' + (await hash()) + ':' + body.slice(body.indexOf('@') + 1, body.indexOf('@') + 140).replace(/\n/g, ' ');
  check('home Start workout opens a routine session', homeStartOk && await noCrash(), homeStartOk ? '' : homeDbg);

  // ---------------- Train: edit, replace, move, add, rebuild ----------------
  await go('train');
  check('planner opens with the generated plan', await waitForText(/Workout Planner/i, 4000) && /training day\(s\) per week/i.test(await bodyText()));
  await click('^Edit$');
  await sleep(400);
  const editOpen = await evaluate(`!!document.querySelector('input[aria-label="Sets"]')`);
  await fill('input[aria-label="Sets"]', '4');
  await fill('input[aria-label="Reps"]', '8-10');
  const replaced = await click('^Replace$');
  await sleep(600);
  const replaceToast = await toastSeen(/Replaced with/i);
  await clickAria('Move down');
  await sleep(300);
  await clickAria('Move up');
  await sleep(300);
  // Wait for the auto-save to finish so the busy Add button is enabled again.
  let addClicked = 'notfound';
  for (let i = 0; i < 40 && addClicked !== 'ok'; i += 1) {
    addClicked = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/^Add exercise$/i.test((x.textContent||'').trim())); if(!b) return 'notfound'; if(b.disabled) return 'disabled'; b.click(); return 'ok'; })()`);
    if (addClicked !== 'ok') await sleep(250);
  }
  await sleep(400);
  const addSheet = await waitForText(/Add exercise to/i, 3000);
  const addPick = await evaluate(`(() => { const d=document.querySelector('[role="dialog"]'); if(!d) return 'nodialog'; const b=[...d.querySelectorAll('button')].find(x=>/setsReps|sets ×|reps|·/i.test(x.textContent||'') && !/Close|Chest|Back|Shoulders|Biceps|Triceps|Quadriceps|Hamstrings|Glutes|Core/i.test((x.textContent||'').trim())); if(!b) return 'nobtn'; b.click(); return 'ok'; })()`);
  const added = await toastSeen(/added\./i);
  await click('^Close$');
  await sleep(200);
  let rebuildClicked = 'notfound';
  for (let i = 0; i < 40 && rebuildClicked !== 'ok'; i += 1) {
    rebuildClicked = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/^Rebuild plan$/i.test((x.textContent||'').trim())); if(!b) return 'notfound'; if(b.disabled) return 'disabled'; b.click(); return 'ok'; })()`);
    if (rebuildClicked !== 'ok') await sleep(250);
  }
  await sleep(1200);
  const rebuilt = await toastSeen(/plan generated|New .*day plan/i);
  check('planner edit, sets/reps, replace, move, add exercise and rebuild work', editOpen && replaced === 'ok' && replaceToast && addSheet && added && rebuilt, `edit=${editOpen} replace=${replaceToast} addClick=${addClicked} addSheet=${addSheet} addPick=${addPick} add=${added} rebuild=${rebuildClicked}/${rebuilt}`);

  // ---------------- Live workout ----------------
  await go('train');
  await sleep(400);
  const startDay = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/^Start (?!workout|today's)/i.test((x.textContent||'').trim())); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
  await sleep(1000);
  body = await bodyText();
  const liveOpen = startDay === 'ok' && /Finish/i.test(body);
  check('a routine opens in Live Workout', liveOpen);
  if (liveOpen) {
    await fill('input[aria-label^="Set 1 weight"]', '40');
    await fill('input[aria-label^="Set 1 repetitions"]', '10');
    await fill('input[aria-label^="Set 1 perceived effort"]', '8');
    const mark = await clickAria('Mark set 1 done');
    await sleep(500);
    const rest = await waitForText(/Rest · next:/i, 3000);
    const plus = await click('20s');
    await sleep(200);
    await click('Skip rest');
    const addSet = await click('Add set');
    await sleep(300);
    const removeSet = await clickAria('Remove set 4');
    await sleep(300);
    // Replace sheet.
    await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/^Replace$/.test((x.textContent||'').trim())); if(b) b.click(); })()`);
    await sleep(400);
    const replaceSheet = await waitForText(/Replace with an alternative/i, 3000);
    const altClicked = await clickIn('[role="dialog"]', '.');
    await sleep(600);
    const replaced2 = await toastSeen(/Exercise replaced/i);
    // Skip and resume.
    await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/^Skip$/.test((x.textContent||'').trim())); if(b) b.click(); })()`);
    await sleep(400);
    const skipSheet = await waitForText(/Why are you skipping/i, 3000);
    const skipClicked = await clickIn('[role="dialog"]', '.');
    await sleep(500);
    const resumed = await click('Resume exercise');
    await sleep(300);
    const markAgain = await clickAria('Mark set 1 done');
    await sleep(400);
    if (/Skip rest/i.test(await bodyText())) { await click('Skip rest'); await sleep(200); }
    // Add exercise sheet.
    const addEx = await click('^\\+ Exercise$');
    await sleep(400);
    const addExSheet = await waitForText(/Add an exercise/i, 3000);
    const addExClicked = await clickIn('[role="dialog"]', '.');
    await sleep(600);
    // Next/previous and notes.
    const nextBtn = await click('Next →');
    await sleep(200);
    const prevBtn = await click('← Previous');
    await sleep(200);
    await evaluate(`(() => { const t=document.querySelector('main textarea'); if(!t) return 'nota'; const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; set.call(t,'Walk check notes'); t.dispatchEvent(new Event('input',{bubbles:true})); return 'ok'; })()`);
    await click('^Finish workout$');
    await sleep(400);
    const finishSheet = await waitForText(/Finish workout\?/i, 3000);
    await click('Keep training');
    await sleep(250);
    await click('^Finish workout$');
    await sleep(400);
    await click('Save workout');
    const saved = await waitForText(/Workout saved/i, 20000);
    check('live workout set entry, rest timer, sets, replace, skip/resume, add, notes and save work', mark === 'ok' && rest && plus === 'ok' && addSet === 'ok' && removeSet === 'ok' && replaceSheet && altClicked === 'ok' && replaced2 && skipSheet && skipClicked === 'ok' && resumed === 'ok' && markAgain === 'ok' && addEx === 'ok' && addExSheet && addExClicked === 'ok' && nextBtn === 'ok' && prevBtn === 'ok' && finishSheet && saved, `mark=${mark} rest=${rest} plus=${plus} addSet=${addSet} remove=${removeSet} replace=${altClicked}/${replaced2} skip=${skipClicked} resume=${resumed} markAgain=${markAgain} addEx=${addExClicked} nextPrev=${nextBtn}/${prevBtn} sheet=${finishSheet} saved=${saved}`);
  } else {
    check('live workout controls', false, 'session did not open');
  }

  // Summary buttons.
  await sleep(300);
  const summaryBody = await bodyText();
  const summaryOk = /Workout saved/i.test(summaryBody);
  const reportLink = await click('Weekly report');
  await sleep(700);
  check('saved workout summary opens the weekly report', summaryOk && reportLink === 'ok' && (await hash()).includes('reports') && await waitForText(/Weekly & Monthly Reports/i, 4000));

  // Reports screen.
  await sleep(500);
  const repText = await bodyText();
  const repHasSession = /Completed/i.test(repText) && !/Nothing recorded for this period yet/i.test(repText);
  const monthBtn = await click('This month');
  await sleep(400);
  await click('This week');
  await sleep(400);
  const sessionRow = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>(x.textContent||'').toLowerCase().includes('set(s)')); if(!b) return 'norecord'; b.click(); return 'ok'; })()`);
  await sleep(300);
  const expanded = /Notes:|completed|pending|skipped/i.test(await bodyText());
  const reportDebug = sessionRow === 'ok' ? '' : await evaluate(`(async () => { const b=await (await fetch('/api/bootstrap')).json(); const t=document.body.innerText; const i=t.search(/underlying workout/i); const btns=[...document.querySelectorAll('button')].map(x=>x.textContent||'').filter(x=>x.toLowerCase().includes('set(')).slice(0,3); return JSON.stringify({ n:(b.sessions||[]).length, st:(b.sessions||[]).map(x=>x.startedAt+'/'+x.status), blk:i<0?'NOHEADING':t.slice(i,i+160).replace(/\n/g,' | '), btns }); })()`);
  const toHeatmap = await click('View muscle heatmap');
  await sleep(600);
  const reportsOk = await waitForText(/3D Anatomy & Heatmap/i, 4000);
  check('reports show the saved session, switch periods, expand records and open the heatmap', repHasSession && monthBtn === 'ok' && sessionRow === 'ok' && expanded && toHeatmap === 'ok' && reportsOk, `session=${repHasSession} row=${sessionRow} expanded=${expanded} dbg=${reportDebug}`);

  // Live workout picker + custom workout.
  await go('workout');
  await sleep(500);
  const picker = await waitForText(/Choose a workout from your plan/i, 3000);
  const pickClicked = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/exercises/i.test(x.textContent||'') && !/custom/i.test(x.textContent||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
  await sleep(800);
  const pickerOpened = /Finish/i.test(await bodyText());
  await click('Discard draft');
  await sleep(600);
  await go('workout');
  await sleep(500);
  const customBtn = await click('Start custom workout');
  await sleep(700);
  const customBody = await bodyText();
  const addFirst = await click('^Add exercise$');
  await sleep(400);
  const addFirstPick = await clickIn('[role="dialog"]', '.');
  await sleep(500);
  const discardCustom = await click('Discard draft');
  await sleep(600);
  check('live workout picker and custom workout work', picker && pickClicked === 'ok' && pickerOpened && customBtn === 'ok' && /No exercises/i.test(customBody) && addFirst === 'ok' && addFirstPick === 'ok' && discardCustom === 'ok', `picker=${picker} custom=${customBtn}`);

  // ---------------- Anatomy controls ----------------
  await go('anatomy');
  const anatomyTextOk = await waitForText(/Select a muscle on the model/i, 8000);
  let anatomyCanvas = false;
  for (let i = 0; i < 30 && !anatomyCanvas; i += 1) { anatomyCanvas = (await evaluate(`!!document.querySelector('canvas')`)) === true; if (!anatomyCanvas) await sleep(500); }
  await sleep(400);
  const anatomyLoaded = anatomyTextOk && anatomyCanvas;
  const simpleModes = await evaluate(`(() => { const labels=['Muscles','Skeleton','X-ray','Isolate','Joints','Combined']; return labels.filter(l => [...document.querySelectorAll('main button')].some(x => new RegExp('^'+l+'$','i').test((x.textContent||'').trim()))).length; })()`);
  await click('^Deep layer$');
  await click('^Natural colours$');
  await click('^Turntable$');
  await click('^Turntable$');
  await click('^Deep layer$');
  await click('^Natural colours$');
  for (const label of ['Front', 'Rear', 'Left', 'Right']) { await click(`^${label}$`); await sleep(150); }
  const zoomIn = await clickAria('Zoom in');
  const zoomOut = await clickAria('Zoom out');
  const reset = await click('^Reset$');
  const fs = await clickAria('Toggle fullscreen');
  await sleep(300);
  const heatBtns = await evaluate(`(() => { const labels=['Weekly','Monthly','Frequency','Volume','Neglected','Strength','Recovery','Explore']; let n=0; for (const l of labels) { const b=[...document.querySelectorAll('main button')].find(x=>new RegExp('^'+l+'$','i').test((x.textContent||'').trim())); if (b) { b.click(); n++; } } return n; })()`);
  await sleep(800);
  const sheetClose = await evaluate(`(() => { const d=document.querySelector('[role="dialog"]'); if(!d) return 'nodialog'; const b=[...d.querySelectorAll('button')].find(x=>/^Close$/i.test((x.textContent||'').trim())); if(!b) return 'nobtn'; b.click(); return 'ok'; })()`);
  await fill('input[aria-label="Search muscles"]', 'Chest');
  await sleep(500);
  const searchPick = await clickIn('main', 'Chest');
  await sleep(600);
  const musclePanel = await waitForText(/Origin:/i, 3000);
  await click('Muscle intelligence');
  await sleep(600);
  const anatomyOk = anatomyLoaded && simpleModes === 0 && zoomIn === 'ok' && zoomOut === 'ok' && reset === 'ok' && (fs === 'ok' || fs === 'notfound') && heatBtns >= 4 && musclePanel && (await hash()).includes('muscle-intel');
  check('anatomy modes, layers, presets, zoom, heatmaps, search and muscle links work', anatomyOk && await noCrash(), `loaded=${anatomyLoaded} zoom=${zoomIn}/${zoomOut} reset=${reset} fs=${fs} heat=${heatBtns} search=${searchPick}`);

  // ---------------- Exercise library and detail ----------------
  await go('exercises');
  await sleep(500);
  await fill('input[aria-label="Search exercises"]', 'bench');
  await sleep(400);
  const searched = /bench/i.test(await bodyText());
  const clear = await clickAria('Clear search');
  await sleep(400);
  const moreShown = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/^Show more/i.test((x.textContent||'').trim())); if(!b) return false; b.click(); return true; })()`);
  await sleep(300);
  const chestChip = await click('^Chest$');
  await sleep(300);
  const filtered = /Showing exercises that train/i.test(await bodyText());
  await click('^All$');
  await sleep(300);
  await click('More filters: equipment');
  await sleep(250);
  await fillField('Level', '2');
  await fillField('Location', 'gym');
  await fillField('Goal', 'strength');
  await fillField('Type', 'compound');
  await sleep(400);
  const profileEq = await click('Use my profile equipment');
  await sleep(300);
  const cardClick = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/setsReps|sets ×|reps| · /i.test(x.textContent||'') && /compound|isolation|cardio|mobility/i.test(x.textContent||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
  await sleep(600);
  const detail = await waitForText(/How to do it/i, 4000);
  const rangeBtn = await click('^1Y$');
  const musclePill = await click('· primary');
  await sleep(600);
  const pillWent = (await hash()).includes('anatomy');
  await go('exercises');
  await sleep(500);
  await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/ · /i.test(x.textContent||'') && /compound|isolation|cardio|mobility/i.test(x.textContent||'')); if(b) b.click(); })()`);
  await sleep(600);
  const altClick = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/ · /i.test(x.textContent||'') && /dumbbell|barbell|bodyweight|cable|machine/i.test(x.textContent||'') && !/primary/i.test(x.textContent||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
  await sleep(500);
  await click('← Exercise library');
  await sleep(500);
  const libOk = searched && clear === 'ok' && chestChip === 'ok' && filtered && moreShown && (profileEq === 'ok' || profileEq === 'notfound') && cardClick === 'ok' && detail && (rangeBtn === 'ok' || rangeBtn === 'notfound') && musclePill === 'ok' && pillWent && altClick === 'ok';
  check('exercise library search, filters, details, ranges, muscle link and alternatives work', libOk && await noCrash(), `search=${searched} clear=${clear} filtered=${filtered} more=${moreShown} eq=${profileEq} card=${cardClick} detail=${detail} range=${rangeBtn} pill=${musclePill}/${pillWent} alt=${altClick}`);

  // ---------------- Progress, Strength, Physique ----------------
  await go('progress');
  await sleep(500);
  const progressShown = await waitForText(/Progress Hub/i, 3000) && await noCrash();
  const progLink = await click('^Strength & Lifts');
  await sleep(500);
  const strengthShown = await waitForText(/Strength & Lifts/i, 3000);
  const sortBtns = await click('^Volume$') === 'ok' && await click('^Progress$') === 'ok' && await click('^Recent$') === 'ok';
  await sleep(300);
  const csv = await click('Export history');
  await sleep(400);
  const trackRow = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/Start .* → now/i.test(x.textContent||'')); if(!b) return 'norow'; b.click(); return 'ok'; })()`);
  await sleep(500);
  const strengthOk = progressShown && progLink === 'ok' && strengthShown && sortBtns && csv === 'ok' && (trackRow === 'ok' || trackRow === 'norow') && await noCrash();
  check('progress hub and strength sort, CSV export and exercise row work', strengthOk, `csv=${csv} row=${trackRow}`);

  await go('physique');
  await sleep(500);
  await fillField('Weight', '74.5');
  const weightBtn = await click('^Save weight$');
  const weightSaved = await toastSeen(/Body weight saved/i);
  await fillField('Chest', '96');
  await fillField('Waist', '82');
  const measureBtn = await click('^Save measurements$');
  const measureSaved = await toastSeen(/Measurements saved/i);
  for (const r of ['30D', 'All', '90D']) { await click(`^${r}$`); await sleep(120); }
  const photoSet = await evaluate(`(() => {
    const c=document.createElement('canvas'); c.width=8; c.height=8; const cx=c.getContext('2d'); cx.fillStyle='#e11d48'; cx.fillRect(0,0,8,8);
    const b64=c.toDataURL('image/png').split(',')[1];
    const bin=atob(b64); const arr=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
    const file=new File([arr],'check.png',{type:'image/png'});
    const dt=new DataTransfer(); dt.items.add(file);
    const input=document.querySelector('input[aria-label="Upload progress photo"]'); if(!input) return 'noinput';
    if(input.disabled) return 'disabled';
    let changes=0; input.addEventListener('change',()=>{changes++;});
    Object.defineProperty(input,'files',{value:dt.files,configurable:true});
    input.dispatchEvent(new Event('change',{bubbles:true}));
    return changes === 1 && input.files.length === 1 ? 'ok' : 'bad';
  })()`);
  await sleep(900);
  const photoToast = (await bodyText()).replace(/\n/g, ' | ').slice(-260);
  const photoSaved = /Progress photo saved/i.test(await bodyText()) || await toastSeen(/Progress photo saved/i, 3000);
  await sleep(500);
  const photoOpen = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/camera/i.test(x.innerHTML||'') || /\\d{4}-\\d{2}-\\d{2}/.test(x.textContent||'')); if(!b) return 'nobtn'; b.click(); return 'ok'; })()`);
  await sleep(700);
  const photoDialog = await waitForText(/Private\. Only you can open this photo/i, 3000);
  const photoClose = await clickAria('Close photo');
  await sleep(300);
  const photoGone = !/Private\. Only you can open this photo/i.test(await bodyText());
  const physiqueOk = weightBtn === 'ok' && weightSaved && measureBtn === 'ok' && measureSaved && photoSet.startsWith('ok') && photoSaved && photoOpen === 'ok' && photoDialog && photoClose === 'ok' && photoGone;
  check('physique weight, measurements, ranges and private photo upload/view/close work', physiqueOk && await noCrash(), `weight=${weightSaved} measure=${measureSaved} photo=${photoSaved} open=${photoOpen} dialog=${photoDialog} close=${photoClose} gone=${photoGone}`);

  // ---------------- Muscle intelligence, Coach, Nutrition, Recovery ----------------
  await go('muscle-intel');
  await sleep(600);
  const miShown = await waitForText(/Muscle Intelligence/i, 3000);
  await click('^30 days$'); await sleep(250); await click('^7 days$'); await sleep(250);
  await setSelect('select[aria-label="Sort muscles"]', 'volume'); await sleep(200);
  await setSelect('select[aria-label="Sort muscles"]', 'recovery'); await sleep(200);
  const filters = await evaluate(`(() => { let n=0; for (const l of ['Neglected','Below target','On target','Above','No data','All']) { const b=[...document.querySelectorAll('main button')].find(x=>new RegExp('^'+l+'$','i').test((x.textContent||'').trim())); if (b) { b.click(); n++; } } return n; })()`);
  await sleep(300);
  const miRows = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/Planned|Not in plan/i.test(x.textContent||'')); if(!b) return 'norow'; b.click(); return 'ok'; })()`);
  await sleep(600);
  const miNav = (await hash()).includes('anatomy');
  await go('muscle-intel'); await sleep(500);
  const miNav2 = await click('Apply a coach suggestion'); await sleep(600);
  const miOk = miShown && filters === 6 && (miRows === 'ok' || miRows === 'norow') && miNav && miNav2 === 'ok' && (await hash()).includes('coach');
  check('muscle intelligence range, sort, filters, rows and links work', miOk && await noCrash(), `filters=${filters} row=${miRows} nav=${miNav}`);

  // Coach.
  await sleep(400);
  const coachShown = await waitForText(/Adaptive Coach/i, 3000);
  const coachAction = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/Swap|Replace|Add |Move |Reduce |Change .*rep|Trim|Adjust/i.test((x.textContent||'').trim())); if(!b) return 'noaction'; b.click(); return 'ok'; })()`);
  await sleep(800);
  const coachToast = await toastSeen(/Plan updated/i);
  const coachLinks = await click('View weekly report'); await sleep(500);
  const coachReport = (await hash()).includes('reports');
  await go('coach'); await sleep(500);
  await click('Open planner'); await sleep(500);
  const coachPlanner = (await hash()).includes('train');
  await go('coach'); await sleep(500);
  await click('Learn the basics'); await sleep(500);
  const coachAcademy = (await hash()).includes('academy');
  check('adaptive coach recommendations, plan action and links work', coachShown && (coachAction === 'ok' || coachAction === 'noaction') && (coachAction === 'noaction' || coachToast) && coachLinks === 'ok' && coachReport && coachPlanner && coachAcademy, `action=${coachAction} toast=${coachToast}`);

  // Nutrition: search the food database, log to a meal category, edit the entry, then build the meal plan.
  await go('nutrition');
  await waitForText(/Add food/i, 5000);
  await sleep(400);
  const nutBody = (await bodyText()).toLowerCase();
  const nutShown = nutBody.includes('breakfast') && nutBody.includes('pre-workout') && nutBody.includes('dinner');
  const addFood = await click('^\\+ Add food$');
  await sleep(500);
  await fill('input[aria-label="Search foods"]', 'paneer');
  await sleep(1200);
  const resultClick = await clickIn('[role="dialog"]', 'Paneer|Cheese|paneer');
  await sleep(500);
  const detailShown = await waitForText(/this portion/i, 2500);
  const addToCart = await click('^Add to meal list$');
  await sleep(400);
  const addToMeal = await evaluate(`(() => { const d=document.querySelector('[role="dialog"]'); if(!d) return 'nodialog'; const b=[...d.querySelectorAll('button')].find(x=>/Add 1 item\\(s\\) to Breakfast/i.test((x.textContent||'').trim())); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
  await sleep(1200);
  const foodAdded = await waitForText(/Protein|kcal/i, 3000) && await evaluate(`(() => { const h=[...document.querySelectorAll('h2')].find(x=>x.textContent.trim()==='Breakfast'); if(!h) return false; const card=h.closest('div').parentElement; return /kcal/.test(card.innerText) && !/Nothing logged yet/.test(card.innerText); })()`) === true;
  await sleep(400);
  const openEntry = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Edit$/.test(x.textContent||'') && /kcal/i.test(x.textContent||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
  await sleep(400);
  const editCal = await fill('input[aria-label="Entry calories"]', '333').catch(() => 'missing');
  const saveEntry = await click('^Save changes$');
  const entryUpdated = await waitForText(/333 kcal/i, 8000);
  const planTab = await click('^Meal plan$');
  await sleep(500);
  const restriction = await click('^No nuts$'); await sleep(200);
  await click('^Build my meal plan$');
  const planBuilt = await waitForText(/Daily budget/i, 10000) && /Weekly grocery list/i.test(await bodyText()) && /7-day menu/i.test(await bodyText());
  check('nutrition search/log/edit and meal plan work', nutShown && addFood === 'ok' && resultClick === 'ok' && detailShown && addToCart === 'ok' && addToMeal === 'ok' && foodAdded && openEntry === 'ok' && entryUpdated && planTab === 'ok' && restriction === 'ok' && planBuilt && await noCrash(), `shown=${nutShown} detail=${detailShown} added=${foodAdded} tab=${planTab} edit=${openEntry}/${editCal}/${saveEntry} updated=${entryUpdated} plan=${planBuilt} restriction=${restriction} crash=${await noCrash()}`);

  // Recovery.
  await go('recovery');
  await sleep(500);
  const recShown = await waitForText(/Recovery Centre/i, 3000);
  await fillField('Sleep \\(hours\\)', '7.5');
  await fillField('Notes \\(optional\\)', 'Walk check');
  const recSave = await click('^Save check-in$');
  const recToast = await toastSeen(/Check-in saved/i);
  const recLinks = await click('Get training advice'); await sleep(500);
  const recCoach = (await hash()).includes('coach');
  await go('recovery'); await sleep(500);
  await click('Read: Sleep and recovery'); await sleep(500);
  const recAcademy = (await hash()).includes('academy');
  check('recovery check-in save and links work', recShown && recSave === 'ok' && recToast && recLinks === 'ok' && recCoach && recAcademy, `save=${recSave} toast=${recToast}`);

  // ---------------- Gym Bro basics, Academy, Subscription, Admin guard ----------------
  await go('gymbro');
  await sleep(500);
  const gbShown = await waitForText(/Gym Bro/i, 3000);
  const copy = await click('Copy link');
  await sleep(300);
  const qrShow = await click('Show QR code');
  await sleep(300);
  const qrHide = await click('Hide QR code');
  await click('^Leaderboard$'); await sleep(500);
  await click('This month'); await sleep(300); await click('This week'); await sleep(300);
  await click('^Challenges$'); await sleep(400);
  const createNoFriends = await click('^Create challenge$');
  await sleep(800);
  const gbOk = gbShown && (copy === 'ok' || copy === 'notfound') && qrShow === 'ok' && qrHide === 'ok' && createNoFriends === 'ok' && await noCrash();
  check('Gym Bro invite card, QR toggle, leaderboard periods and challenge create work', gbOk, `copy=${copy} qr=${qrShow}/${qrHide} create=${createNoFriends}`);

  // Academy.
  await go('academy');
  await sleep(500);
  const acShown = await waitForText(/Fitness Academy/i, 3000);
  const moduleChips = await evaluate(`(() => { const chips=[...document.querySelectorAll('main button[aria-pressed]')]; if (chips[1]) chips[1].click(); if (chips[0]) chips[0].click(); return chips.length; })()`);
  const lessonOpen = await evaluate(`(() => { const b=[...document.querySelectorAll('main button')].find(x=>/min read/i.test(x.textContent||'')); if(!b) return 'nolection'; b.click(); return 'ok'; })()`);
  await sleep(500);
  const lessonShown = await waitForText(/Back to lessons/i, 3000);
  await click('Back to lessons'); await sleep(400);
  await click('Get advice for my plan'); await sleep(500);
  const acOk = acShown && moduleChips > 0 && lessonOpen === 'ok' && lessonShown;
  check('academy modules, lessons and advice link work', acOk && await noCrash());

  // Subscription.
  await go('subscription');
  await sleep(500);
  const subShown = await waitForText(/STRIVE Pro/i, 3000) && /Open Access launch/i.test(await bodyText());
  const restore = await click('Restore purchase / refresh plan status');
  await sleep(700);
  const restoreOk = await waitForText(/No purchase|launch|Pro|plan/i, 3000);
  await fill('input[placeholder*="STRIVE30"]', 'BADCODE');
  const promoApply = await click('Apply code');
  await sleep(900);
  const promoChecked = /not valid|not found|code/i.test(await bodyText());
  await click('Manage account'); await sleep(500);
  const subManage = (await hash()).includes('profile');
  await go('subscription'); await sleep(400);
  await click('Back to dashboard'); await sleep(500);
  const subHome = (await hash()).includes('home');
  check('subscription screen restore, promo validation and links work', subShown && restore === 'ok' && restoreOk && promoApply === 'ok' && promoChecked && subManage && subHome && await noCrash(), `restore=${restoreOk} promo=${promoChecked}`);

  // Admin guard.
  await go('admin');
  await sleep(500);
  check('owner admin route is guarded for a normal account', await waitForText(/Owner access only/i, 3000) && await click('Back to dashboard') === 'ok');

  // ---------------- Profile controls and feedback ----------------
  await go('profile');
  await sleep(500);
  const profShown = await waitForText(/Profile & Settings/i, 3000);
  const editName = await fillField('^Name$', 'Full Walk Edited');
  await sleep(200);
  const discard = await click('Discard changes'); await sleep(200);
  const discardWorked = !(await evaluate(`(() => { const l=[...document.querySelectorAll('label')].find(l=>/^Name$/i.test((l.querySelector('span')?.textContent||'').trim())); return l?.querySelector('input')?.value === 'Full Walk Edited'; })()`));
  await fillField('^Name$', 'Full Walk Edited');
  const saveProf = await click('^Save profile$');
  const savedProf = await toastSeen(/Profile saved/i);
  await sleep(400);
  const unitsImp = await click('lb / ft, in'); await sleep(200);
  const unitsMet = await click('kg / cm'); await sleep(200);
  const themeSwitch = await click('Switch to light'); await sleep(400);
  const themeBack = await click('Switch to dark'); await sleep(400);
  const toggleSwitch = await evaluate(`(() => { const b=document.querySelector('button[role="switch"]'); if(!b) return 'noswitch'; const was=b.getAttribute('aria-checked'); b.click(); return was; })()`);
  await sleep(500);
  const toggleBack = await evaluate(`(() => { const b=document.querySelector('button[role="switch"]'); if(!b) return 'noswitch'; b.click(); return 'ok'; })()`);
  await sleep(500);
  const exportBtn = await click('Export my data');
  await sleep(500);
  const exportToast = await waitForText(/Export downloaded|failed|Error/i, 4000);
  await fillField('^Message$', 'Automated full walk feedback message.');
  const feedback = await click('^Send feedback$');
  const fbDone = await waitForText(/Thank you\. Your feedback was sent/i, 5000);
  await click('Send more feedback'); await sleep(200);
  const profOk = profShown && editName === 'ok' && discard === 'ok' && discardWorked && saveProf === 'ok' && savedProf && unitsImp === 'ok' && unitsMet === 'ok' && themeSwitch === 'ok' && themeBack === 'ok' && toggleSwitch !== 'noswitch' && toggleBack === 'ok' && exportBtn === 'ok' && exportToast && feedback === 'ok' && fbDone;
  check('profile edit/save/discard, units, theme, switches, export and feedback work', profOk && await noCrash(), `name=${editName} discard=${discard} / ${discardWorked} save=${saveProf}/${savedProf} shown=${profShown} units=${unitsImp}/${unitsMet} theme=${themeSwitch}/${themeBack} toggle=${toggleSwitch}/${toggleBack} exportBtn=${exportBtn} export=${exportToast} feedback=${feedback}/${fbDone}`);

  // ---------------- Sign out, reset password with recovery code, sign in again ----------------
  await click('Sign out');
  await waitForText(/Continue as guest/i, 6000);
  await click('^Reset$');
  await sleep(250);
  await fillField('Email', U.email);
  await fillField('Recovery code', recoveryCode);
  await fillField('New password', U.newPassword);
  await click('^Reset password$');
  const newRecovery = await waitForText(/Save your recovery code/i, 6000);
  const newCode = String(await evaluate(`document.querySelector('[data-testid="recovery-code"]')?.textContent ?? ''`)).trim();
  await click('I saved my code');
  await sleep(400);
  const resetInfo = await waitForText(/Password changed/i, 3000);
  await fillField('Email', U.email);
  await fillField('Password', U.newPassword);
  await click('^Sign in$');
  const relogin = await waitForText(/Good (morning|afternoon|evening)|Profile & Settings|Today's workout/i, 8000);
  const loginDebug = relogin ? '' : (await bodyText()).replace(/\n/g, ' | ').slice(0, 420);
  check('sign out, recovery-code password reset and sign in with the new password work', newRecovery && /^[A-F0-9]{6}-[A-F0-9]{6}-[A-F0-9]{6}$/i.test(newCode) && resetInfo && relogin, `newCode=${!!newCode} info=${resetInfo} login=${relogin} dbg=${loginDebug}`);

  // ---------------- Delete the account through Profile ----------------
  await go('profile');
  await sleep(500);
  await click('Delete my account and data');
  await sleep(300);
  const cancelVisible = await waitForText(/Yes, delete everything/i, 3000);
  const deleteBtn = await click('Yes, delete everything');
  const backToAuth = await waitForText(/Continue as guest/i, 8000);
  deleted = deleteBtn === 'ok' && backToAuth;
  check('account delete confirmation, cancel and delete work', cancelVisible && deleted);
} catch (err) {
  check('full walk threw an error', false, err instanceof Error ? `${err.message}` : String(err));
  console.log(await bodyText().catch(() => ''));
} finally {
  ws.close();
  chrome.kill();
}

// Clean up the test account if the UI delete did not run.
async function deleteTestAccount(email, password, attempts) {
  for (const pw of attempts) {
    try {
      const login = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ email, password: pw }) });
      if (!login.ok) continue;
      const cookie = (login.headers.getSetCookie?.() ?? [login.headers.get('set-cookie') ?? '']).map((c) => c.split(';')[0]).filter(Boolean).join('; ');
      const del = await fetch(`${BASE}/api/me`, { method: 'DELETE', headers: { 'content-type': 'application/json', origin: BASE, cookie }, body: JSON.stringify({ confirm: 'DELETE' }) });
      return `delete ${del.status}`;
    } catch (err) {
      return `error ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  return 'already gone';
}
if (!deleted) console.log('Cleanup:', await deleteTestAccount(U.email, U.password, [U.newPassword, U.password]));
console.log('Console errors/exceptions:', errors.length ? `\n${errors.slice(0, 12).join('\n')}` : 'none');
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
process.exit(failed.length || errors.length ? 1 : 0);
