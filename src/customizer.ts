// Ring customizer: pick metal, stone and size, price updates from products.json. Phone / desktop use the DOM controls and drag to spin;
// in the headset (VR or Quest 3 passthrough) a floating panel does the same and the ring can be picked up with squeeze.
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadCatalog, BASE, money, customPrice, checkoutUrl, type Catalog, type Metal, type Gem } from './products';
import { buildRing, disposeGroup, setGemQuality } from './jewelry';
import { look, setReal, onLookChange, makeEnvs, contactShadow, type Envs } from './materials';
import { Panel, drawQR, wrap, GOLD, CREAM } from './ui';
import { addXrButton, Pointers } from './xr';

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
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
resize(); addEventListener('resize', resize);

const stand = new THREE.Group(); stand.position.set(0, 0, -0.8); scene.add(stand);
const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 32), new THREE.MeshStandardMaterial({ color: 0x1b1b22, roughness: 0.35, metalness: 0.2 })); ped.position.y = 0.45; stand.add(ped);
const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 32), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.25 })); cap.position.y = 0.91; stand.add(cap);
const shadow = contactShadow(0.3); shadow.position.y = 0.922; stand.add(shadow);
const holder = new THREE.Group(); const HOME = new THREE.Vector3(0, 1.02, 0); holder.position.copy(HOME); holder.scale.setScalar(2.0); stand.add(holder);
const hit = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); holder.add(hit);
holder.userData.grab = holder;

const controls = new OrbitControls(camera, canvas); controls.target.set(0, 0.9, -0.8); controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 0.25; controls.maxDistance = 1.2; controls.update();

let cat!: Catalog, ring: THREE.Group | null = null, qrMode = false;
const state = { metal: 'gold' as Metal, gem: 'diamond' as Gem, size: 7 };
const price = () => customPrice(cat.customizer, state.metal, state.gem, state.size);
const url = () => checkoutUrl(cat, cat.customizer.sku, { metal: state.metal, gem: state.gem, size: String(state.size), price: String(price()) });

function rebuild() {
  if (ring) { holder.remove(ring); disposeGroup(ring); }
  ring = buildRing(state.metal, state.gem, state.size); ring.position.y = 0.0; setGemQuality(ring, true); holder.add(ring);
}
function buy() { if (renderer.xr.isPresenting) { qrMode = true; panel.redraw(); } else window.open(url(), '_blank', 'noopener'); }
function set<K extends keyof typeof state>(k: K, v: (typeof state)[K]) { state[k] = v; rebuild(); sync(); }
const sizes = () => { const s = cat.customizer.sizes, a: number[] = []; for (let v = s.min; v <= s.max + 1e-9; v += s.step) a.push(v); return a; };

// ---- headset panel ----
const panel = new Panel(0.62, 0.52, 744, (g, p) => {
  p.background(g, 744, 624); g.textAlign = 'left'; if (!cat) return;
  if (qrMode) {
    drawQR(g, url(), 40, 50, 340); g.fillStyle = GOLD; g.font = '400 30px Cinzel'; g.fillText('SCAN TO CHECK OUT', 410, 90);
    g.fillStyle = CREAM; g.font = '400 25px Outfit';
    wrap(g, cat.customizer.metals[state.metal].label + ', ' + cat.customizer.gems[state.gem].label + ', size ' + state.size + ' · ' + money(price()) + '. Pay on your phone; nothing is charged here.', 290).forEach((l, i) => g.fillText(l, 410, 140 + i * 32));
    p.button(410, 500, 290, 80, 'Back', () => { qrMode = false; panel.redraw(); }); return;
  }
  const row = (title: string, y: number, names: string[], on: string[], act: (i: number) => void) => {
    g.fillStyle = GOLD; g.font = '400 24px Cinzel'; g.fillText(title, 36, y);
    const w = (744 - 72 - (names.length - 1) * 10) / names.length;
    names.forEach((n, i) => p.button(36 + i * (w + 10), y + 12, w, 66, n, () => act(i), { active: on[i] === 'x', size: 24 }));
  };
  const ms = Object.keys(cat.customizer.metals) as Metal[], gs = Object.keys(cat.customizer.gems) as Gem[];
  row('METAL', 54, ms.map(m => cat.customizer.metals[m].label.replace('Sterling ', '')), ms.map(m => m === state.metal ? 'x' : ''), i => set('metal', ms[i]));
  row('STONE', 164, gs.map(m => cat.customizer.gems[m].label), gs.map(m => m === state.gem ? 'x' : ''), i => set('gem', gs[i]));
  g.fillStyle = GOLD; g.font = '400 24px Cinzel'; g.fillText('SIZE', 36, 274);
  const all = sizes(), idx = all.indexOf(state.size);
  p.button(36, 286, 110, 66, '−', () => set('size', all[Math.max(0, idx - 1)]), { enabled: idx > 0, size: 40 });
  g.fillStyle = CREAM; g.font = '400 40px Cinzel'; g.textAlign = 'center'; g.fillText(String(state.size), 372, 322); g.textAlign = 'left';
  p.button(598, 286, 110, 66, '+', () => set('size', all[Math.min(all.length - 1, idx + 1)]), { enabled: idx < all.length - 1, size: 40 });
  g.fillStyle = GOLD; g.font = '400 84px Cinzel'; g.fillText(money(price()), 36, 458);
  p.button(440, 400, 268, 100, 'Buy', buy, { active: true, size: 44 });
  p.button(36, 490, 330, 56, look.real ? 'Realistic: ON' : 'Basic look', () => setReal(!look.real), { active: look.real, size: 22 });
  g.fillStyle = 'rgba(245,240,232,.6)'; g.font = '400 20px Outfit'; g.fillText('Placeholder prices. No charge.', 36, 590);
});
panel.mesh.position.set(0.55, 1.2, -0.7); panel.mesh.rotation.y = -0.5; scene.add(panel.mesh);

// ---- DOM controls ----
function opts(id: string, entries: [string, string][], cur: () => string, pick: (k: string) => void) {
  const box = $(id); box.innerHTML = '';
  for (const [k, label] of entries) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.k = k; b.onclick = () => pick(k); box.append(b); }
  return () => box.querySelectorAll('button').forEach(b => b.classList.toggle('on', (b as HTMLButtonElement).dataset.k === cur()));
}
let syncDom: () => void = () => {};
function sync() { syncDom(); panel.redraw(); }
function initDom() {
  const lk = $('look'); const lsync = () => { lk.textContent = look.real ? 'Realistic: on' : 'Realistic: off'; lk.classList.toggle('ghost', !look.real); };
  lk.onclick = () => setReal(!look.real); onLookChange(() => { lsync(); applyLook(); sync(); }); lsync();
  const a = opts('metals', Object.entries(cat.customizer.metals).map(([k, v]) => [k, v.label]), () => state.metal, k => set('metal', k as Metal));
  const b = opts('gems', Object.entries(cat.customizer.gems).map(([k, v]) => [k, v.label]), () => state.gem, k => set('gem', k as Gem));
  const sz = $('size') as HTMLInputElement, s = cat.customizer.sizes; sz.min = String(s.min); sz.max = String(s.max); sz.step = String(s.step); sz.value = String(state.size);
  sz.oninput = () => set('size', Number(sz.value));
  syncDom = () => { a(); b(); $('sizeval').textContent = String(state.size); sz.value = String(state.size); $('price').textContent = money(price()); };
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
  cat = await loadCatalog(); envs = await makeEnvs(renderer, BASE); applyLook(); state.size = cat.customizer.sizes.default;
  pointers = new Pointers(renderer, scene, camera, rig, canvas); pointers.targets = [holder, panel.mesh];
  initDom(); rebuild(); sync();
  const host = $('xrbtns');
  const start = (ar: boolean) => () => { scene.background = ar ? null : BG; renderer.setClearAlpha(ar ? 0 : 1); };
  const end = () => { scene.background = BG; renderer.setClearAlpha(1); };
  await addXrButton(renderer, 'immersive-ar', 'Enter MR (Quest 3)', host, start(true), end);
  await addXrButton(renderer, 'immersive-vr', 'Enter VR', host, start(false), end);
  renderer.setAnimationLoop(frame); document.body.classList.add('ready');
  W.__cust = { camera, controls, look, setReal, state, price, url, set, panel, renderer, get ring() { return ring; } };
}
boot().catch(e => { console.error(e); W.__showError?.('Could not start the customizer.', (e && (e as Error).stack) || String(e)); });
