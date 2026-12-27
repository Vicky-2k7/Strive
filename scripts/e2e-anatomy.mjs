// Browser check for the female anatomy viewer: loads the reconstructed breast tissue layer
// (Breast_Tissue_Left / Breast_Tissue_Right), captures front/side/rear views, toggles the
// tissue layer, and checks muscle selection and search. Needs the dev server on 5173 with
// the API on 8787. Usage: node scripts/e2e-anatomy.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { inflateSync } from 'node:zlib';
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
    const text = await evaluate('document.body.innerText.slice(0, 6000)');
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
async function shotBuffer(clip) {
  for (let i = 0; i < 4; i += 1) {
    const res = await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 2 } });
    if (res.result?.data) return Buffer.from(res.result.data, 'base64');
    await sleep(400);
  }
  throw new Error('screenshot failed');
}
function decodePng(buf) {
  let pos = 8, width = 0, height = 0, colorType = 6;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); colorType = data[9]; }
    if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let r = v;
      if (filter === 1) r = (v + a) & 255;
      else if (filter === 2) r = (v + b) & 255;
      else if (filter === 3) r = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) { const p = a + b - c; const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); r = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
      out[y * stride + x] = r;
    }
  }
  return { width, height, bpp, pixels: out };
}
function highlightCentroid(png) {
  let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const i = (y * png.width + x) * png.bpp;
      const r = png.pixels[i], g = png.pixels[i + 1], b = png.pixels[i + 2];
      if (g > r + 25 && g > b + 15 && g > 110) { sx += x; sy += y; n += 1; }
    }
  }
  return n > 50 ? { x: sx / n, y: sy / n, n } : null;
}
function meanDiff(a, b) {
  if (a.width !== b.width || a.height !== b.height) return 999;
  let total = 0, count = 0;
  for (let y = 0; y < a.height; y += 2) {
    for (let x = 0; x < a.width; x += 2) {
      const ia = (y * a.width + x) * a.bpp, ib = (y * b.width + x) * b.bpp;
      total += Math.abs(a.pixels[ia] - b.pixels[ib]) + Math.abs(a.pixels[ia + 1] - b.pixels[ib + 1]) + Math.abs(a.pixels[ia + 2] - b.pixels[ib + 2]);
      count += 3;
    }
  }
  return total / Math.max(1, count);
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
await waitForText(/Continue as guest/i, 30000);
await clickText('Continue as guest');
// Wait until the app shell finishes loading (home or onboarding), then finish onboarding.
// Home can show a rest day ("Rest & recover") instead of "Today's workout".
await waitForText(/Start workout|Today's workout|Rest & recover|Build your fitness profile/i, 25000);
if (/Build your fitness profile/i.test(await bodyText())) {
  await clickText('Skip');
  // On a slow network the home screen renders after the profile save but before the plan save
  // finishes. Wait for the onboarding finish step to set #/home before we open the anatomy route.
  for (let i = 0; i < 160; i += 1) {
    if (await evaluate(`location.hash === '#/home'`)) break;
    await sleep(250);
  }
  await waitForText(/Start workout|Today's workout|Rest & recover/i, 15000);
}
await sleep(800);
await evaluate(`window.location.hash = '#/anatomy'`);
// Wait for the anatomy gender buttons before selecting the female model. On a slow network the
// app's start-up navigation can reset the route to home, so set the anatomy hash again if needed.
for (let i = 0; i < 160; i += 1) {
  const ready = await evaluate(`(() => { const t = document.body.innerText; return /Explore the male and female muscular anatomy/i.test(t) && [...document.querySelectorAll('button')].some(b => /^Female$/.test((b.textContent||'').trim())); })()`);
  if (ready) break;
  if (i % 8 === 4 && !(await evaluate(`/Explore the male and female muscular anatomy/i.test(document.body.innerText)`))) {
    await evaluate(`window.location.hash = '#/anatomy'`);
  }
  await sleep(250);
}
await clickText('^Female$');
let loaded = false;
for (let i = 0; i < 560; i += 1) {
  const ok = await evaluate(`!!document.querySelector('canvas') && [...document.querySelectorAll('button')].some(b => /^Front$/.test((b.textContent||'').trim()))`);
  if (ok) { loaded = true; break; }
  await sleep(250);
}
check('female anatomy model loads', loaded, loaded ? '' : `hash=${await evaluate('location.hash')} text=${String(await bodyText()).replace(/\n/g, ' | ').slice(0, 120)}`);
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
const beforeSelectShot = frontClip ? await shotBuffer(frontClip) : null;

// Muscle selection on the exposed chest after hiding the tissue (raycast pick), using real input events.
const rect = await canvasClip();
let hitPick = 'no canvas';
const px = rect ? rect.x + rect.width * 0.535 : 0;
const py = rect ? rect.y + rect.height * 0.36 : 0;
if (rect) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 });
  hitPick = 'sent';
}
await sleep(1100);
let pickedText = await bodyText();
const picked = /Origin:/i.test(pickedText) && /Chest|Pectoralis|Deltoid|Serratus/i.test(pickedText);
check('clicking exposed chest selects a chest-area muscle', hitPick === 'sent' && picked, picked ? '' : 'no muscle picked at test point');
// Click the same highlighted muscle again. The view zooms in after selection, so find the
// highlighted green area in the current frame and click its centre.
const beforePng = beforeSelectShot ? decodePng(beforeSelectShot) : null;
const selectedShot = frontClip ? await shotBuffer(frontClip) : null;
const selectedPng = selectedShot ? decodePng(selectedShot) : null;
const centroid = selectedPng ? highlightCentroid(selectedPng) : null;
const tx = rect && centroid ? rect.x + centroid.x / 2 : 0;
const ty = rect && centroid ? rect.y + centroid.y / 2 : 0;
if (rect && centroid) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tx, y: ty });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: tx, y: ty, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: tx, y: ty, button: 'left', clickCount: 1 });
}
await sleep(1300);
const deselectedText = await bodyText();
const afterHeading = await evaluate(`document.querySelector('main h2')?.textContent ?? ''`);
const cleared = /Select a muscle on the model/i.test(deselectedText) && !/Origin:/i.test(deselectedText);
check('clicking the same muscle again clears the selection and highlight', cleared, cleared ? '' : `detail panel still open: ${afterHeading} centroid=${JSON.stringify(centroid)}`);
const afterShot = frontClip ? await shotBuffer(frontClip) : null;
if (afterShot) writeFileSync(join(OUT, 'e2e-anatomy-after-deselect.png'), afterShot);
if (cleared && beforePng && selectedPng) {
  const afterPng = decodePng(afterShot);
  const afterHighlight = highlightCentroid(afterPng);
  const beforeHighlight = highlightCentroid(beforePng);
  const diffBefore = meanDiff(beforePng, afterPng);
  const diffSelected = meanDiff(selectedPng, afterPng);
  const sameGreen = Math.abs((afterHighlight?.n ?? 0) - (beforeHighlight?.n ?? 0)) <= 10;
  check('deselect removes the highlight and restores the original view', sameGreen && diffBefore < 1 && diffBefore < diffSelected, `greenPixels before=${beforeHighlight?.n ?? 0} selected=${highlightCentroid(selectedPng)?.n ?? 0} after=${afterHighlight?.n ?? 0} diffBefore=${diffBefore.toFixed(2)} diffSelected=${diffSelected.toFixed(2)}`);
} else {
  check('deselect removes the highlight and restores the original view', false, 'no screenshots');
}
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

// Remove the temporary guest account created for this check.
const guestCleanup = await evaluate(`(async () => { const r = await fetch('/api/me', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm: 'DELETE' }) }); return r.status; })()`);
console.log('guest cleanup:', guestCleanup);
console.log('console/network errors:', errors.length ? errors.slice(0, 5).join(' || ') : 'none');
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed.`);
ws.close();
chrome.kill();
process.exit(results.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
