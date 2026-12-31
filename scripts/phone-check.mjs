// Phone check: on the ring and chain pages the piece must sit fully in the free space, not behind the menu or the header.
// Usage: node scripts/phone-check.mjs <baseUrl> [outDir]
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = (process.argv[2] ?? 'http://127.0.0.1:4331/qjp-vr-store/').replace(/\/?$/, '/');
const out = process.argv[3] ?? 'proof'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ALL = [[390, 664], [390, 844], [320, 568], [360, 640], [844, 390], [667, 375], [820, 1180], [1100, 700]];
const SIZES = process.env.SIZES ? process.env.SIZES.split(',').map(s => s.split('x').map(Number)) : ALL; // PAGES=chain SIZES=390x664,320x568 runs a part
let bad = 0;
async function run(path, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 900, isMobile: w < 900 });
  const errs = []; page.on('console', m => m.type() === 'error' && errs.push(m.text())); page.on('pageerror', e => errs.push(e.message));
  if (process.env.STUB) await page.addInitScript(() => Object.defineProperty(navigator, 'xr', { value: { isSessionSupported: async () => true, addEventListener() {}, removeEventListener() {} } }));
  await page.goto(base + path + '/'); await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 60000 }); await page.waitForTimeout(700);
  // STUB: show the headset buttons too. BIG: the biggest ring / longest chain.
  if (process.env.BIG) { await page.evaluate(() => { if (window.__cust) { for (const [k, v] of [['band', 'wide'], ['setting', 'halo'], ['size', 13]]) __cust.set(k, v); } else __chain.set('lengthIn', 30); }); await page.waitForTimeout(500); }
  const r = await page.evaluate(() => {
    const app = window.__cust ?? window.__chain, piece = app.ring ?? app.built.group, cam = app.camera, V = cam.position.constructor;
    cam.updateMatrixWorld(); piece.updateWorldMatrix(true, true);
    const b = { l: 1e9, r: -1e9, t: 1e9, b: -1e9 };
    const add = v => { v.project(cam); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; b.l = Math.min(b.l, x); b.r = Math.max(b.r, x); b.t = Math.min(b.t, y); b.b = Math.max(b.b, y); };
    piece.traverse(o => {
      const p = o.geometry?.attributes?.position; if (!p) return;
      const n = o.isInstancedMesh ? o.count : 1, im = o.matrixWorld.clone(), every = o.isInstancedMesh ? 40 : 5;
      for (let i = 0; i < n; i++) for (let j = 0; j < p.count; j += every) { const v = new V().fromBufferAttribute(p, j); if (o.isInstancedMesh) { o.getMatrixAt(i, im); v.applyMatrix4(im); } add(v.applyMatrix4(o.matrixWorld)); }
    });
    const hits = [];
    for (const s of ['#panel', '.top', '#xrbtns', '#fps']) { const e = document.querySelector(s), c = e.getBoundingClientRect(); if (!c.width || !c.height || getComputedStyle(e).display === 'none') continue; if (b.l < c.right && b.r > c.left && b.t < c.bottom && b.b > c.top) hits.push(s); }
    const buy = document.querySelector('#buy').getBoundingClientRect();
    return { box: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)])), hits, on: b.l >= 0 && b.r <= innerWidth && b.t >= 0 && b.b <= innerHeight, buy: buy.top >= 0 && buy.bottom <= innerHeight, size: Math.round(Math.max(b.r - b.l, b.b - b.t)) };
  });
  const pass = !r.hits.length && r.on && r.buy && r.size >= 70 && !errs.length; if (!pass) bad++;
  console.log((pass ? 'PASS ' : 'FAIL ') + path + ' ' + w + 'x' + h, JSON.stringify(r), errs.join(' | '));
  await page.evaluate(() => (window.__cust ?? window.__chain).renderer.setAnimationLoop(null)); await page.waitForTimeout(150); // software rendering is slow: hold still for the picture
  await page.screenshot({ path: `${out}/${path}-${w}x${h}.png` }); await page.close();
}
const jobs = (process.env.PAGES ?? 'customizer,chain').split(',').flatMap(p => SIZES.map(s => [p, ...s]));
await Promise.all([0, 1].map(async () => { for (let j; (j = jobs.shift());) await run(...j); }));
await browser.close(); process.exit(bad ? 1 : 0);
