// Procedural jewelry: everything is modelled here from three.js primitives, so there are no outside assets or licenses.
// Units are metres at "display scale" (a ring is ~6 cm across so it reads in a case or in your hand).
import * as THREE from 'three';
import type { Gem, Metal } from './products';

const METAL: Record<Metal, number> = { gold: 0xffc94d, rose: 0xe8a98f, silver: 0xe6e8ec };
const GEM: Record<Gem, number> = { diamond: 0xe8f6ff, sapphire: 0x2457e6, ruby: 0xd0143c, emerald: 0x12a85a };
const metalCache = new Map<Metal, THREE.MeshStandardMaterial>();
const gemCache = new Map<Gem, THREE.MeshPhysicalMaterial>();
export const metalMat = (m: Metal) => { let x = metalCache.get(m); if (!x) { x = new THREE.MeshStandardMaterial({ color: METAL[m], roughness: 0.18, metalness: 1 }); metalCache.set(m, x); } return x; };
export const gemMat = (g: Gem) => { let x = gemCache.get(g); if (!x) { x = new THREE.MeshPhysicalMaterial({ color: GEM[g], roughness: 0.02, metalness: 0.1, envMapIntensity: 2.4, clearcoat: 1, flatShading: true }); gemCache.set(g, x); } return x; };

// A brilliant-ish cut: pavilion point, girdle, crown, flat table. 8 sides + flat shading = cheap and sparkly.
const gemGeo = new THREE.LatheGeometry([[0, -0.62], [0.78, 0], [0.82, 0.06], [0.52, 0.3], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
const stick = (r0: number, r1: number, h: number) => new THREE.CylinderGeometry(r0, r1, h, 8);

function gem(g: Gem, r: number): THREE.Mesh { const m = new THREE.Mesh(gemGeo, gemMat(g)); m.scale.setScalar(r); m.name = 'gem'; return m; }

/** US ring size to inner radius in metres (display scale 3x real). */
export const ringInnerRadius = (size: number) => ((11.63 + 0.8128 * size) / 2 / 1000) * 3;

export function buildRing(metal: Metal, g: Gem, size = 7): THREE.Group {
  const grp = new THREE.Group(), mm = metalMat(metal);
  const ri = ringInnerRadius(size), tube = 0.0045;
  const band = new THREE.Mesh(new THREE.TorusGeometry(ri + tube, tube, 12, 40), mm); band.name = 'band'; grp.add(band);
  const top = ri + tube * 2;
  const stone = gem(g, 0.0125); stone.position.y = top + 0.012; stone.name = 'gem'; grp.add(stone);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, p = new THREE.Mesh(stick(0.0011, 0.0016, 0.02), mm);
    p.position.set(Math.cos(a) * 0.0105, top + 0.008, Math.sin(a) * 0.0105); grp.add(p);
  }
  grp.rotation.x = 0; return grp; // ring plane is XY, so it faces the viewer; stone is on top
}

export function buildPendant(metal: Metal, g: Gem): THREE.Group {
  const grp = new THREE.Group(), mm = metalMat(metal);
  const pts: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = Math.PI * (0.15 + 0.7 * t); pts.push(new THREE.Vector3(Math.cos(a) * 0.075, 0.07 - Math.sin(a) * 0.1, 0)); }
  grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.002, 5), mm));
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0012, 6, 14), mm); bail.position.set(0, -0.03, 0); grp.add(bail);
  const stone = gem(g, 0.016); stone.rotation.x = 0; stone.scale.set(0.016, 0.022, 0.016); stone.position.set(0, -0.05, 0); grp.add(stone);
  return grp;
}

export function buildStuds(metal: Metal, g: Gem): THREE.Group {
  const grp = new THREE.Group(), mm = metalMat(metal);
  for (const sx of [-1, 1]) {
    const e = new THREE.Group(); e.position.x = sx * 0.032;
    e.add(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.003, 16), mm));
    const s = gem(g, 0.0095); s.position.y = 0.007; e.add(s); grp.add(e);
  }
  return grp;
}

export function buildBangle(metal: Metal, g: Gem): THREE.Group {
  const grp = new THREE.Group(), mm = metalMat(metal), R = 0.034;
  grp.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.0035, 10, 48), mm));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI - Math.PI / 2 + Math.PI / 14; const s = gem(g, 0.0055); s.position.set(Math.cos(a + Math.PI / 2) * R, Math.sin(a + Math.PI / 2) * R, 0.0035); s.rotation.x = Math.PI / 2; grp.add(s); }
  return grp;
}

export function buildPiece(type: string, metal: Metal, g: Gem, size = 7): THREE.Group {
  switch (type) { case 'ring': return buildRing(metal, g, size); case 'pendant': return buildPendant(metal, g); case 'studs': return buildStuds(metal, g); default: return buildBangle(metal, g); }
}

export function disposeGroup(o: THREE.Object3D) {
  o.traverse(c => { const m = c as THREE.Mesh; if (m.geometry && m.geometry !== gemGeo) m.geometry.dispose(); });
}
