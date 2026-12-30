// Realism layer. One switch (real on/off) so Josh can compare before/after in the headset.
// Real = Poly Haven studio HDRI (CC0) for reflections, tuned PBR metals with a faint brushed grain, faceted physical gems.
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Gem, Metal } from './products';

export const look = { real: true };
const listeners: (() => void)[] = [];
export const onLookChange = (f: () => void) => listeners.push(f);

// ---- environments ----
export interface Envs { basic: THREE.Texture; hdri: THREE.Texture }
export async function makeEnvs(renderer: THREE.WebGLRenderer, base: string): Promise<Envs> {
  const pm = new THREE.PMREMGenerator(renderer);
  const basic = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  let hdri = basic;
  try { const t = await new HDRLoader().loadAsync(base + 'hdr/studio_small_09_1k.hdr'); t.mapping = THREE.EquirectangularReflectionMapping; hdri = pm.fromEquirectangular(t).texture; t.dispose(); }
  catch (e) { console.warn('HDRI failed, using basic environment', e); }
  pm.dispose(); return { basic, hdri };
}

// ---- metals ----
// Reflectance colours per alloy (approximate F0 values; placeholders good enough to read as gold / silver / rose / platinum).
const METAL_REAL: Record<string, number> = {
  gold: 0xffc561, rose: 0xf2a285, silver: 0xf0eee8, white: 0xe9e9e4, platinum: 0xd9dadc,
  gold10: 0xe9b64f, gold14: 0xf5bf58, gold18: 0xffc561, sterling: 0xf0eee8,
};
const METAL_BASIC: Record<string, number> = { gold: 0xffc94d, rose: 0xe8a98f, silver: 0xe6e8ec };
let grain: THREE.CanvasTexture | null = null;
function brushed() {
  if (grain) return grain;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(70,70,70)'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const v = 55 + Math.random() * 45; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(Math.random() * 256, Math.random() * 256, 30 + Math.random() * 120, 1); }
  grain = new THREE.CanvasTexture(c); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; return grain;
}
export type Finish = 'polished' | 'matte' | 'hammered';
interface MetalKey { m: string; finish: Finish }
const metalCache = new Map<string, { mat: THREE.MeshStandardMaterial; k: MetalKey }>();
function configMetal(mat: THREE.MeshStandardMaterial, k: MetalKey) {
  const wasMap = !!mat.roughnessMap;
  if (!look.real) { mat.color.set(METAL_BASIC[k.m] ?? METAL_REAL[k.m] ?? 0xffc94d); mat.roughness = 0.18; mat.roughnessMap = null; mat.envMapIntensity = 1; }
  else {
    mat.color.set(METAL_REAL[k.m] ?? 0xffc561); mat.roughnessMap = brushed(); mat.envMapIntensity = 1.25;
    mat.roughness = (k.finish === 'matte' ? 0.5 : k.finish === 'hammered' ? 0.3 : 0.12) / 0.27; // the grain averages ~0.27
  }
  if (wasMap !== !!mat.roughnessMap) mat.needsUpdate = true;
}
export function metalMat(m: Metal | string, finish: Finish = 'polished'): THREE.MeshStandardMaterial {
  const key = m + '|' + finish; let e = metalCache.get(key);
  if (!e) { const mat = new THREE.MeshStandardMaterial({ metalness: 1 }); e = { mat, k: { m, finish } }; configMetal(mat, e.k); metalCache.set(key, e); }
  return e.mat;
}

// ---- gems ----
const GEM: Record<Gem, number> = { diamond: 0xf4fbff, sapphire: 0x2457e6, ruby: 0xd0143c, emerald: 0x12a85a };
const GEM_ATT: Record<Gem, number> = { diamond: 0xffffff, sapphire: 0x1233b8, ruby: 0xb00020, emerald: 0x0a8f4a };
const gemCache = new Map<string, { mat: THREE.MeshPhysicalMaterial; g: Gem; hq: boolean }>();
function configGem(mat: THREE.MeshPhysicalMaterial, g: Gem, hq: boolean) {
  const glass = look.real && hq, before = mat.transmission > 0;
  mat.flatShading = true; mat.color.set(look.real && hq && g === 'diamond' ? 0xffffff : GEM[g]); mat.clearcoat = look.real && !hq ? 1 : look.real ? 0 : 1;
  if (!look.real) { mat.transmission = 0; mat.metalness = 0.1; mat.roughness = 0.02; mat.envMapIntensity = 2.4; mat.ior = 1.5; mat.dispersion = 0; mat.side = THREE.FrontSide; }
  else if (!glass) { mat.transmission = 0; mat.metalness = 0.25; mat.roughness = 0.02; mat.envMapIntensity = 3.2; mat.ior = 2.333; mat.dispersion = 0; mat.side = THREE.FrontSide; }
  else {
    mat.transmission = 1; mat.thickness = 0.03; mat.metalness = 0; mat.roughness = 0; mat.ior = 2.333; // three.js caps ior at 2.333 (diamond is 2.417)
    mat.dispersion = g === 'diamond' ? 6 : 2.5; mat.attenuationColor.set(GEM_ATT[g]); mat.attenuationDistance = g === 'diamond' ? 10 : 0.02;
    mat.envMapIntensity = 3.2; mat.specularIntensity = 1; mat.side = THREE.DoubleSide;
  }
  if (before !== mat.transmission > 0) mat.needsUpdate = true;
}
/** hq = transmissive glass with dispersion (heavy; use on one piece at a time). Otherwise a cheap opaque faceted look. */
export function gemMat(g: Gem, hq: boolean): THREE.MeshPhysicalMaterial {
  const key = g + '|' + hq; let e = gemCache.get(key);
  if (!e) { const mat = new THREE.MeshPhysicalMaterial(); e = { mat, g, hq }; configGem(mat, g, hq); gemCache.set(key, e); }
  return e.mat;
}

/** Flip every existing material between the basic and real look in place. */
export function applyLook() {
  metalCache.forEach(e => configMetal(e.mat, e.k)); gemCache.forEach(e => configGem(e.mat, e.g, e.hq));
}
export function setReal(on: boolean) { look.real = on; applyLook(); listeners.forEach(f => f()); }

// ---- contact shadow (cheap blob under a piece) ----
let blob: THREE.CanvasTexture | null = null;
export function contactShadow(size: number): THREE.Mesh {
  if (!blob) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); blob = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.name = 'contact-shadow'; m.renderOrder = 1; return m;
}
