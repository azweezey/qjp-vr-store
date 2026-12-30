// Quality Jewelry Plus: walkable VR showroom. Walk with the stop buttons, point at a piece and pull the trigger to see its price,
// squeeze to pick it up. Buy shows a QR code in the headset (checkout happens on your phone) and opens the checkout page elsewhere.
import './style.css';
import * as THREE from 'three';
import { loadCatalog, money, checkoutUrl, BASE, type Catalog, type Product } from './products';
import { buildPiece, setGemQuality } from './jewelry';
import { look, setReal, onLookChange, makeEnvs, contactShadow, type Envs } from './materials';
import { Panel, drawQR, textTexture, wrap, fontsReady, GOLD, CREAM } from './ui';
import { addXrButton, Pointers } from './xr';

const $ = (id: string) => document.getElementById(id)!;
const W = window as unknown as { __booted?: boolean; __store?: unknown; __showError?: (t: string, d?: string) => void };
W.__booted = true;

const canvas = $('scene') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1); renderer.xr.setFramebufferScaleFactor(0.9);

const scene = new THREE.Scene(); scene.background = new THREE.Color('#050814'); scene.fog = new THREE.Fog('#050814', 9, 22);
let envs: Envs | null = null; const spots: THREE.Object3D[] = [], shadows: THREE.Object3D[] = [], pointFill: THREE.Object3D[] = [];
function applyLook() {
  scene.environment = envs ? (look.real ? envs.hdri : envs.basic) : null; scene.environmentIntensity = look.real ? 0.7 : 0.55;
  spots.forEach(s => s.visible = look.real); shadows.forEach(s => s.visible = look.real); pointFill.forEach(s => s.visible = !look.real);
  items.forEach(it => { it.hq = false; setGemQuality(it.piece, false); });
}
scene.add(new THREE.HemisphereLight('#fff3e2', '#1a140f', 0.9));
const rig = new THREE.Group(); scene.add(rig);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 60); camera.position.set(0, 1.6, 0); rig.add(camera);
const fade = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 8), new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
fade.renderOrder = 999; fade.visible = false; camera.add(fade);
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
resize(); addEventListener('resize', resize);

const loader = new THREE.TextureLoader();
const tex = (name: string, rx: number, ry: number) => { const t = loader.load(BASE + 'tex/' + name); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };

// ---------- room ----------
const ROOM = { x0: -6, x1: 6, z0: -6, z1: 5, h: 3.4 };
function buildRoom() {
  const g = new THREE.Group(); scene.add(g);
  const cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2, w = ROOM.x1 - ROOM.x0, d = ROOM.z1 - ROOM.z0;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex('wood_floor_diff.webp', 5, 5), color: 0xb8aa98, roughness: 0.45 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: 0x0c1020, roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, ROOM.h, cz); g.add(ceil);
  const wallMat = new THREE.MeshStandardMaterial({ map: tex('painted_plaster_wall_diff.webp', 4, 1.2), color: 0x7a7fa8, roughness: 0.9 });
  const mk = (ww: number, x: number, z: number, ry: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, ROOM.h), wallMat); m.position.set(x, ROOM.h / 2, z); m.rotation.y = ry; g.add(m); };
  mk(w, cx, ROOM.z0, 0); mk(w, cx, ROOM.z1, Math.PI); mk(d, ROOM.x0, cz, Math.PI / 2); mk(d, ROOM.x1, cz, -Math.PI / 2);
  // gold skirting along the back wall
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.03), new THREE.MeshStandardMaterial({ color: 0xf5c56b, metalness: 1, roughness: 0.3 })); trim.position.set(cx, 0.03, ROOM.z0 + 0.02); g.add(trim);
  // sign on the back wall
  const signTex = () => textTexture(1536, 426, gg => {
    gg.textAlign = 'center'; gg.fillStyle = GOLD; gg.font = '400 92px Cinzel'; gg.fillText('QUALITY JEWELRY PLUS', 768, 150);
    gg.fillStyle = CREAM; gg.font = 'italic 400 54px "Playfair Display"'; gg.fillText('A virtual showroom', 768, 235);
    gg.font = '400 36px Outfit'; gg.globalAlpha = 0.85; gg.fillText('Point and pull the trigger on a piece to see it · squeeze to pick it up', 768, 320);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.0), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, map: signTex() }));
  sign.position.set(0, 2.8, ROOM.z0 + 0.03); g.add(sign);
  fontsReady.then(() => { const m = sign.material as THREE.MeshBasicMaterial; m.map = signTex(); m.needsUpdate = true; });
  return g;
}

// ---------- cases + pieces ----------
const CASE_X: Record<string, number> = { rings: -3.4, necklaces: 0, earrings: 3.4 }, CASE_Z = -4.2, TOP = 0.82;
interface Item { p: Product; holder: THREE.Group; piece: THREE.Group; home: THREE.Vector3; spin: number; hover: boolean; tag: THREE.Mesh; hq: boolean }
const items: Item[] = [];
const interactiveRoots: THREE.Object3D[] = [];

function tagTexture(p: Product) {
  return textTexture(512, 256, g => {
    g.fillStyle = 'rgba(5,8,20,0.92)'; g.fillRect(0, 0, 512, 256); g.strokeStyle = GOLD; g.lineWidth = 8; g.strokeRect(5, 5, 502, 246);
    g.textAlign = 'center'; g.fillStyle = CREAM; g.font = '400 34px Outfit'; const lines = wrap(g, p.name, 460); lines.slice(0, 2).forEach((l, i) => g.fillText(l, 256, 56 + i * 40));
    g.fillStyle = GOLD; g.font = '400 80px Cinzel'; g.fillText(money(p.price), 256, 178);
    g.fillStyle = p.stock > 0 ? '#9be3a6' : '#ff9a9a'; g.font = '400 28px Outfit'; g.fillText(p.stock > 0 ? (p.stock === 1 ? 'one of a kind' : p.stock + ' in stock') : 'sold', 256, 228);
  });
}

function buildCases(cat: Catalog) {
  const velvet = tex('velour_velvet_diff.webp', 2, 1);
  const wood = new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.5, metalness: 0.1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.1, roughness: 0, metalness: 0, depthWrite: false });
  const frameMat = new THREE.LineBasicMaterial({ color: 0xf5c56b });
  for (const c of cat.cases) {
    const cx = CASE_X[c.id] ?? 0, g = new THREE.Group(); g.position.set(cx, 0, CASE_Z); scene.add(g);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, TOP - 0.02, 0.6), wood); base.position.y = (TOP - 0.02) / 2; g.add(base);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.02, 0.54), new THREE.MeshStandardMaterial({ map: velvet, color: 0x5a1f3a, roughness: 1 })); pad.position.y = TOP - 0.01; g.add(pad);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.42, 0.54), glass); gl.position.y = TOP + 0.21; gl.renderOrder = 5; g.add(gl);
    const fr = new THREE.LineSegments(new THREE.EdgesGeometry(gl.geometry), frameMat); fr.position.copy(gl.position); g.add(fr);
    const title = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.2), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, map: textTexture(768, 128, gg => { gg.textAlign = 'center'; gg.fillStyle = GOLD; gg.font = '400 64px Cinzel'; gg.fillText(c.title.toUpperCase(), 384, 80); }) }));
    title.position.set(0, 1.75, 0.0); g.add(title);
    const spot = new THREE.PointLight(0xffe6c4, 5, 5, 2); spot.position.set(0, 2.2, 0.8); g.add(spot); pointFill.push(spot);
    const sp = new THREE.SpotLight(0xfff0d8, 14, 5, 0.55, 0.7, 2); sp.position.set(0, 2.3, 0.7); sp.target.position.set(0, TOP, -0.04); g.add(sp, sp.target); spots.push(sp);
    const list = cat.products.filter(p => p.case === c.id), step = 1.7 / list.length;
    list.forEach((p, i) => {
      const x = -0.85 + step * (i + 0.5);
      const holder = new THREE.Group(); const piece = buildPiece(p.type, p.metal, p.gem, 7);
      if (p.type === 'pendant') piece.rotation.x = -0.95; else if (p.type === 'studs') piece.rotation.x = 0.7; else if (p.type === 'bangle') piece.rotation.y = 0;
      piece.scale.setScalar(2.1); holder.add(piece);
      const bb = new THREE.Box3().setFromObject(piece); piece.position.y -= bb.min.y; // stand on the velvet
      const home = new THREE.Vector3(x, TOP + 0.005, -0.04); holder.position.copy(home); g.add(holder);
      const sh = contactShadow(0.13); sh.position.set(x, TOP + 0.003, -0.04); g.add(sh); shadows.push(sh);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.06; holder.add(hit);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.125), new THREE.MeshBasicMaterial({ map: tagTexture(p), toneMapped: false })); tag.position.set(x, TOP + 0.03, 0.2); tag.rotation.x = -1.0; g.add(tag);
      const it: Item = { p, holder, piece, home, spin: i * 1.3, hover: false, tag, hq: false };
      holder.userData.select = () => selectItem(it); holder.userData.grab = holder; holder.userData.hover = (on: boolean) => { it.hover = on; };
      items.push(it); interactiveRoots.push(holder);
    });
  }
}

// ---------- stops ----------
interface Stop { id: string; name: string; at: [number, number]; look: [number, number, number] }
const STOPS: Stop[] = [
  { id: 'door', name: 'Welcome', at: [0, 3.4], look: [0, 1.6, -4] },
  { id: 'rings', name: 'Rings', at: [CASE_X.rings, -2.5], look: [CASE_X.rings, 1.0, CASE_Z] },
  { id: 'necklaces', name: 'Necklaces', at: [CASE_X.necklaces, -2.5], look: [CASE_X.necklaces, 1.0, CASE_Z] },
  { id: 'earrings', name: 'Earrings & bangles', at: [CASE_X.earrings, -2.5], look: [CASE_X.earrings, 1.0, CASE_Z] },
  { id: 'design', name: 'Design your own', at: [0, 0.2], look: [0, 1.1, -1.3] },
];
let stop = 0, cat!: Catalog, moving = false;
function placeRig(i: number) {
  const s = STOPS[i]; rig.position.set(s.at[0], 0, s.at[1]);
  rig.rotation.y = Math.atan2(-(s.look[0] - s.at[0]), -(s.look[2] - s.at[1])); yaw = 0; pitch = Math.atan2(1.6 - s.look[1], Math.hypot(s.look[0] - s.at[0], s.look[2] - s.at[1]));
}
async function go(i: number) {
  if (moving || i < 0 || i >= STOPS.length || i === stop) return; moving = true;
  fade.visible = true; const t0 = performance.now();
  await new Promise<void>(res => { const f = () => { const k = Math.min(1, (performance.now() - t0) / 160); (fade.material as THREE.MeshBasicMaterial).opacity = k; k < 1 ? requestAnimationFrame(f) : res(); }; f(); });
  stop = i; placeRig(i); select(null); updateNav();
  const t1 = performance.now();
  await new Promise<void>(res => { const f = () => { const k = Math.min(1, (performance.now() - t1) / 240); (fade.material as THREE.MeshBasicMaterial).opacity = 1 - k; k < 1 ? requestAnimationFrame(f) : res(); }; f(); });
  fade.visible = false; moving = false;
}

// ---------- design-your-own station ----------
function buildDesign(c: Catalog) {
  const g = new THREE.Group(); g.position.set(0, 0, -1.7); scene.add(g);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.9, 32), new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.4, metalness: 0.2 })); ped.position.y = 0.45; g.add(ped);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 32), new THREE.MeshStandardMaterial({ color: 0xf5c56b, metalness: 1, roughness: 0.25 })); cap.position.y = 0.91; g.add(cap);
  const ring = buildPiece('ring', 'gold', 'diamond', 7); ring.position.y = 0.98; ring.scale.setScalar(1.4); g.add(ring); designRing = ring;
  const url = new URL(BASE + 'customizer/', location.origin).toString();
  const p = new Panel(0.9, 0.62, 720, (gg, pp) => {
    pp.background(gg, 720, 496); gg.textAlign = 'center'; gg.fillStyle = GOLD; gg.font = '400 34px Cinzel'; gg.fillText('DESIGN YOUR OWN', 360, 56);
    gg.fillStyle = CREAM; gg.font = 'italic 400 28px "Playfair Display"'; gg.fillText(c.customizer.title + ' · from ' + money(Math.min(...Object.values(c.customizer.metals).map(m => m.delta)) + Math.min(...Object.values(c.customizer.gems).map(m => m.delta)) + c.customizer.base), 360, 98);
    drawQR(gg, url, 40, 130, 330); gg.textAlign = 'left'; gg.fillStyle = CREAM; gg.font = '400 26px Outfit';
    wrap(gg, 'Scan with your phone to pick metal, stone and size and watch the price change. It also runs right here in the headset.', 300).forEach((l, i) => gg.fillText(l, 395, 170 + i * 36));
    gg.fillStyle = GOLD; gg.font = '400 22px Outfit'; gg.fillText(url.replace(/^https?:\/\//, ''), 40, 478);
  });
  p.mesh.position.set(0, 1.55, 0.25); p.mesh.rotation.x = -0.1; g.add(p.mesh);
}
let designRing: THREE.Object3D | null = null;

// ---------- selection / buy ----------
let fpsText = '';
let selected: Item | null = null, qrMode = false;
function select(it: Item | null) { selected = it; qrMode = false; detail.redraw(); domCard(); }
function selectItem(it: Item) { selected = it; qrMode = false; detail.redraw(); domCard(); }
function buy(p: Product) {
  const u = checkoutUrl(cat, p.sku);
  if (renderer.xr.isPresenting) { qrMode = true; detail.redraw(); } else window.open(u, '_blank', 'noopener');
}
const detail = new Panel(0.62, 0.46, 744, (g, p) => {
  p.background(g, 744, 550);
  if (!selected) { g.textAlign = 'center'; g.fillStyle = CREAM; g.font = 'italic 400 34px "Playfair Display"'; g.fillText('Point at a piece and pull the trigger', 372, 275); return; }
  const it = selected, pr = it.p; g.textAlign = 'left';
  if (qrMode) {
    const u = checkoutUrl(cat, pr.sku); drawQR(g, u, 40, 60, 360);
    g.fillStyle = GOLD; g.font = '400 30px Cinzel'; g.fillText('SCAN TO CHECK OUT', 425, 100);
    g.fillStyle = CREAM; g.font = '400 26px Outfit'; wrap(g, 'On your phone: pay, enter your shipping address, done. Nothing is charged in the headset. ' + pr.name + ' · ' + money(pr.price), 290).forEach((l, i) => g.fillText(l, 425, 150 + i * 34));
    p.button(425, 440, 280, 70, 'Back', () => { qrMode = false; detail.redraw(); }); return;
  }
  g.fillStyle = CREAM; g.font = 'italic 400 44px "Playfair Display"'; wrap(g, pr.name, 660).slice(0, 2).forEach((l, i) => g.fillText(l, 42, 80 + i * 50));
  g.fillStyle = GOLD; g.font = '400 84px Cinzel'; g.fillText(money(pr.price), 42, 255);
  g.fillStyle = CREAM; g.font = '400 28px Outfit'; g.globalAlpha = 0.85; g.fillText(pr.blurb + ' ' + pr.sku, 42, 310); g.fillText(pr.stock > 0 ? (pr.stock === 1 ? 'One of a kind' : pr.stock + ' in stock') : 'Sold', 42, 350); g.globalAlpha = 1;
  p.button(42, 400, 320, 100, 'Buy', () => buy(pr), { enabled: pr.stock > 0, active: true, size: 44 });
  p.button(392, 400, 320, 100, 'Close', () => select(null), { size: 40 });
});
detail.mesh.position.set(0.62, 1.2, -0.85); detail.mesh.rotation.y = -0.4; rig.add(detail.mesh);

const nav = new Panel(0.56, 0.26, 672, (g, p) => {
  p.background(g, 672, 312);
  p.button(18, 40, 130, 136, '◀', () => go(stop - 1), { enabled: stop > 0, size: 54 });
  p.button(524, 40, 130, 136, '▶', () => go(stop + 1), { enabled: stop < STOPS.length - 1, size: 54 });
  g.textAlign = 'center'; g.fillStyle = GOLD; g.font = '400 36px Cinzel'; g.fillText((stop + 1) + ' / ' + STOPS.length, 336, 78);
  g.fillStyle = CREAM; g.font = 'italic 400 34px "Playfair Display"'; g.fillText(STOPS[stop].name, 336, 130);
  g.fillStyle = 'rgba(245,240,232,.6)'; g.font = '400 22px Outfit'; g.fillText(fpsText, 336, 170);
  p.button(176, 210, 320, 74, look.real ? 'Realistic: ON' : 'Basic look', () => setReal(!look.real), { active: look.real, size: 26 });
});
nav.mesh.position.set(0, 0.92, -0.62); nav.mesh.rotation.x = -0.75; rig.add(nav.mesh);

// ---------- DOM (phone / desktop) ----------
const card = $('card');
function domCard() {
  if (!selected) { card.classList.remove('show'); return; }
  const p = selected.p; card.classList.add('show');
  card.innerHTML = '<h2></h2><div class="price"></div><p></p><p class="fine2"></p><div class="row"><button id="buy">Buy</button><button class="ghost" id="close">Close</button></div>';
  card.querySelector('h2')!.textContent = p.name; card.querySelector('.price')!.textContent = money(p.price);
  (card.querySelectorAll('p')[0]).textContent = p.blurb + (p.stock === 1 ? ' One of a kind.' : p.stock > 0 ? ' ' + p.stock + ' in stock.' : ' Sold.');
  (card.querySelectorAll('p')[1]).textContent = 'Checkout is a placeholder page for now. ' + p.sku;
  ($('buy') as HTMLButtonElement).disabled = p.stock <= 0; $('buy').onclick = () => buy(p); $('close').onclick = () => select(null);
}
function updateNav() { $('stopname').textContent = (stop + 1) + '/' + STOPS.length + ' · ' + STOPS[stop].name; nav.redraw(); }
const lk = $('look'); const lsync = () => { lk.textContent = look.real ? 'Realistic: on' : 'Realistic: off'; };
lk.onclick = () => setReal(!look.real); onLookChange(() => { lsync(); applyLook(); nav.redraw(); }); lsync();
$('prev').onclick = () => go(stop - 1); $('next').onclick = () => go(stop + 1);
addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(stop + 1); else if (e.key === 'ArrowLeft') go(stop - 1); else if (e.key === 'Escape') select(null); });

// drag to look (desktop / phone)
let yaw = 0, pitch = 0;
{ let d: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!d || renderer.xr.isPresenting) return; yaw += (e.clientX - d.x) * 0.005; pitch = Math.max(-1.1, Math.min(1.1, pitch + (e.clientY - d.y) * 0.005)); d = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', () => { d = null; }); }

// ---------- boot ----------
let pointers: Pointers; let frames = 0, last = performance.now(), fps = 0;
let tPrev = performance.now(), tAll = 0, navCool = 0;
function frame() {
  const nowT = performance.now(), dt = Math.min((nowT - tPrev) / 1000, 0.1); tPrev = nowT; tAll += dt; const t = tAll, xr = renderer.xr.isPresenting;
  frames++; const now = performance.now(); if (now - last >= 500) { fps = Math.round(frames * 1000 / (now - last)); frames = 0; last = now; fpsText = fps + ' fps · ' + renderer.info.render.calls + ' calls'; $('fps').textContent = fpsText; if (xr) nav.redrawIf(fpsText); }
  detail.mesh.visible = nav.mesh.visible = xr;
  if (!xr) camera.rotation.set(-pitch, -yaw, 0, 'YXZ');
  for (const it of items) {
    const sel = selected === it, held = pointers.isHeld(it.holder);
    const want = sel || held; if (want !== it.hq) { it.hq = want; setGemQuality(it.piece, want); } // heavy glass gem only on the selected / held piece
    if (!held) { it.holder.rotation.y += dt * (sel ? 1.2 : 0.35); const s = sel ? 1.5 : it.hover ? 1.2 : 1; it.holder.scale.setScalar(THREE.MathUtils.lerp(it.holder.scale.x, s, 0.2)); it.holder.position.y = it.home.y + (sel ? 0.04 + Math.sin(t * 2) * 0.01 : 0); }
  }
  if (designRing) designRing.rotation.y += dt * 0.6;
  if (xr) {
    navCool -= dt; const s = renderer.xr.getSession();
    if (s && navCool <= 0) for (const src of s.inputSources) { const x = src.gamepad?.axes[2] ?? 0; if (Math.abs(x) > 0.75) { go(stop + (x > 0 ? 1 : -1)); navCool = 0.7; break; } }
  }
  pointers.update(); renderer.render(scene, camera);
}

async function boot() {
  cat = await loadCatalog(); envs = await makeEnvs(renderer, BASE);
  buildRoom(); buildCases(cat); buildDesign(cat);
  pointers = new Pointers(renderer, scene, camera, rig, canvas);
  pointers.targets = [...interactiveRoots, detail.mesh, nav.mesh];
  applyLook(); placeRig(0); updateNav();
  const host = $('xrbtns');
  await addXrButton(renderer, 'immersive-vr', 'Enter VR', host, () => { select(null); }, () => { rig.position.y = 0; });
  renderer.setAnimationLoop(frame);
  document.body.classList.add('ready');
  W.__store = { look, setReal, hqCount: () => items.filter(i => i.hq).length, items: items.length, stops: STOPS.length, go, select: (i: number) => selectItem(items[i]), buy: () => selected && buy(selected.p), get selected() { return selected?.p.sku ?? null; }, get stop() { return stop; }, renderer, detail, nav };
}
boot().catch(e => { console.error(e); W.__showError?.('Could not start the showroom.', (e && (e as Error).stack) || String(e)); });
