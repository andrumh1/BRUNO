# BRUNO Design System

The single reference for how BRUNO looks and moves, on web and in the app. These tokens live in `frontend/src/index.css` (theme variables plus the "BRUNO DESIGN TOKENS" and "BRUNO BUBBLE" blocks), `tailwind.config.js` and `src/components/ui/*`. When you build a new screen, use these values instead of numbers written by hand.

## 1. Color
| Role | Light | Dark | Use |
|---|---|---|---|
| Background | #FFFFFF | #262626 | Screen background |
| Surface (`card`) | Light cream (35 64% 95%) | #333333 graphite | Cards, panels |
| Secondary | #F5E8D5 cream | #404040 | Chips, soft fills |
| Text | #333333 | Light cream | Body text |
| Secondary text | #6B5E50 | 33 18% 74% | Meets 4.5:1 contrast on its backgrounds |
| Primary / accent | #FF7000 (follows the accent chosen in Appearance) | same | Main action, active state |
| Small orange text on light backgrounds | #B34700 | — | Small links and labels |

Rules:
- Orange is the only strong color on a screen. Use it for one main action per view.
- White text on orange only for bold text of 14 px or larger. Smaller text on orange is graphite.
- Never use color alone to signal a state. Add an icon or text.

## 2. Type
Inter (system fallback). Scale: 12 · 13 · 15 · 17 · 20 · 24 · 32. Weights 400/500/600/700/800.
- Body text 15–17 px with 1.45–1.55 line height.
- Labels 13 px, weight 500 or more.
- Prices, counters and times use `tabular-nums` (the `.tabular` class) so the digits don't shift.
- Inputs are 16 px on phones so iOS doesn't zoom in.

## 3. Space and shape
- **Spacing** on a 4 px base: `--space-1..7` = 4, 8, 12, 16, 24, 32, 48.
- **Screen margins:** 16 px on phones, 24 px on tablets.
- **Radii:** `--radius-sm` 10 px, `--radius-md` 14 px, `--radius-lg` 20 px, `--radius-xl` 28 px (sheets and dialogs), `--radius-full` (bubbles and pills).
- **Elevation:**
  - `--elev-1`: cards.
  - `--elev-2`: floating menus.
  - `--elev-3`: dialogs and sheets.
  - Dark mode uses deeper shadows.

## 4. The bubble (BRUNO's signature)
- **Icon buttons** (`Button size="icon"`, class `bruno-bubble`): round glass with a strong top highlight, a light rim, depth inside and a gloss spot. The effect is set at about 80 %.
- **Surface buttons** (`outline` and `secondary` variants, class `bruno-pill`): a pill with the same sheen.
- **Orange buttons** (`bruno-pill--solid`): a drop-shaped gloss and a halo in the accent color.
- **Anything else round** can take the same effect with the `.bubble-glass` class.
- **Bottom bar:** only one bubble, on the active section. It is the same animated element, and it slides to the icon the user taps.
- **Tokens:** `--bubble-sheen`, `--bubble-rim`, `--bubble-depth`, `--bubble-depth-press` and `--bubble-solid-gloss`. Each has a light and a dark version.

## 5. States
Every control has:
- **Rest.**
- **Hover** (mouse only): raised by 1 px.
- **Focus** (keyboard): a 2 px outline in the accent color, offset by 2 px.
- **Pressed:** scales to 0.95 with a shadow pressed inward, using the `--ease-bounce` curve.
- **Selected:** accent color, or the active bubble.
- **Disabled:** 50 % opacity and no events.

## 6. Touch targets
- 44 × 44 px minimum on touch screens. Never squeeze icons: they use `shrink-0`.
- Rows of actions wrap into neat groups on phones rather than shrinking.

## 7. Motion
| Token | Value | Use |
|---|---|---|
| `--dur-1` | 120 ms | Pressing, small changes |
| `--dur-2` | 200 ms | Hover, color, fades |
| `--dur-3` | 320 ms | Panels, lists |
| `--dur-4` | 480 ms | Sheets, large transitions |
| `--ease-standard` | (0.2, 0, 0, 1) | Default curve |
| `--ease-emphasized` | (0.32, 0.72, 0, 1) | Sheets (iOS-style curve) |
| `--ease-bounce` | (0.34, 1.56, 0.64, 1) | Bubble bounce |

- Animate only `transform` and `opacity`.
- With `prefers-reduced-motion`, everything stops moving. With `prefers-reduced-transparency`, glass becomes solid.

## 8. Loading
- Use **skeletons, not spinners**: the shape of the content appears at once with a moving shine.
- Components in `components/bruno/Skeletons.jsx`:
  - `ListSkeleton`
  - `ProfileSkeleton`
  - `GridSkeleton`
  - `ReelSkeleton`
  - The `Skeleton` primitive (`ui/skeleton.jsx`)
- Keep a spinner only inside a button that is sending something.

## 9. Primitives (`src/components/ui`)
- **Button:** pill or circle bubble, 40 px (44 px for touch in context).
- **Input, Select, Textarea:** 44 px tall, 14 px radius, focus border in the accent color, 16 px text on phones.
- **Card:** 20 px radius, `--elev-1` shadow.
- **Dialog:** 28 px radius, blurred overlay, `--elev-3` shadow.
- **Sheet:** 28 px top corners, drag handle, emphasized curve.
- **Tabs:** pill-shaped segments; the active tab is a bubble.

## 10. Immersive screens
- **B-Map and B-Mall 3D** use the same tokens through `components/BrunoMap/bruno-app-theme.css`.
- **Theme and accent** follow the app's light/dark theme and accent color.
- **Floating bubbles** (AI, HIVE, chats) are hidden on these screens so they don't cover the bottom panel.

## Checklist before shipping a screen
1. Light and dark at 390 px and 1280 px.
2. Long text in the longest language.
3. Nothing hidden behind the top bar, the bottom bar or the notch.
4. AA contrast.
5. 44 px touch targets.
6. Loading, empty and error states.
7. Reduced motion.
