# Quality Jewelry Plus · VR showroom + ring customizer

WebXR (three.js), no install. Open in the Meta Quest Browser or on a phone/desktop.

- **Live:** https://azweezey.github.io/qjp-vr-store/  (landing) · `/store/` (showroom) · `/customizer/` (ring) · `/checkout/` (placeholder)
- **Store:** 5 stops (welcome, rings, necklaces, earrings & bangles, design-your-own). Floating price tags read `public/products.json`.
- **Customizer (parametric ring engine v1):** pick band (3), setting (3), cut (4), stone (4), metal (10K/14K/18K yellow, white, rose, sterling, platinum), finish (polished/matte/hammered) and size. Price and metal weight update live. VR, Quest 3 passthrough (MR), phone, desktop.
- **Realism:** Poly Haven studio HDRI (CC0) for reflections, brushed PBR metals, bevelled bands, faceted glass gems (transmission + dispersion, only on the selected/held piece). A `Realistic: on/off` button flips before/after in browser and headset.
- **Buy:** phone/desktop opens `/checkout/?sku=...` (placeholder, no payment). In the headset it shows a QR code for that link. No card data, no Stripe keys, no real orders.

## Ring engine: three separate things
1. **Rules** (`src/ringrules.ts`, numbers in `public/products.json` > `ringEngine`): which cuts fit which setting (prong: all 4; bezel: round/oval/emerald; halo: round/oval), metal weight and price. Deterministic code, no LLM judgement. `npm run rules` spot-checks it.
2. **Visual geometry** (`src/ringbuild.ts`): the mesh you see, at 3x display scale.
3. **Manufacturing geometry**: does not exist yet. Weight uses an idealised volume model (band section x circumference + a fixed setting volume x alloy density), not the mesh. Metal $/g are placeholders, not spot. Everything shown is an estimate, not a quote; a real jeweler/caster has to sign off before anything is made.

## Controls
- Phone/desktop: drag to look, tap a piece, ◀ ▶ or arrow keys to change stops.
- Quest: Enter VR, point + trigger (or pinch) on a piece or button, squeeze to pick a piece up (release returns it), thumbstick left/right to change stops.

## Dev
`npm ci && npm run build && npm run preview` then `node scripts/verify.mjs http://127.0.0.1:4331/qjp-vr-store/` (headless checks + screenshots in `proof/`).

## Credits
HDRI: Poly Haven `studio_small_09` 1k (CC0).
Style, fonts and floor/wall/velvet textures come from azweezey/mesa-nights-vr (Poly Haven textures CC0; fonts OFL). Jewelry is modelled in code. QR: qrcode-generator (MIT).

## Next
Real products/prices/photos, real GLB models, hosted checkout (Stripe) + sold-out webhook, scan of the physical store.
