// Procedural jewelry: everything is modelled here from three.js primitives, so there are no outside assets or licenses.
// Units are metres at "display scale" (a ring is ~6 cm across so it reads in a case or in your hand).
import * as THREE from 'three';
import type { Gem, Metal } from './products';
import { metalMat, gemMat, look } from './materials';
export { metalMat, gemMat };

// Brilliant-ish round cut: culet, pavilion (two tiers), girdle, crown (two tiers), flat table. 16 sides + flat shading = facets that flash.
const gemGeo = new THREE.LatheGeometry([[0, -0.62], [0.42, -0.3], [0.8, -0.02], [0.82, 0.03], [0.7, 0.14], [0.52, 0.3], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
const stick = (r0: number, r1: number, h: number) => new THREE.CylinderGeometry(r0, r1, h, 8);

function gem(g: Gem, r: number): THREE.Mesh { const m = new THREE.Mesh(gemGeo, gemMat(g, false)); m.scale.setScalar(r); m.name = 'gem'; m.userData.gem = g; return m; }

/** Swap every gem in a piece between the heavy glass material (hq) and the cheap one. Call for the held/selected piece only. */
export function setGemQuality(o: THREE.Object3D, hq: boolean) {
  o.traverse(c => { const m = c as THREE.Mesh; if (m.name === 'gem' && m.userData.gem) m.material = gemMat(m.userData.gem as Gem, hq); });
}
/** Re-apply materials after the real/basic switch (cheap: pieces are rebuilt by the pages anyway). */
export const isReal = () => look.real;

/** US ring size to inner radius in metres (display scale 3x real). */
export const ringInnerRadius = (size: number) => ((11.63 + 0.8128 * size) / 2 / 1000) * 3;

/** Comfort-fit band: a rounded-rectangle profile revolved around the finger axis (Z), so the edges are bevelled, not razor sharp. */
function bandGeo(ri: number, thick = 0.0075, half = 0.0042, bevel = 0.0016): THREE.BufferGeometry {
  const ro = ri + thick, pts: THREE.Vector2[] = [];
  const corner = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= 3; i++) { const a = a0 + (i / 3) * Math.PI / 2; pts.push(new THREE.Vector2(cx + Math.cos(a) * bevel, cy + Math.sin(a) * bevel)); } };
  corner(ri + bevel, -half + bevel, Math.PI);          // inner, bottom
  corner(ro - bevel, -half + bevel, -Math.PI / 2);     // outer, bottom
  corner(ro - bevel, half - bevel, 0);                 // outer, top
  corner(ri + bevel, half - bevel, Math.PI / 2);       // inner, top
  pts.push(pts[0].clone());
  const g = new THREE.LatheGeometry(pts, 72); g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g;
}

export function buildRing(metal: Metal, g: Gem, size = 7): THREE.Group {
  const grp = new THREE.Group(), mm = metalMat(metal);
  const ri = ringInnerRadius(size), ro = ri + 0.0075;
  const band = new THREE.Mesh(bandGeo(ri), mm); band.name = 'band'; grp.add(band);
  const stone = gem(g, 0.0125); stone.position.y = ro + 0.011; stone.name = 'gem'; grp.add(stone);
  const basket = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0009, 6, 24), mm); basket.rotation.x = Math.PI / 2; basket.position.y = ro + 0.0045; grp.add(basket);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0075, 0.007, 12), mm); seat.position.y = ro + 0.001; grp.add(seat);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, p = new THREE.Mesh(stick(0.0009, 0.0014, 0.0125), mm);
    p.position.set(Math.cos(a) * 0.0102, ro + 0.0098, Math.sin(a) * 0.0102); p.rotation.set(-Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16); grp.add(p);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0011, 8, 6), mm); tip.position.set(Math.cos(a) * 0.0088, ro + 0.0162, Math.sin(a) * 0.0088); grp.add(tip);
  }
  return grp; // ring plane is XY, so it faces the viewer; stone is on top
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
  o.traverse(c => { const m = c as THREE.Mesh; if (m.geometry && m.geometry !== gemGeo && m.name !== "band-shared") m.geometry.dispose(); });
}
