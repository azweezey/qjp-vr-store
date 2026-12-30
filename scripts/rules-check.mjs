// Spot-check the ring rules in Node (no browser): node --experimental-strip-types scripts/rules-check.mjs
import fs from 'node:fs';
import { quote, normalize, isCompatible, cutsFor } from '../src/ringrules.ts';
const e = JSON.parse(fs.readFileSync(new URL('../public/products.json', import.meta.url))).ringEngine;
let bad = 0; const ok = (n, p, x = '') => { console.log((p ? 'PASS ' : 'FAIL ') + n + (x ? ' · ' + x : '')); if (!p) bad++; };
const base = { band: 'classic', setting: 'prong', cut: 'round', stone: 'diamond', metal: 'gold14', finish: 'polished', size: 7 };
// hand calc: ri=(11.63+0.8128*7)/2=8.66 mm; vol=2*pi*(8.66+0.9)*3*1.8*0.95/1000=0.3082 cm3; +prong 0.06 = 0.3682; x13.1 = 4.82 g
const q = quote(e, base); ok('default 14K classic prong round diamond size 7', q.weightG === 4.8 && q.total === 1450, JSON.stringify(q));
const hand = Math.round(4.8236 * 76 * 1.5 + 80 + 120 + 700); ok('hand-calculated total matches (' + hand + ')', Math.abs(hand - q.total) <= 2);
const pt = quote(e, { ...base, metal: 'platinum', setting: 'halo', band: 'wide', cut: 'oval', stone: 'sapphire', finish: 'hammered', size: 10 });
ok('platinum wide halo oval sapphire hammered size 10', pt.total > 0, JSON.stringify(pt));
const ag = quote(e, { ...base, metal: 'sterling', band: 'slim' }); ok('sterling slim is far cheaper than 14K', ag.total < q.total - 200, ag.total + ' vs ' + q.total);
ok('weight grows with size', quote(e, { ...base, size: 11 }).weightG > quote(e, { ...base, size: 5 }).weightG);
ok('platinum heavier than 14K at same geometry', quote(e, { ...base, metal: 'platinum' }).weightG > q.weightG);
ok('princess fits prong only', isCompatible('prong', 'princess') && !isCompatible('bezel', 'princess') && !isCompatible('halo', 'princess'), JSON.stringify(['prong','bezel','halo'].map(s => cutsFor(s))));
const n = normalize({ ...base, setting: 'halo', cut: 'princess' }); ok('princess + halo is auto-corrected to a legal cut', n.cfg.cut === 'round' && n.note.length > 0, n.note);
const every = []; for (const b in e.bands) for (const s in e.settings) for (const c of cutsFor(s)) for (const m in e.metals) for (const st in e.stones) for (const f in e.finishes) every.push({ band: b, setting: s, cut: c, stone: st, metal: m, finish: f, size: 7 });
ok('every legal combination prices to a positive number', every.every(c => quote(e, c).total > 0), every.length + ' combinations');

// ---- chain rules ----
import { quote as cq, normalize as cn, linkDims } from '../src/chainrules.ts';
const ce = JSON.parse(fs.readFileSync(new URL('../public/products.json', import.meta.url))).chainEngine;
const cb = { lengthIn: 20, widthMm: 6, metal: 'gold14', finish: 'polished', build: 'hollow' };
// hand calc, 14K hollow 6 mm x 20 in: outer L 9.3, W 6, wire 1.92, pitch 5.46 mm -> 508/5.46 = 93 links.
// centreline = ellipse perimeter a=3.69 b=2.04, integrated numerically below (about 18.4 mm); area = pi*0.96^2*0.8 = 2.316 mm2; link = 18.04*2.316*0.3 = 12.53 mm3 = 0.01253 cm3
// weight = (93*0.01253 + 0.06) * 13.1 = 15.8 g ; price = 15.8*76*1.5 + (60 + 0.6*93) + 45 + 0 = 1801 + 115.8 + 45 
const c1 = cq(ce, cb); console.log(JSON.stringify(c1));
ok('chain link count (hand calc 93)', c1.links === 93 && linkDims(ce, cb).count === 93, String(c1.links));
let per = 0; for (let i = 0; i < 100000; i++) { const t = (i + 0.5) / 100000 * 2 * Math.PI; per += Math.hypot(3.69 * Math.sin(t), 2.04 * Math.cos(t)) * 2 * Math.PI / 100000; } // independent numeric perimeter
const hw = (93 * per * 2.316 * 0.3 / 1000 + 0.06) * 13.1; ok('chain weight matches hand calc (' + hw.toFixed(1) + ' g)', Math.abs(c1.weightG - hw) < 0.3, c1.weightG + ' g');
const hp = Math.round(hw * 76 * 1.5 + 60 + 0.6 * 93 + 45); ok('chain price matches hand calc (' + hp + ')', Math.abs(c1.total - hp) <= 6, String(c1.total));
const c2 = cq(ce, { lengthIn: 24, widthMm: 10, metal: 'platinum', finish: 'hammered', build: 'solid' }); console.log(JSON.stringify(c2));
ok('platinum solid 10 mm 24 in is far heavier and dearer', c2.weightG > 10 * c1.weightG && c2.total > 5 * c1.total, c2.weightG + ' g, $' + c2.total);
ok('hollow is lighter than solid', cq(ce, cb).weightG < cq(ce, { ...cb, build: 'solid' }).weightG);
ok('weight grows with length and width', cq(ce, { ...cb, lengthIn: 28 }).weightG > c1.weightG && cq(ce, { ...cb, widthMm: 9 }).weightG > c1.weightG);
ok('sterling much cheaper than 14K', cq(ce, { ...cb, metal: 'sterling' }).total < c1.total / 3);
const n1 = cn(ce, { ...cb, widthMm: 4 }); ok('hollow under 5 mm is auto-corrected to solid', n1.cfg.build === 'solid' && n1.note.length > 0, n1.note);
const n2 = cn(ce, { ...cb, widthMm: 12, lengthIn: 16 }); ok('12 mm at 16 in is raised to 18 in', n2.cfg.lengthIn === 18 && n2.note.length > 0, n2.note);
const all = []; for (let l = ce.length.min; l <= ce.length.max; l += ce.length.step) for (let w = ce.width.min; w <= ce.width.max; w += ce.width.step) for (const m in ce.metals) for (const f in ce.finishes) for (const b in ce.construction) all.push(cn(ce, { lengthIn: l, widthMm: w, metal: m, finish: f, build: b }).cfg);
ok('every legal combination prices to a positive number', all.every(c => cq(ce, c).total > 0 && cq(ce, c).links > 0), all.length + ' combinations');
process.exit(bad ? 1 : 0);
