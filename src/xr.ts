// Shared WebXR plumbing: session buttons, controller rays, and one pointer model for headset / mouse / touch.
// An object is interactive when userData has select(uv, hit), move(uv|null) or grab.
import * as THREE from 'three';

export type Mode = 'immersive-vr' | 'immersive-ar';

/** Adds an "Enter VR/MR" button next to `host` when the browser supports the mode; shows nothing otherwise. */
export async function addXrButton(renderer: THREE.WebGLRenderer, mode: Mode, label: string, host: HTMLElement, onStart: (s: XRSession) => void, onEnd: () => void): Promise<HTMLButtonElement | null> {
  const xr = navigator.xr; if (!xr) return null;
  let ok = false; try { ok = await xr.isSessionSupported(mode); } catch { ok = false; }
  if (!ok) return null;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'xrbtn'; b.textContent = label; host.appendChild(b);
  b.onclick = async () => {
    try {
      const s = await xr.requestSession(mode, { optionalFeatures: ['local-floor', 'hand-tracking', 'anchors', 'hit-test'] });
      s.addEventListener('end', () => { document.body.classList.remove('in-xr'); onEnd(); });
      await renderer.xr.setSession(s); document.body.classList.add('in-xr'); onStart(s);
    } catch (e) { b.textContent = 'Could not start: ' + (e as Error).message; }
  };
  return b;
}

type Userish = { select?: (uv: THREE.Vector2, hit: THREE.Intersection) => void; move?: (uv: THREE.Vector2 | null) => void; grab?: THREE.Object3D; hover?: (on: boolean) => void };
const ud = (o: THREE.Object3D): Userish => o.userData as Userish;
function interactive(o: THREE.Object3D | null): THREE.Object3D | null { while (o) { const u = ud(o); if (u.select || u.move || u.grab || u.hover) return o; o = o.parent; } return null; }

export class Pointers {
  targets: THREE.Object3D[] = [];
  private ray = new THREE.Raycaster(); private hovered: THREE.Object3D | null = null;
  controllers: THREE.Group[] = []; private held = new Map<THREE.Object3D, { obj: THREE.Object3D; parent: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion; scale: THREE.Vector3 }>();
  onGrabEnd?: (obj: THREE.Object3D) => void;
  constructor(private renderer: THREE.WebGLRenderer, _scene: THREE.Scene, private camera: THREE.Camera, rig: THREE.Object3D, dom: HTMLElement) {
    for (let i = 0; i < 2; i++) {
      const c = renderer.xr.getController(i);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xf5c56b, transparent: true, opacity: 0.6 }));
      line.scale.z = 3; line.name = 'ray'; c.add(line);
      c.addEventListener('selectstart', () => this.fire(c)); c.addEventListener('squeezestart', () => this.grab(c)); c.addEventListener('squeezeend', () => this.release(c));
      rig.add(c); this.controllers.push(c);
    }
    // mouse / touch: tap or click to select; drag is handled by the page (look around / orbit)
    let down: { x: number; y: number } | null = null;
    dom.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    dom.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && !renderer.xr.isPresenting) this.fireMouse(e, dom); down = null; });
    dom.addEventListener('pointermove', e => { if (!renderer.xr.isPresenting && e.buttons === 0) this.hoverMouse(e, dom); });
  }
  private cast(origin: THREE.Object3D | null, ndc?: THREE.Vector2) {
    if (origin) { const m = new THREE.Matrix4().extractRotation(origin.matrixWorld); this.ray.ray.origin.setFromMatrixPosition(origin.matrixWorld); this.ray.ray.direction.set(0, 0, -1).applyMatrix4(m); }
    else this.ray.setFromCamera(ndc!, this.camera);
    this.ray.far = 12;
    const hits = this.ray.intersectObjects(this.targets, true);
    for (const h of hits) { const o = interactive(h.object); if (o) return { o, h }; if ((h.object.userData as { block?: boolean }).block) break; }
    return null;
  }
  private fire(c: THREE.Object3D) { const r = this.cast(c); if (r) this.use(r.o, r.h); }
  private use(o: THREE.Object3D, h: THREE.Intersection) { ud(o).select?.(h.uv ?? new THREE.Vector2(), h); }
  private ndc(e: PointerEvent, dom: HTMLElement) { const r = dom.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
  private fireMouse(e: PointerEvent, dom: HTMLElement) { const r = this.cast(null, this.ndc(e, dom)); if (r) this.use(r.o, r.h); }
  private hoverMouse(e: PointerEvent, dom: HTMLElement) { const r = this.cast(null, this.ndc(e, dom)); this.setHover(r); dom.style.cursor = r ? 'pointer' : 'grab'; }
  private setHover(r: { o: THREE.Object3D; h: THREE.Intersection } | null) {
    const o = r?.o ?? null;
    if (this.hovered && this.hovered !== o) { ud(this.hovered).move?.(null); ud(this.hovered).hover?.(false); }
    if (o) { ud(o).move?.(r!.h.uv ?? null); if (o !== this.hovered) ud(o).hover?.(true); }
    this.hovered = o;
  }
  private grab(c: THREE.Group) {
    if (this.held.has(c)) return; const r = this.cast(c); if (!r) return;
    const o = ud(r.o).grab ?? null; if (!o) return;
    this.held.set(c, { obj: o, parent: o.parent!, pos: o.position.clone(), quat: o.quaternion.clone(), scale: o.scale.clone() });
    c.attach(o);
  }
  private release(c: THREE.Group) {
    const h = this.held.get(c); if (!h) return; this.held.delete(c);
    h.parent.add(h.obj); h.obj.position.copy(h.pos); h.obj.quaternion.copy(h.quat); h.obj.scale.copy(h.scale); this.onGrabEnd?.(h.obj);
  }
  isHeld(o: THREE.Object3D) { for (const h of this.held.values()) if (h.obj === o) return true; return false; }
  /** Call each frame: hover highlight for controller rays. */
  update() {
    if (!this.renderer.xr.isPresenting) return;
    let best: { o: THREE.Object3D; h: THREE.Intersection } | null = null;
    for (const c of this.controllers) { const r = this.cast(c); const line = c.getObjectByName('ray'); if (line) line.scale.z = r ? r.h.distance : 3; if (r && !best) best = r; }
    this.setHover(best);
  }
}
