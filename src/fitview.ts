// Keeps the piece in the part of the screen the menu does not cover (phone, tablet, desktop). The headset ignores all of this.
// The canvas stays full screen; the camera's field of view is mapped onto the free area, so its centre is the centre of that area.
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export function fitView(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, controls: OrbitControls) {
  const centre = new THREE.Vector3(); let radius = 0;
  const rect = (sel: string) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && r.width && r.height ? r : null; };
  function free() {
    const p = rect('#panel'), top = Math.max(rect('.top')?.bottom ?? 0, rect('#xrbtns')?.bottom ?? 0) + 6;
    const side = !!p && p.left > innerWidth * 0.35; // phone held sideways: menu on the right
    const w = side ? p!.left : innerWidth, h = (side || !p ? innerHeight : p.top) - top - 6;
    return { top, w: Math.max(w, 80), h: Math.max(h, 80) };
  }
  function layout() {
    if (renderer.xr.isPresenting) return;
    const f = free();
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = f.w / f.h; camera.setViewOffset(f.w, f.h, 0, -f.top, innerWidth, innerHeight); // also updates the projection
    if (!radius) return;
    const v = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), half = Math.atan(Math.min(v, v * camera.aspect));
    const d = radius / Math.sin(half) * 1.08;
    controls.minDistance = d * 0.5; controls.maxDistance = d * 2.5;
    const dir = camera.position.clone().sub(controls.target).normalize();
    controls.target.copy(centre); camera.position.copy(centre).addScaledVector(dir, d); controls.update();
  }
  addEventListener('resize', layout);
  new ResizeObserver(layout).observe(document.getElementById('panel')!);
  renderer.xr.addEventListener('sessionend', () => setTimeout(layout, 0));
  layout();
  /** Frame a sphere around the piece. Does nothing when the piece has not changed size, so a zoom or spin is kept. */
  return (c: THREE.Vector3, r: number) => { if (Math.abs(r - radius) < 0.002 && c.distanceTo(centre) < 0.002) return; centre.copy(c); radius = r; layout(); };
}
