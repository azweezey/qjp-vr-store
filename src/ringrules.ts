// Parametric ring rules: compatibility, weight and price. Pure functions, no three.js, so they can be checked in Node.
// All numbers come from the `ringEngine` block in products.json. They are PLACEHOLDER ESTIMATES, not manufacturing quotes.
// Visual geometry (the mesh you see) is built separately in ringbuild.ts; weight here uses an idealised volume model.
// A future manufacturing geometry (CAD / STEP) would be a third, separate thing.

export interface Opt { label: string }
export interface Band extends Opt { widthMm: number; thickMm: number; labor: number }
export interface Setting extends Opt { volumeCm3: number; labor: number }
export interface Cut extends Opt { priceFactor: number }
export interface Stone extends Opt { price: number }
export interface MetalOpt extends Opt { look: string; densityGcm3: number; perGram: number }
export interface Finish extends Opt { fee: number }
export interface RingEngine {
  sku: string; title: string; metalMarkup: number; stoneNominalMm: number;
  sizes: { min: number; max: number; step: number; default: number; extraFrom: number; extra: number };
  bands: Record<string, Band>; settings: Record<string, Setting>; cuts: Record<string, Cut>;
  stones: Record<string, Stone>; metals: Record<string, MetalOpt>; finishes: Record<string, Finish>;
}
export interface RingConfig { band: string; setting: string; cut: string; stone: string; metal: string; finish: string; size: number }

/** Which cuts each setting can hold. Deterministic rule, not a judgement call. */
export const SETTING_CUTS: Record<string, string[]> = {
  prong: ['round', 'princess', 'oval', 'emerald'],
  bezel: ['round', 'oval', 'emerald'],       // no sharp princess corners in a closed bezel
  halo: ['round', 'oval'],                   // halo follows a smooth outline
};
export const cutsFor = (setting: string) => SETTING_CUTS[setting] ?? [];
export const isCompatible = (setting: string, cut: string) => cutsFor(setting).includes(cut);

/** Return a valid config: if the cut does not fit the setting, move to the first cut that does. Reports what changed. */
export function normalize(c: RingConfig): { cfg: RingConfig; note: string } {
  if (isCompatible(c.setting, c.cut)) return { cfg: c, note: '' };
  const cut = cutsFor(c.setting)[0];
  return { cfg: { ...c, cut }, note: c.cut + ' does not fit a ' + c.setting + ' setting, switched to ' + cut };
}

/** US ring size -> inner radius in millimetres (real scale). */
export const innerRadiusMm = (size: number) => (11.63 + 0.8128 * size) / 2;

export interface Quote { weightG: number; metalCost: number; labor: number; stone: number; finish: number; sizeExtra: number; total: number }
const PROFILE = 0.95; // rounded edges remove a little volume from a perfect rectangle section

export function quote(e: RingEngine, c: RingConfig): Quote {
  const b = e.bands[c.band], s = e.settings[c.setting], m = e.metals[c.metal];
  const bandCm3 = (2 * Math.PI * (innerRadiusMm(c.size) + b.thickMm / 2) * b.widthMm * b.thickMm * PROFILE) / 1000;
  const weightG = (bandCm3 + s.volumeCm3) * m.densityGcm3;
  const metalCost = weightG * m.perGram * e.metalMarkup;
  const labor = b.labor + s.labor, stone = e.stones[c.stone].price * e.cuts[c.cut].priceFactor, finish = e.finishes[c.finish].fee;
  const sizeExtra = c.size >= e.sizes.extraFrom ? e.sizes.extra : 0;
  const total = Math.round(metalCost + labor + stone + finish + sizeExtra);
  return { weightG: Math.round(weightG * 10) / 10, metalCost: Math.round(metalCost), labor, stone: Math.round(stone), finish, sizeExtra, total };
}
