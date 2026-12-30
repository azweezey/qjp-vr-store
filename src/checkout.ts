// Placeholder checkout page: shows what would be ordered. No card data, no payment.
import './style.css';
import { loadCatalog, money, customPrice } from './products';
const q = new URLSearchParams(location.search), box = document.getElementById('order')!;
loadCatalog().then(cat => {
  const sku = q.get('sku') ?? '', p = cat.products.find(x => x.sku === sku), line = (a: string, b: string) => { const d = document.createElement('div'); const s = document.createElement('b'); s.textContent = a + ' '; d.append(s, document.createTextNode(b)); box.append(d); };
  if (p) { line('Item', p.name); line('SKU', p.sku); line('Price', money(p.price)); }
  else if (sku === cat.ringEngine.sku) {
    const e = cat.ringEngine, g = (k: string) => q.get(k) ?? '', lab = (m: Record<string, { label: string }>, k: string) => m[g(k)]?.label ?? '?';
    line('Item', e.title + ' (estimate)'); line('Band', lab(e.bands, 'band')); line('Setting', lab(e.settings, 'setting')); line('Cut', lab(e.cuts, 'cut')); line('Stone', lab(e.stones, 'stone')); line('Metal', lab(e.metals, 'metal')); line('Finish', lab(e.finishes, 'finish')); line('Size', g('size')); line('Est. metal weight', g('weight') + ' g'); line('Est. price', money(Number(g('price'))));
  } else if (sku === cat.chainEngine.sku) {
    const e = cat.chainEngine, g = (k: string) => q.get(k) ?? '', lab = (m: Record<string, { label: string }>, k: string) => m[g(k)]?.label ?? '?';
    line('Item', e.title + ' (estimate)'); line('Length', g('lengthIn') + ' in'); line('Width', g('widthMm') + ' mm'); line('Metal', lab(e.metals, 'metal')); line('Finish', lab(e.finishes, 'finish')); line('Build', lab(e.construction, 'build')); line('Links', g('links')); line('Est. metal weight', g('weight') + ' g'); line('Est. price', money(Number(g('price'))));
  } else if (sku === cat.customizer.sku) {
    const m = q.get('metal') as keyof typeof cat.customizer.metals, g = q.get('gem') as keyof typeof cat.customizer.gems, size = Number(q.get('size'));
    if (cat.customizer.metals[m] && cat.customizer.gems[g] && size > 0) { line('Item', cat.customizer.title); line('Metal', cat.customizer.metals[m].label); line('Stone', cat.customizer.gems[g].label); line('Size', String(size)); line('Price', money(customPrice(cat.customizer, m, g, size))); }
    else line('Item', cat.customizer.title);
  } else line('Item', 'unknown');
}).catch(() => { box.textContent = 'Could not load the catalog.'; });
