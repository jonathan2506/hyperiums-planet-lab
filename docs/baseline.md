# Hyperiums Reborn rendering baseline

**Current local changes:** previews are centered and fitted to the frame; Agro is largest, Minero medium, and Techno smallest. The local animation scheduler targets 30 FPS and uses elapsed time at the original 60 Hz rotation speed. Paused and hidden previews stop scheduling. The source measurements below describe the original game where explicitly stated.

Inspected on **2026-11-12 (Asia/Tokyo)** in the user's Brave browser and the game's public JavaScript. The visible canvas reported `data-engine="three.js r169"`. The original React component uses Three.js directly; it does not use React Three Fiber for this preview.

## Evidence and provenance

The source URLs and SHA-256 checksums are in `provenance.json`. `reference/` contains the relevant original module bodies, not an executable copy of the game application.

| Reference | Public source | Module |
| --- | --- | --- |
| Sprite catalogue, selection, texture generation | `https://reborn.hyperiums.com/_next/static/chunks/2300-b0fd4a12c9c466dd.js` | 18652 / 23320 |
| Planet viewer and rotation constant | `https://reborn.hyperiums.com/_next/static/chunks/4857-92774b8643e123a2.js` | 86518 / 56374 |
| Size scaling | `https://reborn.hyperiums.com/_next/static/chunks/5219-867550a6f43f7176.js` | 92001, visual function only |
| Page-level viewer props | `https://reborn.hyperiums.com/_next/static/chunks/app/game/planets/%5Bid%5D/page-ac536d6d91e68445.js` | Page renderer |
| Responsive styles | `https://reborn.hyperiums.com/_next/static/css/e96aafa95eaf8b29.css` | CSS |

Original sprites: `https://reborn.hyperiums.com/planets/sprites/{filename}`. The catalogue has **44 sprites per type / 132 total**, taking **1,042,603 bytes** on disk. Preserve its original order; sorting filenames differently changes seeded selection. All runtime image requests use local paths.

## Texture pipeline

1. Choose the seed as `planetId || planetName || type`. Hash its string using the original signed FNV-style arithmetic and `Math.abs`.
2. Select a sprite using the original level window and catalogue order. Unknown types fall back to Techno in the sprite selector. The selected level is a viewer input; it must not be assumed to equal the game's displayed civilization level.
3. Draw a central crop of the sprite into a 56 × 56 canvas (crop parameter 0.6). Extract pixels inside a circle, omitting nearly black and sufficiently transparent samples.
4. Deterministically subsample up to 384 colors and choose a spread of 10–14 palette colors.
5. Generate a 512 × 256 equirectangular texture using three-octave value noise, bands, detail, grain, and polar brightening. The longitude computation uses sine/cosine for periodicity. Preserve JavaScript multiplication and bitwise conversions exactly; replacing them with a different hash changes the image.
6. Cache generated canvases by sprite URL, hashed seed, and the `periodicU` suffix. Upload as a Three.js `CanvasTexture`: repeat longitude, clamp latitude, sRGB color space, and maximum supported anisotropy.

## Scene

| Setting | Value |
| --- | --- |
| Engine | Three.js 0.169.0, WebGLRenderer, transparent canvas |
| Camera | Perspective 42°, near 0.1, far 200; centered at (0, 0, fitted distance), default orientation; original position was (0, 0.12, 3.35) |
| Surface | Sphere radius 1.25, 48 × 48 segments in `lg` |
| Material | MeshStandardMaterial: color map, roughness 0.9, metalness 0.04 |
| Ambient | White, intensity 0.38 |
| Key light | 0xfff8f0, intensity 1.3, position (5, 2, 4) |
| Fill light | Decimal color 6719692, intensity 0.22, position (-4, -1, -3) |
| Atmosphere | Radius 1.33; segments max(24, surface segments − 16); MeshBasicMaterial; opacity 0.13; BackSide; AdditiveBlending; depthWrite false |
| Atmosphere colors | Agro #22c55e, Minero #f87171, Techno #60a5fa |
| Stars (`lg`) | 900 points; each coordinate `(Math.random() − 0.5) × 90`; white; size 0.06; opacity 0.75; size attenuation |
| Antialiasing | Enabled except for `sm` and `xs` |
| Pixel ratio (`lg`) | min(devicePixelRatio, 2), set at initialization |

The surface and atmosphere share a group. Scale is `0.4 + (clamp(Number(size) || 4, 1, 4) − 1) × 0.6 / 3`. Size 1 is scale 0.4; size 4 is scale 1. The camera remains fixed. Each visible animation frame adds `0.002 × rotationScale / scale` radians to the group's Y rotation. At scale 1 and 60 fps, a revolution takes approximately 52.36 seconds; at 120 fps it takes half as long. That is the original behavior. The local optimized viewer instead uses `0.12 × rotationScale / scale` radians per second and a 30 FPS rendering target; display refresh rate no longer changes rotation speed.

## Layout and responsive sizing

The local page recreates the content wrapper and preview placement, omitting the game's navigation/sidebar and statistics. Compare equivalent available content widths, not the entire game shell at an arbitrary window width.

- Wrapper: full available width, max-width 1280px, centered, border-box sizing; padding 24px at viewport widths ≥1024px, otherwise 16px.
- Desktop: five equal columns, 24px gaps; preview spans two columns and is 288px high. At maximum width, inner content width is 1232px and preview outer width is 478.4px.
- Mobile/tablet below 1024px: one content column, preview is 30% of that width and square. The child viewer's fixed height is overridden to 100%. The label occupies the otherwise empty space to its right.
- Original border: 1 CSS px solid #1e2640, radius 8px, overflow hidden, black at 40% opacity. Actual pixel rounding depends on browser zoom and DPR. The observed Brave tab measured 478.4 × 288 outer CSS pixels and a rounded 477 × 287 canvas at its existing zoom.
- ResizeObserver reads the host's integer clientWidth/clientHeight, updates camera aspect/projection, and calls renderer.setSize. Camera distance is recalculated on resize to fit the full-size surface and atmosphere within 98% of the shorter frame dimension. All sizes share this reference radius, preserving relative size differences; field of view stays fixed.

## Component inputs

`PlanetPreview` accepts:

| Input | Default / behavior |
| --- | --- |
| type | Required: agro, minero, or techno |
| planetId / planetName | Optional; seed priority ID → name → type |
| level / planetSize | 1 / 4 |
| size | md in reusable component; page explicitly uses lg |
| pauseWhenHidden | true |
| embedded | false; true removes the outer border/background and fills its parent |
| paused | false |
| rotationScale | 1 |
| planet3dRotationEnabled | true; local stand-in for the original account preference |
| atmosphereOpacity / atmosphereRadius | 0.13 / 1.33 |
| cameraZ | 3.35 minimum distance; invalid/nonpositive values use 3.35; automatic fitting can move the camera farther away |
| showStars | true |
| onReady | Optional callback after initialization |

The baseline keeps the original size presets:

| Preset | Width | Height | Segments | DPR cap | Stars |
| --- | --- | --- | --- | --- | --- |
| xs | 64px | 64px | 24 | 1.25 | 300, size 0.04 |
| sm | Full | 96px | 32 | 1.5 | 300, size 0.04 |
| md | Full | 144px | 48 | 2 | 900, size 0.06 |
| lg | Full | 288px | 48 | 2 | 900, size 0.06 |
| vertical | 120px | 112px | 32 | 1.5 | 900, size 0.06 |
| fill | Full | Full parent height | 32 | 2 | 900, size 0.06 |

Sample IDs: `baseline-agro`, `baseline-minero`, `baseline-techno`; all level 1, with sizes 4, 3.5, and 3 respectively (scales 1, 0.9, and 0.8). Changing these is sufficient to generate different deterministic surfaces.

## Lifecycle and deliberate differences

The local viewer uses a 30 FPS deadline-based render loop. It retains IntersectionObserver (threshold 0.05, using isIntersecting) and also listens for document visibility changes. Offscreen previews (unless pauseWhenHidden=false) and hidden documents cancel pending animation callbacks. Paused previews, disabled rotation, and rotationScale=0 have no recurring callbacks; they draw once on initialization or invalidation. Resize events invalidate only when dimensions change. Hidden invalidations are deferred until visible. Resuming resets the elapsed-time clock so time spent paused or hidden does not cause a rotation jump. Resources, observers, visibility listeners, and animation callbacks are released on unmount/rebuild. CPU image/texture caches persist for the page lifetime, as in the reference.

Small local implementation improvements do not change normal rendering: readable loading failures instead of an endless spinner; safe cleanup on initialization failures; single disposal per owned resource; reactive atmosphere props; and a local boolean preference rather than account/profile integration. Game authentication, data APIs, and extension behavior are absent.

## Validation and limits

`npm test` compares seed selection and texture bytes against the captured original modules, checks size/rotation formulas, and verifies every sprite checksum. The development-only `/validation.html` page provides original/adapted rendering comparisons and browser checks; it is not included in the production entry point.

Normal previews have random stars and continuously changing angles, so arbitrary screenshots will not be pixel-identical. Use the same sprite, seed, level, size, camera, dimensions, and paused orientation; disable stars for strict rendering comparisons. Texture sampling results can differ across browser/graphics implementations, so byte and pixel comparisons should run in the same browser.

Future work: cloud layers, night-side emission, improved surfaces/atmosphere, performance budgets, beyond the implemented scheduling optimization. Time-based rotation and 30 FPS rendering are already implemented; no visual quality settings were reduced.

## Ideas to revisit — 2026-11-13

### Visual identity to preserve

Confirmed by inspecting the original game's live dashboard and Techno planet detail on 2026-11-13. Agro examples show green/olive surfaces, Minero examples show warm red, rust, brown, and pale mineral bands, and the inspected Techno surface is strongly blue-violet/purple. Techno should retain this broader cool palette rather than being forced to plain blue. The captured original renderer's atmosphere colors independently identify Agro as green (`#22c55e`), Minero as red (`#f87171`), and Techno as blue (`#60a5fa`); these are accent colors, not uniform surface colors.

For future visual improvements, preserve these recognizable production-type color families across terrain, lighting, clouds, and atmospheric effects. Allow natural variation and highlights without obscuring the planet's type. Keep the current size hierarchy: Agro largest, Minero medium, Techno smallest. That hierarchy is the user's chosen local design convention, not a verified rule of the original game's mechanics. Keep every sphere and its atmosphere fully in frame, with Agro close to the top and bottom edges.

### Later additions

Memo for the next design discussion:

- Add moons around some planets; the current previews have none. A moon could be visible occasionally rather than always in frame.
- Explore moon distance and relative scale before deciding how moons should appear within the small preview container.
- Explore rings and more original planet shapes or silhouettes to give planets greater visual variety.
- Keep these additions inexpensive to render, consistent with the project's lightweight graphics goal.

These are ideas for later exploration, not implementation decisions for the current baseline.
