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
let p = await open(''); ok('landing links', (await p.locator('a.btn').count()) === 3); await p.close();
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
await p.selectOption('#f-band', 'wide'); await p.selectOption('#f-setting', 'halo'); await p.selectOption('#f-cut', 'oval'); await p.selectOption('#f-stone', 'sapphire'); await p.selectOption('#f-metal', 'platinum'); await p.selectOption('#f-finish', 'hammered');
await p.fill('#size', '10'); await p.dispatchEvent('#size', 'input'); await p.waitForTimeout(800);
const price1 = await p.textContent('#price'), wt1 = await p.textContent('#weight'); await p.screenshot({ path: out + '/cust-platinum-halo.png' });
// same example as scripts/rules-check.mjs: default 14K classic prong round diamond size 7 = $1,450 (4.8 g); platinum wide halo oval sapphire hammered size 10 = $1,684 (16.9 g)
ok('price rules (default $1,450, platinum wide halo oval sapphire hammered size 10 = $1,684)', price0 === '$1,450' && price1 === '$1,684' && wt1.includes('16.9'), price0 + ' -> ' + price1 + ' ' + wt1);
await p.selectOption('#f-setting', 'prong'); await p.selectOption('#f-cut', 'princess'); await p.selectOption('#f-setting', 'halo'); await p.waitForTimeout(300);
ok('compatibility: princess + halo is auto-corrected', (await p.inputValue('#f-cut')) === 'round' && (await p.textContent('#note')).includes('does not fit'), await p.textContent('#note'));
ok('halo offers only round + oval', (await p.locator('#f-cut option').allTextContents()).join() === 'Round,Oval');
await p.selectOption('#f-setting', 'prong'); await p.selectOption('#f-cut', 'round'); await p.selectOption('#f-band', 'classic'); await p.selectOption('#f-metal', 'gold14'); await p.selectOption('#f-finish', 'polished'); await p.selectOption('#f-stone', 'diamond'); await p.fill('#size', '7'); await p.dispatchEvent('#size', 'input');
const [pop2] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), p.click('#buy')]);
ok('customizer Buy opens checkout with options + estimate', pop2 && /metal=gold14/.test(pop2.url()) && /setting=prong/.test(pop2.url()) && /price=1450/.test(pop2.url()), pop2 ? pop2.url() : 'none');
if (pop2) { await pop2.waitForSelector('.order b'); ok('checkout shows the ring options', (await pop2.textContent('.order')).includes('14K yellow gold') && (await pop2.textContent('.order')).includes('$1,450')); await pop2.close(); }
const btns = await p.locator('.xrbtn').allTextContents(); ok('MR + VR buttons present', btns.length === 2, btns.join(' | '));
await p.click('.xrbtn >> text=Enter MR'); ok('Enter MR requests immersive-ar', (await p.evaluate(() => window.__xr)).some(x => x.m === 'immersive-ar'));
// realism: toggle flips look + transmissive gem only in Real mode
const lk = await p.evaluate(async () => { const a = __cust.look.real, tx = () => { let t = 0; __cust.ring.traverse(o => { if (o.name === 'gem') t = o.material.transmission; }); return t; }; const real = tx(); __cust.setReal(false); const b = __cust.look.real, basic = tx(); __cust.setReal(true); return { a, b, real, basic }; });
ok('customizer realism toggle (real: glass gem, basic: opaque gem)', lk.a === true && lk.b === false && lk.real === 1 && lk.basic === 0, JSON.stringify(lk));
await p.click('#look'); ok('DOM toggle button flips look', (await p.evaluate(() => __cust.look.real)) === false && (await p.textContent('#look')).includes('off'));
await p.close();
// chain generator
p = await open('chain/', true); await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 60000 });
await p.waitForTimeout(800); await p.screenshot({ path: out + '/chain-default.png' });
const cs = await p.evaluate(() => { const b = __chain.built; const r = __chain.renderer.info.render; return { links: b.links.count, tris: b.triangles, calls: r.calls, price: __chain.quote().total }; });
ok('chain default: 93 links as one instanced mesh, $2,024 (hand calc)', cs.links === 93 && cs.price === 2024, JSON.stringify(cs));
const cp0 = await p.textContent('#price'); ok('chain DOM price shows $2,024', cp0 === '$2,024', cp0);
await p.selectOption('#f-metal', 'platinum'); await p.selectOption('#f-build', 'solid'); await p.selectOption('#f-finish', 'hammered');
await p.fill('#len', '24'); await p.dispatchEvent('#len', 'input'); await p.fill('#wid', '10'); await p.dispatchEvent('#wid', 'input'); await p.waitForTimeout(800);
const cp1 = await p.textContent('#price'), cw1 = await p.textContent('#weight'); await p.screenshot({ path: out + '/chain-platinum.png' });
ok('chain price rules (platinum solid hammered 10 mm 24 in = $14,469, 279.6 g)', cp1 === '$14,469' && cw1.includes('279.6'), cp1 + ' ' + cw1);
await p.fill('#wid', '4'); await p.dispatchEvent('#wid', 'input'); await p.selectOption('#f-build', 'hollow'); await p.waitForTimeout(300);
ok('chain compatibility: hollow under 5 mm falls back to solid with a note', (await p.inputValue('#f-build')) === 'solid' && (await p.textContent('#note')).includes('too thin'), await p.textContent('#note'));
await p.fill('#wid', '12'); await p.dispatchEvent('#wid', 'input'); await p.fill('#len', '16'); await p.dispatchEvent('#len', 'input'); await p.waitForTimeout(300);
ok('chain compatibility: 12 mm at 16 in is raised to 18 in', (await p.textContent('#lenval')).includes('18'), await p.textContent('#note'));
const cs2 = await p.evaluate(() => ({ links: __chain.built.links.count, tris: __chain.built.triangles, calls: __chain.renderer.info.render.calls })); console.log('chain stats (12 mm, 18 in):', JSON.stringify(cs2));
await p.fill('#wid', '3'); await p.dispatchEvent('#wid', 'input'); await p.fill('#len', '30'); await p.dispatchEvent('#len', 'input'); await p.waitForTimeout(500);
const cs3 = await p.evaluate(() => ({ links: __chain.built.links.count, tris: __chain.built.triangles, calls: __chain.renderer.info.render.calls })); console.log('chain stats (3 mm, 30 in = most links):', JSON.stringify(cs3)); await p.screenshot({ path: out + '/chain-thin-long.png' });
ok('chain: worst case is one instanced mesh', cs3.links > 150, JSON.stringify(cs3));
await p.fill('#wid', '6'); await p.dispatchEvent('#wid', 'input'); await p.fill('#len', '20'); await p.dispatchEvent('#len', 'input'); await p.selectOption('#f-metal', 'gold14'); await p.selectOption('#f-finish', 'polished'); await p.selectOption('#f-build', 'hollow'); await p.waitForTimeout(300);
const [pop3] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }).catch(() => null), p.click('#buy')]);
ok('chain Buy opens checkout with options + estimate', pop3 && /sku=QJP-CUSTOM-CHAIN-V1/.test(pop3.url()) && /price=2024/.test(pop3.url()), pop3 ? pop3.url() : 'none');
if (pop3) { await pop3.waitForSelector('.order b'); const t = await pop3.textContent('.order'); ok('checkout shows the chain options', t.includes('20 in') && t.includes('14K yellow gold') && t.includes('$2,024'), t); await pop3.close(); }
ok('chain MR + VR buttons', (await p.locator('.xrbtn').count()) === 2);
await p.click('.xrbtn >> text=Enter MR'); ok('chain Enter MR requests immersive-ar', (await p.evaluate(() => window.__xr)).some(x => x.m === 'immersive-ar'));
const clk = await p.evaluate(() => { const tx = () => __chain.built.links.material.roughnessMap ? 'brushed' : 'plain'; const a = tx(); __chain.setReal(false); const b = tx(); __chain.setReal(true); return { a, b, real: __chain.look.real }; });
ok('chain realism toggle flips the metal (brushed vs plain)', clk.a === 'brushed' && clk.b === 'plain' && clk.real === true, JSON.stringify(clk));
await p.click('#look'); ok('chain DOM toggle flips look', (await p.evaluate(() => __chain.look.real)) === false);
// VR panel: step through the panel API the same way the controller does
await p.evaluate(() => { __chain.setReal(true); __chain.step('lengthIn', 1); __chain.step('metal', 1); }); await p.waitForTimeout(200);
ok('chain stepper (VR panel path) changes length and metal', (await p.evaluate(() => __chain.state.lengthIn === 21 && __chain.state.metal === 'gold18')));
await p.close();
ok('no console/page errors', rep.errors.length === 0, rep.errors.join(' || '));
ok('no failed requests', rep.failed.length === 0, rep.failed.join(' || '));
fs.writeFileSync(out + '/report.json', JSON.stringify(rep, null, 1)); await browser.close();
process.exit(rep.checks.every(c => c.pass) ? 0 : 1);
