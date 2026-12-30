// Cuban chain rules: compatibility, weight and price. Pure functions, no three.js, so they can be checked in Node.
// All numbers come from the `chainEngine` block in products.json. They are PLACEHOLDER ESTIMATES, not manufacturing quotes.
// Visual geometry (the links you see) is built separately in chainbuild.ts and uses the same link proportions from the JSON.
// A future manufacturing geometry (CAD / STEP) would be a third, separate thing.

export interface ChainEngine {
  sku: string; title: string; metalMarkup: number;
  length: { min: number; max: number; step: number; default: number };
  width: { min: number; max: number; step: number; default: number };
  link: { lengthPerWidth: number; wirePerWidth: number; flatten: number };
  claspVolumeCm3: number; laborBase: number; claspFee: number;
  construction: Record<string, { label: string; fill: number; laborPerLink: number }>;
  rules: { hollowMinWidthMm: number; wideMinWidthMm: number; wideMinLengthIn: number };
  metals: Record<string, { label: string; look: string; densityGcm3: number; perGram: number }>;
  finishes: Record<string, { label: string; fee: number }>;
}
export interface ChainConfig { lengthIn: number; widthMm: number; metal: string; finish: string; build: string }

export interface LinkDims { outerL: number; outerW: number; wire: number; pitch: number; count: number } // millimetres
/** One repeating link: outer width = chain width; pitch is the centre-to-centre spacing of interlocked links. */
export function linkDims(e: ChainEngine, c: ChainConfig): LinkDims {
  const outerW = c.widthMm, outerL = outerW * e.link.lengthPerWidth, wire = outerW * e.link.wirePerWidth, pitch = outerL - 2 * wire;
  return { outerL, outerW, wire, pitch, count: Math.max(1, Math.floor(c.lengthIn * 25.4 / pitch)) };
}

/** Deterministic rules. Returns a legal config and says what it changed. */
export function normalize(e: ChainEngine, c: ChainConfig): { cfg: ChainConfig; note: string } {
  const cfg = { ...c }, notes: string[] = [], r = e.rules;
  if (cfg.build === 'hollow' && cfg.widthMm < r.hollowMinWidthMm) { cfg.build = 'solid'; notes.push('under ' + r.hollowMinWidthMm + ' mm wide a chain is too thin to hollow, switched to solid'); }
  if (cfg.widthMm >= r.wideMinWidthMm && cfg.lengthIn < r.wideMinLengthIn) { cfg.lengthIn = r.wideMinLengthIn; notes.push(r.wideMinWidthMm + ' mm and wider needs at least ' + r.wideMinLengthIn + ' in to sit comfortably, length raised'); }
  return { cfg, note: notes.join('; ') };
}

export interface ChainQuote { links: number; weightG: number; metalCost: number; labor: number; clasp: number; finish: number; total: number }
const PERIM = (a: number, b: number) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); // Ramanujan ellipse perimeter

export function quote(e: ChainEngine, c: ChainConfig): ChainQuote {
  const d = linkDims(e, c), b = e.construction[c.build], m = e.metals[c.metal];
  const centreline = PERIM((d.outerL - d.wire) / 2, (d.outerW - d.wire) / 2);   // mm, length of wire in one link
  const wireArea = Math.PI * (d.wire / 2) * (d.wire / 2) * e.link.flatten;       // mm2, flattened round wire
  const linkCm3 = centreline * wireArea * b.fill / 1000;
  const weightG = (linkCm3 * d.count + e.claspVolumeCm3) * m.densityGcm3;
  const metalCost = weightG * m.perGram * e.metalMarkup;
  const labor = e.laborBase + b.laborPerLink * d.count, finish = e.finishes[c.finish].fee;
  const total = Math.round(metalCost + labor + e.claspFee + finish);
  return { links: d.count, weightG: Math.round(weightG * 10) / 10, metalCost: Math.round(metalCost), labor: Math.round(labor), clasp: e.claspFee, finish, total };
}
