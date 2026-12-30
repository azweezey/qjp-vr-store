# Quality Jewelry Plus · VR showroom + ring customizer

WebXR (three.js), no install. Open in the Meta Quest Browser or on a phone/desktop.

- **Live:** https://azweezey.github.io/qjp-vr-store/  (landing) · `/store/` (showroom) · `/customizer/` (ring) · `/checkout/` (placeholder)
- **Store:** 5 stops (welcome, rings, necklaces, earrings & bangles, design-your-own). Floating price tags read `public/products.json`.
- **Customizer:** metal, stone, size; price from the rules in `products.json`. VR, Quest 3 passthrough (MR), phone, desktop.
- **Buy:** phone/desktop opens `/checkout/?sku=...` (placeholder, no payment). In the headset it shows a QR code for that link. No card data, no Stripe keys, no real orders.

## Controls
- Phone/desktop: drag to look, tap a piece, ◀ ▶ or arrow keys to change stops.
- Quest: Enter VR, point + trigger (or pinch) on a piece or button, squeeze to pick a piece up (release returns it), thumbstick left/right to change stops.

## Dev
`npm ci && npm run build && npm run preview` then `node scripts/verify.mjs http://127.0.0.1:4331/qjp-vr-store/` (headless checks + screenshots in `proof/`).

## Credits
Style, fonts and floor/wall/velvet textures come from azweezey/mesa-nights-vr (Poly Haven textures CC0; fonts OFL). Jewelry is modelled in code. QR: qrcode-generator (MIT).

## Next
Real products/prices/photos, real GLB models, hosted checkout (Stripe) + sold-out webhook, scan of the physical store.
