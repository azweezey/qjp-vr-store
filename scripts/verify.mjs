// Headless check: every page loads with no console/page errors, the store + customizer actually render, and
// Enter VR / Enter MR request the right WebXR session (via a stub navigator.xr). Usage: node scripts/verify.mjs <baseUrl> [outDir]
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = (process.argv[2] ?? 'http://127.0.0.1:4331/qjp-vr-store/').replace(/\/?$/, '/');
const out = process.argv[3] ?? 'proof'; fs.mkdirSync(out, { recursive: true });
const exe = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const rep = { base, errors: [], failed: [], checks: [] };
const ok = (name, pass, extra = '') => { rep.checks.push({ name, pass: !!pass, extra }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (extra ? ' · ' + extra : '')); };
async function open(path, stub) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  page.on('console', m => { if (m.type() === 'error') rep.errors.push(path + ': ' + m.text()); });
  page.on('pageerror', e => rep.errors.push(path + ' pageerror: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) rep.failed.push(r.status() + ' ' + r.url()); });
  if (stub) await page.addInitScript(() => { window.__xr = []; Object.defineProperty(navigator, 'xr', { value: { isSessionSupported: async () => true, requestSession: (m, i) => { window.__xr.push({ m, i }); return new Promise(() => {}); }, addEventListener() {}, removeEventListener() {} } }); });
  const r = await page.goto(base + path, { waitUntil: 'load' }); ok(path + ' http 200', r.status() === 200, String(r.status()));
  return page;
}
// landing + checkout
let p = await open(''); ok('landing links', (await p.locator('a.btn').count()) === 2); await p.close();
p = await open('checkout/?sku=QJP-R-001'); await p.waitForSelector('.order b'); ok('checkout shows item', (await p.textContent('.order')).includes('Placeholder Solitaire')); await p.close();
// store
p = await open('store/', true); await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 60000 });
const st = await p.evaluate(() => ({ items: __store.items, stops: __store.stops }));
ok('store built 11 pieces, 5 stops', st.items === 11 && st.stops === 5, JSON.stringify(st));
await p.waitForTimeout(800); await p.screenshot({ path: out + '/store-0-welcome.png' });
for (let i = 1; i <= 4; i++) { await p.click('#next'); await p.waitForTimeout(2500); await p.screenshot({ path: out + '/store-' + i + '.png' }); }
ok('stop navigation reached the last stop', (await p.evaluate(() => __store.stop)) === 4);
await p.click('#prev'); await p.waitForTimeout(700); await p.click('#prev'); await p.waitForTimeout(700); // back to necklaces
await p.evaluate(() => __store.select(4)); await p.waitForTimeout(500); await p.screenshot({ path: out + '/store-selected.png' });
ok('selecting a piece shows its price card', (await p.textContent('#card')).includes('$'), (await p.textContent('#card .price')));
const [pop] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), p.click('#buy')]);
ok('Buy opens checkout page with sku', pop && /checkout\/\?sku=QJP-N-001/.test(pop.url()), pop ? pop.url() : 'no popup');
ok('Enter VR button requests immersive-vr', await (async () => { await p.click('.xrbtn'); return (await p.evaluate(() => window.__xr)).some(x => x.m === 'immersive-vr'); })());
const drawCalls = await p.evaluate(() => __store.renderer.info.render.calls + ' calls, ' + __store.renderer.info.render.triangles + ' tris');
console.log('render stats:', drawCalls);
await p.evaluate(() => __store.select(0)); await p.waitForTimeout(600);
ok('showroom: heavy gem on at most the selected piece', (await p.evaluate(() => __store.hqCount())) === 1);
await p.evaluate(() => __store.select(0)); await p.evaluate(() => __store.setReal(false)); await p.waitForTimeout(300);
ok('showroom realism toggle flips', (await p.evaluate(() => __store.look.real)) === false);
await p.close();
// customizer
p = await open('customizer/', true); await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 60000 });
await p.waitForTimeout(600); await p.screenshot({ path: out + '/cust-default.png' });
const price0 = await p.textContent('#price');
await p.click('#metals button[data-k=rose]'); await p.click('#gems button[data-k=ruby]'); await p.fill('#size', '10'); await p.dispatchEvent('#size', 'input'); await p.waitForTimeout(500);
const price1 = await p.textContent('#price'); await p.screenshot({ path: out + '/cust-rose-ruby.png' });
// rules: base 900 + rose 50 + ruby 400 + size>=10 extra 40 = 1390 ; default gold/diamond/7 = 900+0+700 = 1600
ok('price rules (default $1,600, rose+ruby+size10 $1,390)', price0 === '$1,600' && price1 === '$1,390', price0 + ' -> ' + price1);
const [pop2] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), p.click('#buy')]);
ok('customizer Buy opens checkout with options', pop2 && /metal=rose/.test(pop2.url()) && /gem=ruby/.test(pop2.url()), pop2 ? pop2.url() : 'none');
const btns = await p.locator('.xrbtn').allTextContents(); ok('MR + VR buttons present', btns.length === 2, btns.join(' | '));
await p.click('.xrbtn >> text=Enter MR'); ok('Enter MR requests immersive-ar', (await p.evaluate(() => window.__xr)).some(x => x.m === 'immersive-ar'));
// realism: toggle flips look + transmissive gem only in Real mode
const lk = await p.evaluate(async () => { const a = __cust.look.real, tx = () => { let t = 0; __cust.ring.traverse(o => { if (o.name === 'gem') t = o.material.transmission; }); return t; }; const real = tx(); __cust.setReal(false); const b = __cust.look.real, basic = tx(); __cust.setReal(true); return { a, b, real, basic }; });
ok('customizer realism toggle (real: glass gem, basic: opaque gem)', lk.a === true && lk.b === false && lk.real === 1 && lk.basic === 0, JSON.stringify(lk));
await p.click('#look'); ok('DOM toggle button flips look', (await p.evaluate(() => __cust.look.real)) === false && (await p.textContent('#look')).includes('off'));
await p.close();
ok('no console/page errors', rep.errors.length === 0, rep.errors.join(' || '));
ok('no failed requests', rep.failed.length === 0, rep.failed.join(' || '));
fs.writeFileSync(out + '/report.json', JSON.stringify(rep, null, 1)); await browser.close();
process.exit(rep.checks.every(c => c.pass) ? 0 : 1);
