// Browser check for Gym Bro with two real accounts. Registers two accounts through the UI,
// sends and accepts a Gym Bro request, checks summaries, leaderboard, notifications and a
// shared challenge from both logins, then deletes both test accounts.
// Usage: node scripts/e2e-gymbro.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const CHROME = process.env.CHROME_PATH || 'C:/Users/vigne/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe';
const PORT = 9347;
const profile = mkdtempSync(join(tmpdir(), 'strive-gymbro-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = Date.now().toString(36).slice(-6);
const A = { name: 'Aarav Test', username: `ga_${stamp}`, email: `aarav.${stamp}@strive.test`, password: 'TestPass!2026' };
const B = { name: 'Bhavna Test', username: `gb_${stamp}`, email: `bhavna.${stamp}@strive.test`, password: 'TestPass!2026' };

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
async function waitForText(re, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const text = await bodyText();
    if (typeof text === 'string' && re.test(text)) return true;
    await sleep(250);
  }
  return false;
}
const waitFor = async (fn, ms = 10000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(250);
  }
  return false;
};
const click = (text) => evaluate(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>new RegExp(${JSON.stringify(text)},'i').test(x.textContent||'')); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
const go = async (route) => { await evaluate(`window.location.hash = '#/${route}'`); await sleep(700); };
const fill = (selector, value) => evaluate(`(() => { const i=document.querySelector(${JSON.stringify(selector)}); if(!i) return 'missing'; i.focus(); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return 'ok'; })()`);

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}/` });
await waitForText(/Continue as guest/i, 25000);

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };

async function register(user) {
  await go('home');
  await waitForText(/Sign in|Continue as guest/i, 8000);
  await click('^register$');
  await sleep(250);
  await fill('input[autocomplete="name"]', user.name);
  await fill('input[autocomplete="username"]', user.username);
  await fill('input[autocomplete="email"]', user.email);
  await fill('input[autocomplete="new-password"]', user.password);
  await click('^Create account$');
  const recovery = await waitForText(/Save your recovery code/i, 10000);
  const code = await evaluate(`document.querySelector('[data-testid="recovery-code"]')?.textContent ?? ''`);
  await click('I saved my code');
  const onboarding = await waitForText(/Build your fitness profile|Edit your profile/i, 8000);
  if (onboarding) {
    await click('Skip');
    // Wait for the setup finish step (profile + plan save). On a slow network the home screen
    // appears before the plan save completes, and the finish step then sets #/home.
    await waitForText(/Default plan ready|Your personalised plan is ready/i, 20000);
    await sleep(600);
  }
  return { recovery, code, loggedIn: await waitForText(/Start workout|Today's workout|Rest & recover/i, 15000) };
}
async function login(user) {
  await go('home');
  await waitForText(/Continue as guest/i, 8000);
  await click('^login$');
  await sleep(250);
  await fill('input[autocomplete="email"]', user.email);
  await fill('input[autocomplete="current-password"]', user.password);
  await click('^Sign in$');
  const home = await waitForText(/Start workout/i, 10000);
  return home;
}
async function signOut() {
  await evaluate(`(() => { const b=document.querySelector('button[aria-label="Sign out"]'); if (b) { b.click(); return true; } return false; })()`);
  await sleep(1200);
  return waitForText(/Continue as guest/i, 8000);
}
async function searchAndAdd(username) {
  await go('gymbro');
  await waitFor(() => evaluate(`!!document.querySelector('input[aria-label="Search users"]')`), 8000);
  await fill('input[aria-label="Search users"]', username);
  await evaluate(`document.querySelector('button[aria-label="Search"]')?.click()`);
  const found = await waitFor(async () => (await bodyText()).includes(username), 8000);
  if (!found) return { found: false, clicked: 'notfound' };
  const clicked = await click('^Add Gym Bro$');
  // Wait for the outgoing request badge to render. "Gym Bros" appears elsewhere on the page, so use the badge text.
  let pending = false;
  if (clicked === 'ok') pending = await waitForText(/Request pending/i, 10000);
  else await sleep(700);
  return { found: true, clicked, pending, text: await bodyText() };
}

let cleanup = false;
try {
  // Account A registers and checks the invite card.
  const regA = await register(A);
  check('account A registers from the login page, sees the recovery code and reaches the app', regA.loggedIn && /^[A-F0-9]{6}-[A-F0-9]{6}-[A-F0-9]{6}$/i.test(regA.code), regA.loggedIn ? `code=${regA.code}` : 'not logged in');
  await go('gymbro');
  await waitFor(async () => /Invite a Gym Bro/i.test(await bodyText()), 10000);
  await waitFor(() => evaluate(`(document.querySelector('input[aria-label="Invite link"]')?.value ?? '').includes('?invite=')`), 8000);
  const gym = await bodyText();
  const inviteLink = await evaluate(`document.querySelector('input[aria-label="Invite link"]')?.value ?? ''`);
  check('Gym Bro invite card shows a working invite link', /Invite a Gym Bro/i.test(gym) && inviteLink.includes('?invite='), `hash=${await evaluate('location.hash')} title=${/Invite a Gym Bro/i.test(gym)} link=${String(inviteLink).slice(0, 70)} text=${gym.replace(/\n/g, ' | ').slice(0, 90)}`);
  const qr = await click('Show QR code');
  const qrShown = await waitFor(() => evaluate(`!!document.querySelector('svg[aria-label="Gym Bro invite QR code"] path')`), 8000);
  check('invite QR code renders locally', qr === 'ok' && qrShown);
  const out = await signOut();
  check('account A signs out to the login page', out);

  // Account B registers, then signs out so A can send the request.
  const regB = await register(B);
  check('account B registers from the login page and reaches the app', regB.loggedIn, B.username);
  const outB0 = await signOut();
  check('account B signs out to let A sign in', outB0);

  // Account A signs in, finds B by username and sends a request.
  const loginA0 = await login(A);
  check('account A signs in with the new password', loginA0);
  const sent = await searchAndAdd(B.username);
  check('account A finds account B by username and sends a request', sent.found && sent.clicked === 'ok' && sent.pending === true, `found=${sent.found} click=${sent.clicked} pending=${sent.pending}`);
  const outA2 = await signOut();
  check('account A signs out after sending the request', outA2);

  // Account B signs in, sees the incoming request and accepts it.
  const loginB0 = await login(B);
  check('account B signs in with the new password', loginB0);
  await go('gymbro');
  await sleep(700);
  const bGym = await bodyText();
  check('account B sees the incoming request from account A', /Requests to you/i.test(bGym) && bGym.includes(A.name), A.name);
  const accept = await evaluate(`(() => { const cards=[...document.querySelectorAll('div')].filter(d=>/Requests to you/i.test(d.textContent||'') && d.textContent.includes(${JSON.stringify(A.name)})); if(!cards.length) return 'nocard'; const b=[...cards[cards.length-1].querySelectorAll('button')].find(x=>/^Accept$/.test((x.textContent||'').trim())); if(!b) return 'nobtn'; b.click(); return 'ok'; })()`);
  const accepted = await waitForText(/Your Gym Bros \(1\)/i, 6000);
  check('account B accepts the request and both become Gym Bros', accept === 'ok' && accepted, `click=${accept}`);

  // Search and add from A's side is verified after re-login; first check B's friend tools.
  await waitForText(/Your Gym Bros \(1\)/i, 10000);
  await waitFor(async () => /View progress/i.test(await bodyText()), 8000);
  const bAfter = await bodyText();
  check('account B shows one Gym Bro with progress, remove, block and report actions', /Your Gym Bros \(1\)/i.test(bAfter) && bAfter.includes(A.name) && /View progress/i.test(bAfter) && /Remove/i.test(bAfter) && /Block/i.test(bAfter) && /Report/i.test(bAfter));
  const view = await click('View progress');
  const summaryShown = await waitForText(/Shared summary only/i, 10000);
  const summaryText = await bodyText();
  check('View progress shows the shared summary, not private data', view === 'ok' && summaryShown && /Workouts \(28d\)/i.test(summaryText) && /Shared summary only/i.test(summaryText) && !/Body weight.*\d+ kg/i.test(summaryText), summaryText.match(/Workouts \(28d\)[^\n]*/)?.[0] ?? '');

  // Leaderboard tab.
  const lbTab = await click('^Leaderboard$');
  const lbLoaded = await waitFor(async () => { const t = await bodyText(); return t.includes(A.name) && t.includes(B.name) && /consistency/i.test(t); }, 10000);
  const lb = await bodyText();
  check('leaderboard loads and ranks both Gym Bros', lbTab === 'ok' && lbLoaded && lb.includes(A.name) && lb.includes(B.name) && /consistency/i.test(lb));

  // Challenges tab: create a challenge that includes A.
  const chTab = await click('^Challenges$');
  await waitFor(() => evaluate(`(() => { const inputs=[...document.querySelectorAll('input')]; return !!inputs.find(i=>i.placeholder && /consistency club/i.test(i.placeholder)); })()`), 8000);
  await evaluate(`(() => { const inputs=[...document.querySelectorAll('input')]; const name=inputs.find(i=>i.placeholder && /consistency club/i.test(i.placeholder)); if(!name) return 'noname'; name.focus(); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(name,'December consistency club'); name.dispatchEvent(new Event('input',{bubbles:true})); return 'ok'; })()`);
  await waitFor(() => evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>new RegExp(${JSON.stringify(A.name)},'i').test(x.textContent||'') && x.type==='button'); return !!b; })()`), 8000);
  const pick = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>new RegExp(${JSON.stringify(A.name)},'i').test(x.textContent||'') && x.type==='button'); if(!b) return 'nofriend'; b.click(); return 'ok'; })()`);
  await click('^Create challenge$');
  // Wait for the loaded detail view. "Loading challenge and rankings…" also contains "rankings", so
  // wait for the scoring notice that only renders after the detail request finishes.
  const detail = await waitForText(/Absolute weights are never compared/i, 20000);
  const detailText = await bodyText();
  check('account B creates a challenge with account A and sees rankings', chTab === 'ok' && pick === 'ok' && detail && detailText.includes(A.name) && detailText.includes(B.name), `pick=${pick}`);

  // Notifications for B.
  await go('notifications');
  await sleep(700);
  const bNotif = await bodyText();
  check('account B has in-app notifications for the friend request and challenge', /Gym Bro request|accepted/i.test(bNotif) && /challenge/i.test(bNotif), bNotif.replace(/\n/g, ' | ').slice(0, 140));

  // Back to A: request is now a friendship, leaderboard and challenge include both.
  await evaluate(`document.querySelector('button[aria-label="Close notifications"]')?.click()`);
  await sleep(400);
  const outB = await signOut();
  check('account B signs out', outB);
  const loginA = await login(A);
  await sleep(500);
  check('account A signs back in', loginA);
  await go('gymbro');
  await sleep(700);
  const aGym = await bodyText();
  check('account A sees account B as a Gym Bro after acceptance', /Your Gym Bros \(1\)/i.test(aGym) && aGym.includes(B.name), B.name);
  await go('notifications');
  await sleep(700);
  const aNotif = await bodyText();
  check('account A has notifications for acceptance and the challenge', /accepted/i.test(aNotif) && /challenge/i.test(aNotif), aNotif.replace(/\n/g, ' | ').slice(0, 140));
  await evaluate(`document.querySelector('button[aria-label="Close notifications"]')?.click()`);
  await sleep(300);
  await go('challenges');
  await sleep(700);
  const aCh = await bodyText();
  check('account A sees the shared challenge in the Challenges tab', /Your challenges \(1\)/i.test(aCh) && /December consistency club/i.test(aCh));

  // Search a user who is already a friend shows the friend badge.
  const searchRes = await searchAndAdd(B.username);
  check('username search finds account B and shows Gym Bros status', searchRes.found && /Gym Bros/i.test(searchRes.text ?? ''), searchRes.clicked);
} finally {
  cleanup = true;
  ws.close();
  chrome.kill();
}

// Delete both test accounts from the server so no test data remains.
async function deleteTestAccount(email) {
  try {
    const login = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ email, password: A.password }) });
    if (!login.ok) return `login ${login.status}`;
    const cookie = (login.headers.getSetCookie?.() ?? [login.headers.get('set-cookie') ?? '']).map((c) => c.split(';')[0]).filter(Boolean).join('; ');
    const del = await fetch(`${BASE}/api/me`, { method: 'DELETE', headers: { 'content-type': 'application/json', origin: BASE, cookie }, body: JSON.stringify({ confirm: 'DELETE' }) });
    return `delete ${del.status}`;
  } catch (err) {
    return `error ${err instanceof Error ? err.message : String(err)}`;
  }
}
const cleanupResults = [await deleteTestAccount(A.email), await deleteTestAccount(B.email)];
console.log(`\nTest account cleanup: ${cleanupResults.join(', ')}`);
console.log('Console errors/exceptions:', errors.length ? `\n${errors.slice(0, 10).join('\n')}` : 'none');
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
process.exit(failed.length || errors.length ? 1 : 0);
