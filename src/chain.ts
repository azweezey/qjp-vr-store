// Cuban chain generator: pick length, width, metal, finish and build; price and weight come from chainEngine in products.json.
// Same shell as the ring customizer: phone/desktop use DOM controls and drag to orbit; in the headset a floating panel does the same and the chain can be picked up with squeeze.
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadCatalog, BASE, money, checkoutUrl, type Catalog } from './products';
import { quote, normalize, type ChainConfig, type ChainEngine } from './chainrules';
import { buildChain, type ChainBuild } from './chainbuild';
import { look, setReal, onLookChange, makeEnvs, contactShadow, type Envs } from './materials';
import { Panel, drawQR, wrap, GOLD, CREAM } from './ui';
import { addXrButton, Pointers } from './xr';
import { fitView } from './fitview';

const $ = (id: string) => document.getElementById(id)!;
const W = window as unknown as { __booted?: boolean; __showError?: (t: string, d?: string) => void; __chain?: unknown };
W.__booted = true;

const canvas = $('scene') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
const BG = new THREE.Color('#0a0d1c'), scene = new THREE.Scene(); scene.background = BG;
let envs: Envs | null = null;
const key = new THREE.SpotLight(0xfff1dc, 9, 6, 0.45, 0.8, 2); key.position.set(0.5, 2.4, 0.6); key.target.position.set(0, 1.2, -0.8); scene.add(key, key.target);
const rim = new THREE.SpotLight(0xcfe0ff, 5, 6, 0.6, 0.9, 2); rim.position.set(-1, 1.8, -2.4); rim.target.position.set(0, 1.2, -0.8); scene.add(rim, rim.target);
const dir = new THREE.DirectionalLight(0xffffff, 1.4).translateY(3).translateZ(2); scene.add(dir);
function applyLook() {
  scene.environment = envs ? (look.real ? envs.hdri : envs.basic) : null; scene.environmentIntensity = look.real ? 1.1 : 1;
  key.visible = rim.visible = look.real; dir.visible = !look.real; shadow.visible = look.real;
}
const rig = new THREE.Group(); scene.add(rig);
const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 40); camera.position.set(0, 1.3, 0.1); rig.add(camera);

const stand = new THREE.Group(); stand.position.set(0, 0, -0.8); scene.add(stand);
const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 32), new THREE.MeshStandardMaterial({ color: 0x1b1b22, roughness: 0.35, metalness: 0.2 })); ped.position.y = 0.45; stand.add(ped);
const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 32), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.25 })); cap.position.y = 0.91; stand.add(cap);
const shadow = contactShadow(0.3); shadow.position.y = 0.922; stand.add(shadow);
// the chain hangs from its clasp, which sits at the holder origin; the loop falls below it
const holder = new THREE.Group(); holder.position.set(0, 1.5, 0); stand.add(holder);
const swing = new THREE.Group(); holder.add(swing);
const hit = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); holder.add(hit);
holder.userData.grab = holder;
const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 1.2, 6), new THREE.MeshStandardMaterial({ color: 0x777788, metalness: 0.6, roughness: 0.4 })); wire.position.y = 0.6; holder.add(wire); // thin hanging wire
const HOME = holder.position.clone(), DISPLAY = 1.3;

const controls = new OrbitControls(camera, canvas); controls.target.set(0, 1.2, -0.8); controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 0.3; controls.maxDistance = 1.5; controls.update();
const frameOn = fitView(renderer, camera, controls);

let cat!: Catalog, built: ChainBuild | null = null, qrMode = false, note = '';
const state: ChainConfig = { lengthIn: 20, widthMm: 6, metal: 'gold14', finish: 'polished', build: 'hollow' };
const E = (): ChainEngine => cat.chainEngine;
const quoteNow = () => quote(E(), state);
const url = () => { const q = quoteNow(); return checkoutUrl(cat, E().sku, { ...Object.fromEntries(Object.entries(state).map(([k, v]) => [k, String(v)])), price: String(q.total), weight: String(q.weightG), links: String(q.links) }); };

type Key = keyof ChainConfig;
const NUM: Key[] = ['lengthIn', 'widthMm'];
const SEL: { key: Key; title: string; opts: () => [string, string][] }[] = [
  { key: 'metal', title: 'METAL', opts: () => Object.entries(E().metals).map(([k, v]) => [k, v.label]) },
  { key: 'finish', title: 'FINISH', opts: () => Object.entries(E().finishes).map(([k, v]) => [k, v.label]) },
  { key: 'build', title: 'BUILD', opts: () => Object.entries(E().construction).map(([k, v]) => [k, v.label]) },
];
const range = (r: { min: number; max: number; step: number }) => { const a: number[] = []; for (let v = r.min; v <= r.max + 1e-9; v += r.step) a.push(Math.round(v * 100) / 100); return a; };
const numRange = (k: Key) => range(k === 'lengthIn' ? E().length : E().width);

function rebuild() {
  if (built) { swing.remove(built.group); built.links.geometry.dispose(); built.links.dispose(); built.group.traverse(o => { const m = o as THREE.Mesh; if (m.name.startsWith('clasp') && m.geometry) m.geometry.dispose(); }); }
  built = buildChain(E(), state); built.group.scale.setScalar(DISPLAY); built.group.position.y = 0; swing.add(built.group);
  // the loop's top (clasp) sits at the holder origin, so shift the group down by the loop radius
  built.group.position.y = -built.radiusM * DISPLAY; holder.position.y = Math.max(HOME.y, 0.95 + built.radiusM * 2 * DISPLAY + 0.04);
  const r = built.radiusM * DISPLAY; if (!renderer.xr.isPresenting) frameOn(new THREE.Vector3(0, holder.position.y - r, -0.8), r + 0.012);
}
function buy() { if (renderer.xr.isPresenting) { qrMode = true; panel.redraw(); } else window.open(url(), '_blank', 'noopener'); }
function set(k: Key, v: string | number) {
  const n = normalize(E(), { ...state, [k]: v } as ChainConfig); Object.assign(state, n.cfg); note = n.note; rebuild(); sync();
}
function step(k: Key, d: number) {
  if (NUM.includes(k)) { const all = numRange(k), i = all.indexOf(state[k] as number); set(k, all[Math.max(0, Math.min(all.length - 1, i + d))]); return; }
  const f = SEL.find(x => x.key === k)!, keys = f.opts().map(o => o[0]), i = keys.indexOf(state[k] as string); set(k, keys[(i + d + keys.length) % keys.length]);
}
const label = (k: Key) => k === 'lengthIn' ? state.lengthIn + ' in' : k === 'widthMm' ? state.widthMm + ' mm' : (SEL.find(f => f.key === k)!.opts().find(o => o[0] === state[k]) ?? ['', ''])[1];

// ---- headset panel ----
const ROWS: [Key, string][] = [['lengthIn', 'LENGTH'], ['widthMm', 'WIDTH'], ['metal', 'METAL'], ['finish', 'FINISH'], ['build', 'BUILD']];
const PW = 744, PH = 840;
const panel = new Panel(0.66, 0.66 * PH / PW, PW, (g, p) => {
  p.background(g, PW, PH); g.textAlign = 'left'; if (!cat) return;
  if (qrMode) {
    drawQR(g, url(), 40, 50, 340); g.fillStyle = GOLD; g.font = '400 30px Cinzel'; g.fillText('SCAN TO CHECK OUT', 410, 90);
    g.fillStyle = CREAM; g.font = '400 25px Outfit';
    wrap(g, ROWS.map(r => label(r[0])).join(', ') + ' · est. ' + money(quoteNow().total) + '. Pay on your phone; nothing is charged here.', 290).forEach((l, i) => g.fillText(l, 410, 140 + i * 32));
    p.button(410, 500, 290, 80, 'Back', () => { qrMode = false; panel.redraw(); }); return;
  }
  ROWS.forEach(([k, title], i) => {
    const y = 28 + i * 84;
    g.textAlign = 'left'; g.fillStyle = GOLD; g.font = '400 22px Cinzel'; g.textBaseline = 'middle'; g.fillText(title, 36, y + 33);
    p.button(190, y, 86, 66, '◀', () => step(k, -1), { size: 30 });
    g.textAlign = 'center'; g.fillStyle = CREAM; g.font = '400 30px Outfit'; g.textBaseline = 'middle'; g.fillText(label(k), 476, y + 35);
    p.button(628, y, 86, 66, '▶', () => step(k, 1), { size: 30 });
  });
  const q = quoteNow(); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = GOLD; g.font = '400 80px Cinzel'; g.fillText(money(q.total), 36, 575);
  g.fillStyle = CREAM; g.font = '400 26px Outfit'; g.fillText('about ' + q.weightG + ' g · ' + q.links + ' links · estimate', 36, 620);
  if (note) { g.fillStyle = '#f5c56b'; g.font = 'italic 400 22px "Playfair Display"'; wrap(g, note, 650).slice(0, 2).forEach((l, i) => g.fillText(l, 36, 660 + i * 26)); }
  p.button(470, 510, 238, 100, 'Buy', buy, { active: true, size: 44 });
  p.button(36, 730, 330, 56, look.real ? 'Realistic: ON' : 'Basic look', () => setReal(!look.real), { active: look.real, size: 22 });
  g.fillStyle = 'rgba(245,240,232,.6)'; g.font = '400 19px Outfit'; g.fillText('Placeholder prices and weights. No charge.', 390, 762);
});
panel.mesh.position.set(0.62, 1.22, -0.72); panel.mesh.rotation.y = -0.5; scene.add(panel.mesh);

// ---- DOM controls ----
let syncDom: () => void = () => {};
function sync() { syncDom(); panel.redraw(); }
function initDom() {
  const lk = $('look'); const lsync = () => { lk.textContent = look.real ? 'Realistic: on' : 'Realistic: off'; lk.classList.toggle('ghost', !look.real); };
  lk.onclick = () => setReal(!look.real); onLookChange(() => { lsync(); applyLook(); sync(); }); lsync();
  const host = $('fields'); host.innerHTML = '';
  const sels = SEL.map(f => {
    const w = document.createElement('label'); w.className = 'fld'; const t = document.createElement('span'); t.textContent = f.title.charAt(0) + f.title.slice(1).toLowerCase();
    const sel = document.createElement('select'); sel.id = 'f-' + f.key; sel.onchange = () => set(f.key, sel.value); w.append(t, sel); host.append(w); return { f, sel };
  });
  const setup = (id: string, r: { min: number; max: number; step: number }, k: Key) => { const el = $(id) as HTMLInputElement; el.min = String(r.min); el.max = String(r.max); el.step = String(r.step); el.oninput = () => set(k, Number(el.value)); return el; };
  const len = setup('len', E().length, 'lengthIn'), wid = setup('wid', E().width, 'widthMm');
  syncDom = () => {
    for (const { f, sel } of sels) { sel.innerHTML = ''; for (const [k, l] of f.opts()) { const op = document.createElement('option'); op.value = k; op.textContent = l; sel.append(op); } sel.value = state[f.key] as string; }
    $('lenval').textContent = state.lengthIn + ' in'; len.value = String(state.lengthIn); $('widval').textContent = state.widthMm + ' mm'; wid.value = String(state.widthMm);
    const q = quoteNow(); $('price').textContent = money(q.total); $('weight').textContent = '≈ ' + q.weightG + ' g · ' + q.links + ' links · estimate'; $('note').textContent = note;
  };
  $('buy').onclick = buy;
}

// ---- boot ----
let pointers: Pointers, frames = 0, last = performance.now(), tPrev = performance.now(), tAll = 0;
function frame() {
  const now = performance.now(), dt = Math.min((now - tPrev) / 1000, 0.1), xr = renderer.xr.isPresenting; tPrev = now; frames++; tAll += dt;
  if (now - last >= 500) { const tr = built ? built.triangles : 0; $('fps').textContent = Math.round(frames * 1000 / (now - last)) + ' fps · ' + renderer.info.render.calls + ' calls · ' + Math.round(tr / 1000) + 'k tris'; frames = 0; last = now; }
  panel.mesh.visible = xr;
  if (!xr) controls.update();
  if (!pointers.isHeld(holder)) swing.rotation.y = Math.sin(tAll * 0.45) * 0.9; // gentle sway so the loop is never edge-on for long
  pointers.update(); renderer.render(scene, camera);
}
async function boot() {
  cat = await loadCatalog(); envs = await makeEnvs(renderer, BASE); applyLook();
  state.lengthIn = cat.chainEngine.length.default; state.widthMm = cat.chainEngine.width.default;
  pointers = new Pointers(renderer, scene, camera, rig, canvas); pointers.targets = [holder, panel.mesh];
  initDom(); rebuild(); sync();
  const host = $('xrbtns');
  const start = (ar: boolean) => () => { scene.background = ar ? null : BG; renderer.setClearAlpha(ar ? 0 : 1); };
  const end = () => { scene.background = BG; renderer.setClearAlpha(1); rebuild(); }; // rebuild re-frames a length picked in the headset
  await addXrButton(renderer, 'immersive-ar', 'Enter MR (Quest 3)', host, start(true), end);
  await addXrButton(renderer, 'immersive-vr', 'Enter VR', host, start(false), end);
  renderer.setAnimationLoop(frame); document.body.classList.add('ready');
  W.__chain = { camera, controls, look, setReal, state, quote: quoteNow, url, set, step, panel, renderer, get built() { return built; } };
}
boot().catch(e => { console.error(e); W.__showError?.('Could not start the chain generator.', (e && (e as Error).stack) || String(e)); });
