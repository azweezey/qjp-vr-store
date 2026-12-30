// Visual geometry for the parametric ring: band profile, setting, stone cut. This is the mesh you SEE (display scale 3x real).
// It is deliberately separate from the weight/price model in ringrules.ts and from any future manufacturing geometry.
import * as THREE from 'three';
import type { Gem } from './products';
import { metalMat, gemMat, type Finish } from './materials';
import { innerRadiusMm, type RingConfig, type RingEngine } from './ringrules';

const S = 3 / 1000; // real millimetres -> display metres

/** Comfort-fit band: rounded-rectangle profile revolved around the finger axis (Z). */
export function bandGeo(riM: number, thickM: number, halfM: number, bevelM: number): THREE.BufferGeometry {
  const ro = riM + thickM, pts: THREE.Vector2[] = [];
  const corner = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= 3; i++) { const a = a0 + (i / 3) * Math.PI / 2; pts.push(new THREE.Vector2(cx + Math.cos(a) * bevelM, cy + Math.sin(a) * bevelM)); } };
  corner(riM + bevelM, -halfM + bevelM, Math.PI); corner(ro - bevelM, -halfM + bevelM, -Math.PI / 2);
  corner(ro - bevelM, halfM - bevelM, 0); corner(riM + bevelM, halfM - bevelM, Math.PI / 2);
  pts.push(pts[0].clone());
  const g = new THREE.LatheGeometry(pts, 72); g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g;
}

// ---- stone cuts: lathe profile + facet count + footprint scale (x = across finger, z = along finger) ----
interface CutShape { profile: [number, number][]; segs: number; sx: number; sz: number; rot: number }
const CUTS: Record<string, CutShape> = {
  round:    { profile: [[0, -0.62], [0.42, -0.3], [0.8, -0.02], [0.82, 0.03], [0.7, 0.14], [0.52, 0.3], [0, 0.3]], segs: 16, sx: 1, sz: 1, rot: 0 },
  oval:     { profile: [[0, -0.6], [0.42, -0.3], [0.8, -0.02], [0.82, 0.03], [0.7, 0.14], [0.52, 0.28], [0, 0.28]], segs: 16, sx: 0.78, sz: 1.12, rot: 0 },
  princess: { profile: [[0, -0.72], [0.9, -0.02], [0.92, 0.04], [0.62, 0.3], [0, 0.3]], segs: 4, sx: 0.86, sz: 0.86, rot: Math.PI / 4 },
  emerald:  { profile: [[0, -0.5], [0.75, -0.2], [0.9, -0.04], [0.92, 0.02], [0.84, 0.1], [0.72, 0.2], [0.6, 0.28], [0, 0.28]], segs: 8, sx: 0.72, sz: 1.0, rot: Math.PI / 8 },
};
const geoCache = new Map<string, THREE.BufferGeometry>();
function stoneGeo(cut: string) {
  let g = geoCache.get(cut); if (!g) { const c = CUTS[cut]; g = new THREE.LatheGeometry(c.profile.map(([x, y]) => new THREE.Vector2(x, y)), c.segs); g.rotateY(c.rot); geoCache.set(cut, g); } return g;
}
const stick = (r0: number, r1: number, h: number) => new THREE.CylinderGeometry(r0, r1, h, 8);

/** Half extents of the stone footprint in display metres, for placing prongs / bezel / halo. */
function footprint(cut: string, r: number) { const c = CUTS[cut]; return { rx: r * 0.82 * c.sx * (cut === 'princess' ? 1.1 : 1), rz: r * 0.82 * c.sz * (cut === 'princess' ? 1.1 : 1) }; }

export function buildEngineRing(e: RingEngine, c: RingConfig): THREE.Group {
  const grp = new THREE.Group(), finish = c.finish as Finish, metalKey = e.metals[c.metal].look;
  const mm = metalMat(metalKey, finish), b = e.bands[c.band];
  const ri = innerRadiusMm(c.size) * S, thick = b.thickMm * S, half = b.widthMm * S / 2, ro = ri + thick;
  const band = new THREE.Mesh(bandGeo(ri, thick, half, Math.min(thick, half * 2) * 0.22), mm); band.name = 'band'; grp.add(band);

  const r = 0.0125 * (e.stoneNominalMm / 6.5), shape = CUTS[c.cut], fp = footprint(c.cut, r), y0 = ro;
  const stone = new THREE.Mesh(stoneGeo(c.cut), gemMat(c.stone as Gem, false)); stone.name = 'gem'; stone.userData.gem = c.stone;
  stone.scale.set(r * shape.sx, r, r * shape.sz); stone.position.y = y0 + 0.011; grp.add(stone);

  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0075, 0.007, 12), mm); seat.position.y = y0 + 0.001; grp.add(seat);
  const prongs = (kx: number, kz: number) => {
    const corners = c.cut === 'princess' || c.cut === 'emerald';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4, px = corners ? Math.sign(Math.cos(a)) * fp.rx * 0.98 : Math.cos(a) * fp.rx * kx, pz = corners ? Math.sign(Math.sin(a)) * fp.rz * 0.98 : Math.sin(a) * fp.rz * kz;
      const p = new THREE.Mesh(stick(0.0009, 0.0014, 0.0125), mm); p.position.set(px, y0 + 0.0098, pz); p.rotation.set(-Math.sign(pz) * 0.12, 0, Math.sign(px) * 0.12); grp.add(p);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0011, 8, 6), mm); tip.position.set(px * 0.9, y0 + 0.0162, pz * 0.9); grp.add(tip);
    }
  };

  if (c.setting === 'prong') {
    const basket = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0009, 6, 24), mm); basket.rotation.x = Math.PI / 2; basket.scale.set(fp.rx * 0.95, fp.rz * 0.95, 1); basket.position.y = y0 + 0.0045; grp.add(basket);
    prongs(1.05, 1.05);
  } else if (c.setting === 'bezel') {
    // closed wall hugging the girdle, same facet count as the stone so it follows the shape
    const wall = new THREE.LatheGeometry([[1.0, -0.2], [1.0, 0.1], [0.94, 0.12], [0.9, 0.1], [0.9, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)), shape.segs); wall.rotateY(shape.rot);
    const m = new THREE.Mesh(wall, mm); m.scale.set(r * shape.sx * 1.04, r * 0.9, r * shape.sz * 1.04); m.position.y = y0 + 0.011; grp.add(m);
  } else if (c.setting === 'halo') {
    const n = 18, rx = fp.rx * 1.32, rz = fp.rz * 1.32, hr = 0.0021;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.0015, 40), mm); plate.scale.set(rx + hr * 1.3, 1, rz + hr * 1.3); plate.position.y = y0 + 0.0042; grp.add(plate);
    const halo = new THREE.InstancedMesh(stoneGeo('round'), gemMat('diamond', false), n); halo.name = 'halo';
    const d = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; d.position.set(Math.cos(a) * rx, y0 + 0.0075, Math.sin(a) * rz); d.scale.setScalar(hr); d.updateMatrix(); halo.setMatrixAt(i, d.matrix); }
    grp.add(halo); prongs(1.0, 1.0);
  }
  return grp;
}
