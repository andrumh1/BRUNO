# BRUNO update: B-Map, B-Mall 3D and the unified bubble look (Dec 2026)

This update is already applied in this repository. Steps to deploy it and a list of what changed follow.

## Deploy
1. `cd frontend && yarn install --frozen-lockfile`. This adds `maplibre-gl@^5.6` and `three@0.186.0`, which are already in package.json and yarn.lock.
2. Restart the backend. The new router `routers/bruno_world.py` is registered in `server.py`.
3. **WebSocket:** the proxy or ingress must forward `wss://<host>/api/ws/mall` the same way it forwards `/api/ws/chat`.
4. **CSP (only if the app sets one):** allow `connect-src https://tiles.openfreemap.org https://router.project-osrm.org https://photon.komoot.io`, `worker-src blob:` and `img-src data: blob:`.
5. **Store logos** for the 3D mall need CORS headers. Without them the bubbles fall back to the store's initials.
6. Before launch, replace the public OSRM demo server (`routingUrl`) with your own routing server.

## Map: `/map`
- New `pages/MapPage.jsx` uses `components/BrunoMap` (MapLibre, OpenStreetMap tiles, hologram pins with each B-Card's logo or photo).
- Pins come from `GET /api/map/pins?bbox`: PIUP pins, B-Cards with a public address and B-MALL stores, all in one list.
- A pin's connected items come from `GET /api/map/card-items?kind&id`: Reels, Lives, Stories, B-Mall products and Events.
- These existing links still work:
  - `/map?pin=<id>`
  - `/map?store=<id>`
  - `/map?lat=&lng=`
- The "+" button opens the existing PIUP claim form at the point the user taps.
- The previous Google map is kept at `/map/classic` (`pages/MapPageGoogle.jsx`). Nothing was removed.
- The map follows the app theme (light or dark) and accent, and uses Spanish when the app does.
- Its code is preloaded when the app is idle and when the user hovers or touches the Map tab.

## B-MALL: `/mall`
- `/mall` opens **B-Mall 3D** (`pages/MallWorldPage.jsx`, `components/BrunoMall`). It shows the real floors and aisles from `services/mall_building.py`, the real stores, product showcases, the owner's B-Card, PIUP and live status.
- The classic list (product search, official PIUP tab, featured items) is at `/mall?view=list`. It opens automatically with `?tab=`, `?q=`, `?category=` or `?type=`.
- The top bar has buttons for the cart, My stores and the list view. The list view has a "3D" button back, and the app remembers the user's choice.
- New backend endpoints:
  - `GET /api/mall/world`
  - `GET /api/mall/world/stores/{id}/products`
  - `GET/PUT /api/mall/stores/{id}/layout`: only the owner or an admin can save; the layout is sanitized and ≤ 20 KB.
  - `GET/PUT /api/mall/avatar`: stored as the `mall_avatar` field on the user.
- Live presence goes through `WS /api/ws/mall?token=`.
  - The server stamps each user's id, name and photo itself.
  - Chat text is capped at 90 characters and passed through `auto_filter_content`. Messages are limited to about 12 per second.
  - When someone disconnects, everyone receives `{id, left:true}`.
- Quality changes:
  - Antialiasing is always on, with up to 2× pixel density.
  - Resolution adapts automatically on slow phones and goes back up when the frame rate recovers.

## Look: the whole app
- The brand palette is applied to the theme tokens:
  - Orange `#FF7000`
  - Graphite `#333333`
  - Cream `#F5E8D5`
  - White `#FFFFFF`
  - The old hard-coded `#FF6A00` and `#474747` were replaced with these.
- **Light theme:** white and cream surfaces with graphite text. Secondary text is `#6B5E50`, which meets AA contrast.
- **Dark theme:** one step less bright. The background is `#262626` and cards are graphite `#333333`.
- **Accents** chosen in Appearance still work everywhere, including the map and the mall.
- **Bubble language:**
  - Icon buttons are round glass bubbles with a highlight. Surface buttons are pills with a light edge, and orange buttons have a drop-shaped gloss.
  - Active tabs are shown as bubbles. The bottom bar has a glow in the accent color.
  - Everything respects reduced motion and reduced transparency.
- The profile action row is now two tidy rows on phones and one row on wide screens.
- On `/map` and `/mall` 3D, the floating AI, HIVE and chat bubbles are hidden so they don't cover the map and mall panels.

## Bubble look at about 80 % (second pass)
- Buttons and icon buttons use a stronger bubble: a marked highlight at the top, a thick rim of light, depth inside the bubble and a gloss spot. The map and the mall use the same bubble style.
- Bottom bar: only the section you are in has a bubble. It is the same animated bubble, and it slides to the icon the user taps.

## Demo build (optional)
`REACT_APP_DEMO=1 PUBLIC_URL=. yarn build` (then paste `src/demo/sandbox-shim.html` at the start of `<head>` in the built index.html) builds a version of the app that runs without a server. It uses sample data from `src/demo/`, and the map tiles in `public/demo/` cover Monaco. The temporary preview link was made from this build. Builds without `REACT_APP_DEMO` contain none of this code.

## Day 2: design system, motion, map, mall and speed
- **Design system:** the rules are written in `DESIGN_SYSTEM.md` (color, type, spacing, radii, elevation, bubble, states, touch targets, motion, loading). The tokens live in `index.css`, and the UI primitives use them: 44 px inputs with 16 px text on phones, 20 px cards, 28 px dialogs and sheets with a blurred overlay, pill tabs.
- **Loading:** skeletons with a moving shine replace the spinners in Reels, profiles, notifications and the Reel sheets (`components/bruno/Skeletons.jsx`).
- **Profiles:** on desktop the content sits in a centered 960 px column, and the counter labels fit on phones.
- **Error screen:** it follows the light or dark theme.
- **B-Map:**
  - Pin clusters are glossy bubbles.
  - Tapping "my location" a second time turns on follow mode: the map follows you and turns with your heading while you move. Dragging the map turns it off.
- **B-Mall 3D:**
  - Entering a store shows a bubble in the store's color with its logo and name while the interior loads.
  - Store details and distant people are only drawn near the camera (level of detail), which makes the mall smoother on phones.
- **Speed:**
  - The startup code dropped from 610 KB to 552 KB gzip (−9.5 %).
  - The share-image generator (QR codes and card rendering), the story viewer and the quick camera now load only when someone uses them.
