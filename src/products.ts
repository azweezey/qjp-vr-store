import type { RingEngine } from './ringrules';
import type { ChainEngine } from './chainrules';
// One products.json drives the store room, the customizer and the checkout page.
export type Metal = 'gold' | 'rose' | 'silver';
export type Gem = 'diamond' | 'sapphire' | 'ruby' | 'emerald';
export type Kind = 'ring' | 'pendant' | 'studs' | 'bangle';
export interface Product { sku: string; name: string; price: number; stock: number; case: string; type: Kind; metal: Metal; gem: Gem; blurb: string }
export interface Option { label: string; delta: number }
export interface Custom { sku: string; title: string; base: number; metals: Record<Metal, Option>; gems: Record<Gem, Option>; sizes: { min: number; max: number; step: number; default: number; extraFrom: number; extra: number } }
export interface Catalog { ringEngine: RingEngine; chainEngine: ChainEngine; store: string; currency: string; checkoutPage: string; products: Product[]; cases: { id: string; title: string }[]; customizer: Custom }

export const BASE = import.meta.env.BASE_URL;

export async function loadCatalog(): Promise<Catalog> {
  const r = await fetch(BASE + 'products.json'); if (!r.ok) throw new Error('products.json ' + r.status);
  return r.json() as Promise<Catalog>;
}
export const money = (n: number) => '$' + n.toLocaleString('en-US');
export const customPrice = (c: Custom, metal: Metal, gem: Gem, size: number) =>
  c.base + c.metals[metal].delta + c.gems[gem].delta + (size >= c.sizes.extraFrom ? c.sizes.extra : 0);

/** Placeholder checkout link. Opens (phone/desktop) or is shown as a QR (headset). No card data is handled here. */
export function checkoutUrl(cat: Catalog, sku: string, extra: Record<string, string> = {}): string {
  const u = new URL(BASE + cat.checkoutPage, location.origin); u.searchParams.set('sku', sku);
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  return u.toString();
}
