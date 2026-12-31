// Ring customizer: pick metal, stone and size, price updates from products.json. Phone / desktop use the DOM controls and drag to spin;
// in the headset (VR or Quest 3 passthrough) a floating panel does the same and the ring can be picked up with squeeze.
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadCatalog, BASE, money, checkoutUrl, type Catalog } from './products';
import { quote, normalize, cutsFor, type RingConfig } from './ringrules';
import { disposeGroup, setGemQuality } from './jewelry';
import { buildEngineRing } from './ringbuild';
import { look, setReal, onLookChange, makeEnvs, contactShadow, type Envs } from './materials';
import { Panel, drawQR, wrap, GOLD, CREAM } from './ui';
import { addXrButton, Pointers } from './xr';
import { fitView } from './fitview';

const $ = (id: string) => document.getElementById(id)!;
const W = window as unknown as { __booted?: boolean; __showError?: (t: string, d?: string) => void; __cust?: unknown };
W.__booted = true;

const canvas = $('scene') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
const BG = new THREE.Color('#0a0d1c'), scene = new THREE.Scene(); scene.background = BG;
let envs: Envs | null = null;
// Studio lighting: soft key spot from above-front, cool rim from behind. Reflections come from the HDRI (real) or the basic room (basic).
const key = new THREE.SpotLight(0xfff1dc, 9, 6, 0.45, 0.8, 2); key.position.set(0.5, 2.4, 0.6); key.target.position.set(0, 1.0, -0.8); scene.add(key, key.target);
const rim = new THREE.SpotLight(0xcfe0ff, 5, 6, 0.6, 0.9, 2); rim.position.set(-1, 1.8, -2.4); rim.target.position.set(0, 1.0, -0.8); scene.add(rim, rim.target);
const dir = new THREE.DirectionalLight(0xffffff, 1.4).translateY(3).translateZ(2); scene.add(dir);
function applyLook() {
  scene.environment = envs ? (look.real ? envs.hdri : envs.basic) : null; scene.environmentIntensity = look.real ? 1.1 : 1;
  key.visible = rim.visible = look.real; dir.visible = !look.real; shadow.visible = look.real;
}
const rig = new THREE.Group(); scene.add(rig);
const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 40); camera.position.set(0, 1.25, 0.1); rig.add(camera);

const stand = new THREE.Group(); stand.position.set(0, 0, -0.8); scene.add(stand);
const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 32), new THREE.MeshStandardMaterial({ color: 0x1b1b22, roughness: 0.35, metalness: 0.2 })); ped.position.y = 0.45; stand.add(ped);
const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 32), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.25 })); cap.position.y = 0.91; stand.add(cap);
const shadow = contactShadow(0.3); shadow.position.y = 0.922; stand.add(shadow);
const holder = new THREE.Group(); const HOME = new THREE.Vector3(0, 1.02, 0); holder.position.copy(HOME); holder.scale.setScalar(2.0); stand.add(holder);
const hit = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); holder.add(hit);
holder.userData.grab = holder;

const controls = new OrbitControls(camera, canvas); controls.target.set(0, 1.14, -0.8); controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 0.25; controls.maxDistance = 1.2; controls.update();
const frameOn = fitView(renderer, camera, controls);

let cat!: Catalog, ring: THREE.Group | null = null, qrMode = false, note = '';
const state: RingConfig = { band: 'classic', setting: 'prong', cut: 'round', stone: 'diamond', metal: 'gold14', finish: 'polished', size: 7 };
const E = () => cat.ringEngine;
const quoteNow = () => quote(E(), state);
const url = () => { const q = quoteNow(); return checkoutUrl(cat, E().sku, { ...Object.fromEntries(Object.entries(state).map(([k, v]) => [k, String(v)])), price: String(q.total), weight: String(q.weightG) }); };

// field order shown to the buyer; options for 'cut' depend on the setting (compatibility rules in ringrules.ts)
type Key = keyof RingConfig;
const FIELDS: { key: Key; title: string; opts: () => [string, string][] }[] = [
  { key: 'band', title: 'BAND', opts: () => Object.entries(E().bands).map(([k, v]) => [k, v.label]) },
  { key: 'setting', title: 'SETTING', opts: () => Object.entries(E().settings).map(([k, v]) => [k, v.label]) },
  { key: 'cut', title: 'CUT', opts: () => cutsFor(state.setting).map(k => [k, E().cuts[k].label] as [string, string]) },
  { key: 'stone', title: 'STONE', opts: () => Object.entries(E().stones).map(([k, v]) => [k, v.label]) },
  { key: 'metal', title: 'METAL', opts: () => Object.entries(E().metals).map(([k, v]) => [k, v.label]) },
  { key: 'finish', title: 'FINISH', opts: () => Object.entries(E().finishes).map(([k, v]) => [k, v.label]) },
];
const sizes = () => { const s = E().sizes, a: number[] = []; for (let v = s.min; v <= s.max + 1e-9; v += s.step) a.push(v); return a; };

let framed = false;
function rebuild() {
  if (ring) { holder.remove(ring); disposeGroup(ring); }
  ring = buildEngineRing(E(), state); setGemQuality(ring, true); holder.add(ring);
  if (!framed) { framed = true; holder.updateWorldMatrix(true, true); const s = new THREE.Box3().setFromObject(ring).getBoundingSphere(new THREE.Sphere()); frameOn(s.center, s.radius * 1.1); } // once: a bigger size should look bigger
}
function buy() { if (renderer.xr.isPresenting) { qrMode = true; panel.redraw(); } else window.open(url(), '_blank', 'noopener'); }
function set(k: Key, v: string | number) {
  const n = normalize({ ...state, [k]: v } as RingConfig); Object.assign(state, n.cfg); note = n.note; rebuild(); sync();
}
function step(k: Key, d: number) {
  if (k === 'size') { const all = sizes(), i = all.indexOf(state.size); set('size', all[Math.max(0, Math.min(all.length - 1, i + d))]); return; }
  const f = FIELDS.find(x => x.key === k)!, keys = f.opts().map(o => o[0]), i = keys.indexOf(state[k] as string); set(k, keys[(i + d + keys.length) % keys.length]);
}
const label = (k: Key) => k === 'size' ? String(state.size) : (FIELDS.find(f => f.key === k)!.opts().find(o => o[0] === state[k]) ?? ['', ''])[1];

// ---- headset panel: one stepper row per option ----
const PW = 744, PH = 930;
const panel = new Panel(0.66, 0.66 * PH / PW, PW, (g, p) => {
  p.background(g, PW, PH); g.textAlign = 'left'; if (!cat) return;
  if (qrMode) {
    drawQR(g, url(), 40, 50, 340); g.fillStyle = GOLD; g.font = '400 30px Cinzel'; g.fillText('SCAN TO CHECK OUT', 410, 90);
    g.fillStyle = CREAM; g.font = '400 25px Outfit';
    wrap(g, FIELDS.map(f => label(f.key)).join(', ') + ', size ' + state.size + ' · est. ' + money(quoteNow().total) + '. Pay on your phone; nothing is charged here.', 290).forEach((l, i) => g.fillText(l, 410, 140 + i * 32));
    p.button(410, 500, 290, 80, 'Back', () => { qrMode = false; panel.redraw(); }); return;
  }
  const rows: Key[] = [...FIELDS.map(f => f.key), 'size'];
  rows.forEach((k, i) => {
    const y = 28 + i * 84, title = k === 'size' ? 'SIZE' : FIELDS.find(f => f.key === k)!.title;
    g.textAlign = 'left'; g.fillStyle = GOLD; g.font = '400 22px Cinzel'; g.textBaseline = 'middle'; g.fillText(title, 36, y + 33);
    p.button(190, y, 86, 66, '◀', () => step(k, -1), { size: 30 });
    g.textAlign = 'center'; g.fillStyle = CREAM; g.font = '400 30px Outfit'; g.textBaseline = 'middle'; g.fillText(label(k), 476, y + 35);
    p.button(676 - 86 + 38, y, 86, 66, '▶', () => step(k, 1), { size: 30 });
  });
  const q = quoteNow(); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = GOLD; g.font = '400 80px Cinzel'; g.fillText(money(q.total), 36, 700);
  g.fillStyle = CREAM; g.font = '400 26px Outfit'; g.fillText('about ' + q.weightG + ' g of metal · estimate', 36, 745);
  if (note) { g.fillStyle = '#f5c56b'; g.font = 'italic 400 22px "Playfair Display"'; wrap(g, note, 650).slice(0, 2).forEach((l, i) => g.fillText(l, 36, 785 + i * 26)); }
  p.button(470, 628, 238, 100, 'Buy', buy, { active: true, size: 44 });
  p.button(36, 836, 330, 56, look.real ? 'Realistic: ON' : 'Basic look', () => setReal(!look.real), { active: look.real, size: 22 });
  g.fillStyle = 'rgba(245,240,232,.6)'; g.font = '400 19px Outfit'; g.fillText('Placeholder prices and weights. No charge.', 390, 868);
});
panel.mesh.position.set(0.62, 1.22, -0.72); panel.mesh.rotation.y = -0.5; scene.add(panel.mesh);

// ---- DOM controls (phone / desktop): one select per field + a size slider ----
let syncDom: () => void = () => {};
function sync() { syncDom(); panel.redraw(); }
function initDom() {
  const lk = $('look'); const lsync = () => { lk.textContent = look.real ? 'Realistic: on' : 'Realistic: off'; lk.classList.toggle('ghost', !look.real); };
  lk.onclick = () => setReal(!look.real); onLookChange(() => { lsync(); applyLook(); sync(); }); lsync();
  const host = $('fields'); host.innerHTML = '';
  const sels = FIELDS.map(f => {
    const wrapEl = document.createElement('label'); wrapEl.className = 'fld'; const t = document.createElement('span'); t.textContent = f.title.charAt(0) + f.title.slice(1).toLowerCase();
    const sel = document.createElement('select'); sel.id = 'f-' + f.key; sel.onchange = () => set(f.key, sel.value); wrapEl.append(t, sel); host.append(wrapEl); return { f, sel };
  });
  const sz = $('size') as HTMLInputElement, s = E().sizes; sz.min = String(s.min); sz.max = String(s.max); sz.step = String(s.step); sz.oninput = () => set('size', Number(sz.value));
  syncDom = () => {
    for (const { f, sel } of sels) { const o = f.opts(); sel.innerHTML = ''; for (const [k, l] of o) { const op = document.createElement('option'); op.value = k; op.textContent = l; sel.append(op); } sel.value = state[f.key] as string; }
    $('sizeval').textContent = String(state.size); sz.value = String(state.size);
    const q = quoteNow(); $('price').textContent = money(q.total); $('weight').textContent = '≈ ' + q.weightG + ' g · estimate'; $('note').textContent = note;
  };
  $('buy').onclick = buy;
}

// ---- boot ----
let pointers: Pointers, frames = 0, last = performance.now();
let tPrev = performance.now();
function frame() {
  const now = performance.now(), dt = Math.min((now - tPrev) / 1000, 0.1), xr = renderer.xr.isPresenting; tPrev = now; frames++;
  if (now - last >= 500) { $('fps').textContent = Math.round(frames * 1000 / (now - last)) + ' fps · ' + renderer.info.render.calls + ' calls'; frames = 0; last = now; }
  panel.mesh.visible = xr;
  if (!xr) controls.update();
  if (!pointers.isHeld(holder)) holder.rotation.y += dt * 0.5;
  pointers.update(); renderer.render(scene, camera);
}
async function boot() {
  cat = await loadCatalog(); envs = await makeEnvs(renderer, BASE); applyLook(); state.size = cat.ringEngine.sizes.default;
  pointers = new Pointers(renderer, scene, camera, rig, canvas); pointers.targets = [holder, panel.mesh];
  initDom(); rebuild(); sync();
  const host = $('xrbtns');
  const start = (ar: boolean) => () => { scene.background = ar ? null : BG; renderer.setClearAlpha(ar ? 0 : 1); };
  const end = () => { scene.background = BG; renderer.setClearAlpha(1); };
  await addXrButton(renderer, 'immersive-ar', 'Enter MR (Quest 3)', host, start(true), end);
  await addXrButton(renderer, 'immersive-vr', 'Enter VR', host, start(false), end);
  renderer.setAnimationLoop(frame); document.body.classList.add('ready');
  W.__cust = { camera, controls, look, setReal, state, quote: quoteNow, url, set, step, panel, renderer, get ring() { return ring; } };
}
boot().catch(e => { console.error(e); W.__showError?.('Could not start the customizer.', (e && (e as Error).stack) || String(e)); });
