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
process.exit(bad ? 1 : 0);
