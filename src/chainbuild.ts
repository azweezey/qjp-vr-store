// Visual geometry for the Cuban chain: ONE link shape drawn many times with an InstancedMesh (one draw call for the whole chain).
// It is deliberately separate from the weight/price model in chainrules.ts and from any future manufacturing geometry.
// The chain hangs as a vertical loop; links alternate 90 degrees so they interlock, and every link is tilted a little so the curb lies flat.
import * as THREE from 'three';
import { metalMat, type Finish } from './materials';
import { linkDims, type ChainConfig, type ChainEngine } from './chainrules';

const S = 1 / 1000; // real millimetres -> metres (the holder scales it up for display)

/** One link: a tube along an oval centreline, slightly flattened. Long axis = local X. */
export function linkGeo(e: ChainEngine, widthMm: number, light: boolean): THREE.BufferGeometry {
  const d = linkDims(e, { lengthIn: 20, widthMm, metal: '', finish: '', build: '' });
  const a = (d.outerL - d.wire) / 2 * S, b = (d.outerW - d.wire) / 2 * S, n = light ? 18 : 24;
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * a, Math.sin(t) * b, 0); }), true, 'centripetal');
  const g = new THREE.TubeGeometry(curve, n, d.wire / 2 * S, light ? 6 : 8, true);
  g.scale(1, 1, e.link.flatten); g.computeVertexNormals(); return g;
}

export interface ChainBuild { group: THREE.Group; links: THREE.InstancedMesh; radiusM: number; triangles: number }

export function buildChain(e: ChainEngine, c: ChainConfig): ChainBuild {
  const d = linkDims(e, c), group = new THREE.Group(), pitch = d.pitch * S, n = d.count;
  const loop = n * pitch + 4 * pitch;               // loop circumference = the links + the clasp gap at the top
  const R = loop / (2 * Math.PI);
  const geo = linkGeo(e, c.widthMm, n > 120);
  const links = new THREE.InstancedMesh(geo, metalMat(e.metals[c.metal].look, c.finish as Finish), n); links.name = 'chain-links';
  const m = new THREE.Matrix4(), T = new THREE.Vector3(), N = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(), Zr = new THREE.Vector3(), P = new THREE.Vector3();
  const start = 2 * pitch; // leave the top of the loop free for the clasp
  for (let i = 0; i < n; i++) {
    const ang = Math.PI / 2 + (start + (i + 0.5) * pitch) / R;      // angle around the loop, starting at the top
    P.set(Math.cos(ang) * R, Math.sin(ang) * R, 0);
    T.set(-Math.sin(ang), Math.cos(ang), 0); N.set(Math.cos(ang), Math.sin(ang), 0);   // tangent, radial normal (both in the loop plane)
    const roll = (i % 2 ? Math.PI / 2 : 0) + 0.6;                      // alternate 90 degrees to interlock, plus a curb tilt
    Y.copy(N).multiplyScalar(Math.cos(roll)).addScaledVector(Z, Math.sin(roll));
    Zr.copy(N).multiplyScalar(-Math.sin(roll)).addScaledVector(Z, Math.cos(roll));
    m.makeBasis(T, Y, Zr).setPosition(P); links.setMatrixAt(i, m);
  }
  links.instanceMatrix.needsUpdate = true; group.add(links);
  // clasp: a small lobster-style barrel and a jump ring at the top of the loop
  const mat = metalMat(e.metals[c.metal].look, c.finish as Finish), w = c.widthMm * S;
  const barrel = new THREE.Mesh(new THREE.CapsuleGeometry(w * 0.34, w * 1.5, 4, 10), mat); barrel.rotation.z = Math.PI / 2; barrel.position.set(0, R, 0); barrel.name = 'clasp'; group.add(barrel);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.36, w * 0.09, 6, 14), mat); ring.position.set(w * 1.05, R, 0); ring.name = 'clasp-ring'; group.add(ring);
  const tris = (geo.index ? geo.index.count / 3 : 0) * n;
  return { group, links, radiusM: R, triangles: Math.round(tris) };
}
