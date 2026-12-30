// In-world UI: canvas panels with clickable buttons, in the Mesa Nights label look (night blue, gold, cream, Cinzel/Playfair/Outfit).
import * as THREE from 'three';
import qrcode from 'qrcode-generator';

export const NIGHT = '#050814', CREAM = '#f5f0e8', GOLD = '#f5c56b';
export const fontsReady: Promise<unknown> = (document.fonts && document.fonts.load
  ? Promise.race([Promise.all(['400 40px Cinzel', 'italic 400 40px "Playfair Display"', '400 30px Outfit'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 4000))])
  : Promise.resolve()).catch(() => {});

export function wrap(g: CanvasRenderingContext2D, s: string, maxW: number): string[] {
  const out: string[] = []; let line = '';
  for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }

interface Btn { x: number; y: number; w: number; h: number; id: string; press: () => void; enabled: boolean }
export interface BtnOpts { active?: boolean; enabled?: boolean; size?: number }

/** A flat panel. `render` draws everything; call `p.button(...)` inside it to add pressable regions. Call `redraw()` after state changes. */
export class Panel {
  mesh: THREE.Mesh; private cv: HTMLCanvasElement; private g: CanvasRenderingContext2D; private tex: THREE.CanvasTexture;
  private btns: Btn[] = []; private hover = ''; private lastKey = '';
  constructor(public wM: number, public hM: number, public px: number, private render: (g: CanvasRenderingContext2D, p: Panel) => void, transparentBg = false) {
    const py = Math.round(px * hM / wM);
    this.cv = document.createElement('canvas'); this.cv.width = px; this.cv.height = py; this.g = this.cv.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, depthWrite: false, opacity: transparentBg ? 1 : 1 }));
    this.mesh.userData.select = (uv: THREE.Vector2) => { const b = this.at(uv); if (b && b.enabled) b.press(); };
    this.mesh.userData.move = (uv: THREE.Vector2 | null) => { const id = uv ? (this.at(uv)?.id ?? '') : ''; if (id !== this.hover) { this.hover = id; this.redraw(); } };
    this.mesh.userData.hasButtons = true;
    this.redraw(); fontsReady.then(() => this.redraw());
  }
  private at(uv: THREE.Vector2) { const x = uv.x * this.cv.width, y = (1 - uv.y) * this.cv.height; return this.btns.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); }
  redraw() { this.btns = []; this.g.clearRect(0, 0, this.cv.width, this.cv.height); this.render(this.g, this); this.tex.needsUpdate = true; }
  /** Redraw only when the key changes (cheap per-frame use). */
  redrawIf(key: string) { if (key !== this.lastKey) { this.lastKey = key; this.redraw(); } }
  background(g = this.g, w = this.cv.width, h = this.cv.height) { rr(g, 6, 6, w - 12, h - 12, 28); g.fillStyle = 'rgba(5,8,20,0.9)'; g.fill(); g.lineWidth = 5; g.strokeStyle = GOLD; g.stroke(); }
  button(x: number, y: number, w: number, h: number, label: string, press: () => void, o: BtnOpts = {}) {
    const id = label + '@' + x + ',' + y, g = this.g, en = o.enabled !== false, hov = this.hover === id && en, on = !!o.active;
    this.btns.push({ x, y, w, h, id, press, enabled: en });
    rr(g, x, y, w, h, Math.min(h / 2, 40)); g.globalAlpha = en ? 1 : 0.35; g.fillStyle = on || hov ? GOLD : NIGHT; g.fill(); g.lineWidth = 4; g.strokeStyle = GOLD; g.stroke();
    g.fillStyle = on || hov ? NIGHT : GOLD; g.font = '400 ' + (o.size ?? Math.round(h * 0.4)) + 'px Cinzel'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + w / 2, y + h / 2 + 2); g.globalAlpha = 1;
  }
}

/** Draw a QR code for `url` into a canvas context box. */
export function drawQR(g: CanvasRenderingContext2D, url: string, x: number, y: number, size: number) {
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  const n = qr.getModuleCount(), q = 3, cell = size / (n + q * 2);
  g.fillStyle = '#fff'; g.fillRect(x, y, size, size); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(x + (c + q) * cell, y + (r + q) * cell, Math.ceil(cell), Math.ceil(cell));
}

/** Canvas-drawn sign/tag texture (no buttons). */
export function textTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
