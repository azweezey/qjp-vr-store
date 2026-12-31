# Quality Jewelry Plus · VR showroom + ring customizer

WebXR (three.js), no install. Open in the Meta Quest Browser or on a phone/desktop.

- **Live:** https://azweezey.github.io/qjp-vr-store/  (landing) · `/store/` (showroom) · `/customizer/` (ring) · `/chain/` (Cuban chain) · `/checkout/` (placeholder)
- **Store:** 5 stops (welcome, rings, necklaces, earrings & bangles, design-your-own). Floating price tags read `public/products.json`.
- **Customizer (parametric ring engine v1):** pick band (3), setting (3), cut (4), stone (4), metal (10K/14K/18K yellow, white, rose, sterling, platinum), finish (polished/matte/hammered) and size. Price and metal weight update live. VR, Quest 3 passthrough (MR), phone, desktop.
- **Realism:** Poly Haven studio HDRI (CC0) for reflections, brushed PBR metals, bevelled bands, faceted glass gems (transmission + dispersion, only on the selected/held piece). A `Realistic: on/off` button flips before/after in browser and headset.
- **Buy:** phone/desktop opens `/checkout/?sku=...` (placeholder, no payment). In the headset it shows a QR code for that link. No card data, no Stripe keys, no real orders.

## Ring engine: three separate things
1. **Rules** (`src/ringrules.ts`, numbers in `public/products.json` > `ringEngine`): which cuts fit which setting (prong: all 4; bezel: round/oval/emerald; halo: round/oval), metal weight and price. Deterministic code, no LLM judgement. `npm run rules` spot-checks it.
2. **Visual geometry** (`src/ringbuild.ts`): the mesh you see, at 3x display scale.
3. **Manufacturing geometry**: does not exist yet. Weight uses an idealised volume model (band section x circumference + a fixed setting volume x alloy density), not the mesh. Metal $/g are placeholders, not spot. Everything shown is an estimate, not a quote; a real jeweler/caster has to sign off before anything is made.

## Cuban chain generator v1 (`/chain/`)
Length 16-30 in (1 in steps), width 3-12 mm (0.5 steps), 7 metals, finish (polished/matte/hammered), build (solid/hollow). Price, metal weight and link count update live. Same realism look and `Realistic: on/off` toggle as the ring; works on phone, desktop, Quest VR and Quest 3 MR. Squeeze to pick the chain up; Buy opens the placeholder checkout (QR in VR).
Three separate things, same as the ring:
1. **Rules** (`src/chainrules.ts`, numbers in `public/products.json` > `chainEngine`): hollow needs width of 5 mm or more (thinner falls back to solid), and widths of 10 mm or more need at least 18 in (length is raised). Weight = link count x (wire cross-section x link centreline x fill) + clasp, times alloy density; hollow uses a 0.3 fill factor. Deterministic code, no LLM judgement. `npm run rules` spot-checks it against a hand calculation.
2. **Visual geometry** (`src/chainbuild.ts`): one oval link tube drawn N times with an InstancedMesh (one draw call), links alternate 90 degrees to interlock and are tilted for the curb look. Real mm scale, shown 1.3x.
3. **Manufacturing geometry**: does not exist. Hollow-wall thickness, solder joints, clasp spec and real link tolerances all need a real chain maker. Metal $/g are placeholders, not spot. Estimates only, not quotes.

## Controls
- Phone/desktop: drag to look, tap a piece, ◀ ▶ or arrow keys to change stops.
- Quest: Enter VR, point + trigger (or pinch) on a piece or button, squeeze to pick a piece up (release returns it), thumbstick left/right to change stops.

## Dev
`npm ci && npm run build && npm run preview` then `node scripts/verify.mjs http://127.0.0.1:4331/qjp-vr-store/` (headless checks + screenshots in `proof/`). `node scripts/phone-check.mjs <url>` checks that the menu never covers the ring or chain (framing lives in `src/fitview.ts`).

## Credits
HDRI: Poly Haven `studio_small_09` 1k (CC0).
Style, fonts and floor/wall/velvet textures come from azweezey/mesa-nights-vr (Poly Haven textures CC0; fonts OFL). Jewelry is modelled in code. QR: qrcode-generator (MIT).

## Next
Pendant on the chain, rules-based jeweler chat ("14K Cuban, 22 in, under $2,000" fills the controls), workshop room, manufacturer quotes.
Real products/prices/photos, real GLB models, hosted checkout (Stripe) + sold-out webhook, scan of the physical store.
