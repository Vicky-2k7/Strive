// Browser check for the female anatomy viewer: loads the reconstructed breast tissue layer
// (Breast_Tissue_Left / Breast_Tissue_Right), captures front/side/rear views, toggles the
// tissue layer, and checks muscle selection and search. Needs the dev server on 5173 with
// the API on 8787. Usage: node scripts/e2e-anatomy.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const CHROME = process.env.CHROME_PATH || 'C:/Users/vigne/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe';
const PORT = 9346;
const OUT = 'screenshots';
mkdirSync(OUT, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'strive-anatomy-e2e-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=900,900', 'about:blank',
], { stdio: 'ignore' });

async function getTarget() {
  for (let i = 0; i < 60; i += 1) {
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
const requests = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(`EXCEPTION: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 200)}`);
  if (msg.method === 'Network.responseReceived') requests.set(msg.params.requestId, { url: msg.params.response.url, status: msg.params.response.status });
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
async function waitForText(re, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const text = await evaluate('document.body.innerText.slice(0, 2000)');
    if (typeof text === 'string' && re.test(text)) return true;
    await sleep(250);
  }
  return false;
}
const clickText = (text) => evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>new RegExp(${JSON.stringify(text)},'i').test((x.textContent||'').trim())); if(!b) return 'notfound'; b.click(); return 'ok'; })()`);
async function shot(name, clip) {
  const params = { format: 'png' };
  if (clip) params.clip = { ...clip, scale: 2 };
  const res = await send('Page.captureScreenshot', params);
  writeFileSync(join(OUT, name), Buffer.from(res.result.data, 'base64'));
}
async function canvasClip() {
  const rect = await evaluate(`(() => { const c=document.querySelector('canvas'); if(!c) return null; const r=c.getBoundingClientRect(); return JSON.stringify({x:r.x,y:r.y,width:r.width,height:r.height}); })()`);
  if (!rect || typeof rect !== 'string') return null;
  const r = JSON.parse(rect);
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}/` });
await waitForText(/Continue as guest/i, 20000);
await clickText('Continue as guest');
await sleep(1500);
if (await waitForText(/Build your fitness profile|Edit your profile/i, 8000)) { await clickText('Skip'); await sleep(1800); }
await evaluate(`window.location.hash = '#/anatomy'`);
await sleep(3000);
await clickText('^Female$');
let loaded = false;
for (let i = 0; i < 120; i += 1) {
  const ok = await evaluate(`!!document.querySelector('canvas') && [...document.querySelectorAll('button')].some(b => /^Front$/.test((b.textContent||'').trim()))`);
  if (ok) { loaded = true; break; }
  await sleep(250);
}
check('female anatomy model loads', loaded);
await sleep(3000);

const soft = [...requests.values()].find((r) => r.url.includes('female-soft-mobile.glb'));
check('breast tissue GLB fetched', !!soft && soft.status === 200, soft ? `HTTP ${soft.status}` : 'request not seen');

const frontClip = await canvasClip();
if (frontClip) await shot('e2e-anatomy-female-front.png', frontClip);
await clickText('^Right$');
await sleep(1200);
if (frontClip) await shot('e2e-anatomy-female-side.png', frontClip);
await clickText('^Rear$');
await sleep(1200);
if (frontClip) await shot('e2e-anatomy-female-rear.png', frontClip);
await clickText('^Front$');
await sleep(1200);
await clickText('^Left$');
await sleep(1200);
if (frontClip) await shot('e2e-anatomy-female-left.png', frontClip);
await clickText('^Front$');
await sleep(800);

// Tissue toggle.
const chipState = () => evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/^Breast tissue$/.test((x.textContent||'').trim())); return b ? b.getAttribute('aria-pressed') : 'missing'; })()`);
const before = await chipState();
check('breast tissue toggle is present and on by default', before === 'true', `state=${before}`);
await clickText('^Breast tissue$');
await sleep(900);
const off = await chipState();
check('breast tissue can be hidden', off === 'false', `state=${off}`);
if (frontClip) await shot('e2e-anatomy-female-hidden.png', frontClip);

// Muscle selection on the exposed chest after hiding the tissue (raycast pick), using real input events.
const rect = await canvasClip();
let hitPick = 'no canvas';
if (rect) {
  const px = rect.x + rect.width * 0.535;
  const py = rect.y + rect.height * 0.36;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 });
  hitPick = 'sent';
}
await sleep(1100);
let pickedText = await bodyText();
const picked = /Origin:/i.test(pickedText) && /Chest|Pectoralis|Deltoid|Serratus/i.test(pickedText);
check('clicking exposed chest selects a chest-area muscle', hitPick === 'sent' && picked, picked ? '' : 'no muscle picked at test point');
await clickText('^Breast tissue$');
await sleep(700);
const onAgain = await chipState();
check('breast tissue can be shown again', onAgain === 'true', `state=${onAgain}`);

// Muscle search still works.
const searchInput = await evaluate(`(() => { const i=document.querySelector('input[aria-label="Search muscles"]'); if(!i) return 'missing'; i.focus(); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i,'Pectoralis major'); i.dispatchEvent(new Event('input',{bubbles:true})); return 'ok'; })()`);
await sleep(600);
const searched = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/Pectoralis major|Chest/i.test((x.textContent||'').trim())); if(!b) return 'none'; b.click(); return (b.textContent||'').trim(); })()`);
await sleep(700);
pickedText = await bodyText();
check('muscle search and detail panel work', searchInput === 'ok' && /Origin:/i.test(pickedText), String(searched).slice(0, 60));

console.log('console/network errors:', errors.length ? errors.slice(0, 5).join(' || ') : 'none');
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed.`);
ws.close();
chrome.kill();
process.exit(results.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
