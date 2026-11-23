# In-game planet image inventory

Inspected **17 November 2026 (Asia/Tokyo)** in the signed-in Brave game tab and the deployed public JavaScript bundles. Units below are **CSS pixels**, not physical screenshot pixels. Account names and IDs are not needed for this inventory.

## Static avatars

| Context | Display size | PNG source | Evidence |
| --- | --- | --- | --- |
| My planets menu | 14 × 14 | 80 × 80 | measured |
| Fleet route progress | 22 × 22 | 80 × 80 | source |
| Alliance membership | 24 × 24 | 80 × 80 | measured |
| Alliance application review | 26 × 26 | 80 × 80 | source |
| Compact migration | 28 × 28 | 80 × 80 | source |
| My pending applications | 36 × 36 | 80 × 80 | source |
| Fleet overview / known coordinates | 40 × 40 | 80 × 80 | measured |
| Reports / migration | 44 × 44 | 88 × 88 | measured |
| Fleet origin / destination | 52 × 52 | 104 × 104 | source |
| Controlled / foreign planets | 80 × 80 | 160 × 160 | measured |

All ten sizes use the shared static avatar component (module 84975). It renders once to PNG at `max(2 × requested size, 80)`, caches the result, and displays it with a circular clip and `object-cover`. Its scene has no rotation loop. The sidebar passes `uniformDisplaySize: true` (size 4, full scale), while other avatars retain their individual planet scale. The lab mirrors this uniform sidebar treatment; other local planets retain the approved Agro/Minero/Techno scale hierarchy.

## Animated viewers

| Context | Measured inner canvas | Layout |
| --- | --- | --- |
| Dashboard / network / infiltration | 119 × 111 | 120 × 112 outer CSS frame; measured 119 × 111 canvas at the existing browser zoom. Shared vertical preset. |
| Galaxy map selected planet | 350 × 143 | Full-width × 144 outer height in a 384 px side panel; measured 350 × 143 canvas. Width depends on layout. |
| Planet detail · desktop | 477 × 287 | Responsive width × 288 outer height; measured 477 × 287 canvas at the maximum content width. |
| Planet detail · mobile sample | 104 × 137 | Measured at a 390 × 844 viewport. The 30%-width image column stretched to 137 px inner height in this page; not a universal square. |

Dashboard, public network connection cards, and both own/shared infiltration cards were inspected. Galaxy-map selected-planet and the planet detail were inspected separately. The desktop browser used its existing zoom, with devicePixelRatio around 1.40625; integer canvas sizing and fractional borders explain why inner sizes differ from nominal outer dimensions. At the temporary 390 × 844 viewport, the planet detail canvas measured 104 × 137, despite the aspect-square intent in the class names. The gallery records the observed rectangle and does not claim all mobile layouts are this size. The browser viewport was restored.

The deployed WebGL component (module 86518) has these presets: `xs` 64 × 64; `sm` full width × 96; `md` full width × 144; `lg` full width × 288; `vertical` 120 × 112; `fill` parent width/height. **Preset availability is not evidence of use on a page.** Only verified contexts are shown as game gallery presets. Rotation depends on the account preference, visibility and component pause settings. The observed “Static planets” checkbox was off; the source confirms disabling rotation still leaves a WebGL canvas. No game settings were changed.

## Coverage and limits

- Directly measured: My planets sidebar, fleet overview bars, controlled-planet cards, alliance Membership icons, reports, dashboard, planet detail/network, galaxy-map detail and own/shared infiltrations.
- Source-verified conditional contexts: transit progress (22), incoming application review (26), compact/expanded migration (28/44), outgoing applications (36), fleet endpoints (52), foreign stations (80) and known coordinates (40). The inspected account had no foreign stations, known coordinates or active fleet movements.
- The inspected Military, Management and Development menus are Hyp Companion overlays and added no planet artwork. Rankings added no planet artwork beyond the sidebar.
- Galaxy map and fleet overview map use diagram nodes on Cytoscape canvases, not textured globe thumbnails. Production-type GIFs, race badges and unit icons are separate assets, excluded here.
- This is an inventory of inspected pages and their conditional source usages, not a guarantee about every future feature, account permission, historical report format or responsive width.

## Lab implementation

Each Agro/Minero/Techno lab includes **In-game sizes · still images** below the existing 144 px comparison. All gallery images are real PNGs: even the larger game contexts marked Animated are still snapshots here. They use the current recipe at longitude + zero elapsed spin and zero elapsed cloud drift; change Planet orientation / Weather position to choose the still. PNG generation is debounced during slider input, shares the existing WebGL renderer and GPU assets, and never joins the animation loop. Equivalent sampling sizes share a capture. The renderer and live camera are restored synchronously after capture, including error paths.

The small avatars display at exact CSS sizes and export at the game’s source resolution. Larger snapshots use 2× raster sampling. Large images scroll within their frame on narrow screens rather than shrinking. The gallery includes PNG downloads, evidence labels, source links and a downloadable machine-readable inventory. Circular clipping also applies to downloaded icon PNGs, so rings may be clipped as they would by the game avatar container.

These previews show **the proposed lab artwork at the game’s sizes**, using the lab’s fitted camera and materials. They are not byte-identical recreations of the original game shading, stars, camera framing or live account planets.

## Validation

- `npm run build` and all 25 tests passed. Vite retains its bundle-size advisory.
- Browser-checked Agro, Minero and Techno: all ten icon images loaded with the recorded CSS and PNG dimensions. Checked larger frame selection and ringed artwork; no console errors were recorded in the checked preview.
- The sidebar PNG stayed identical while live rotation continued, and changed after a seed edit. Reset restored the original recipe.
- At a 390 px viewport, the 477 × 287 sample retained its size and scrolled inside a 309 px frame, without horizontal page overflow. The temporary viewport was reset afterward.
- PNG save automation could not be completed: the browser download tool rejects `data:` URLs. Generated PNGs and their natural dimensions were verified in the DOM; successful filesystem download is not claimed.
- [Gallery screenshot](preview.jpg) records the finished preview.

## Sources

Full URLs and SHA-256 checksums are in [the machine-readable inventory](../../public/game-image-inventory.json). The following public bundles support the sizing and rendering claims:

- [avatar](https://reborn.hyperiums.com/_next/static/chunks/2300-b0fd4a12c9c466dd.js) — SHA-256 `56efa90f762c080bf53d2652bc6d95f6f624d53ba122c3df7209a1855632580f`
- [layout](https://reborn.hyperiums.com/_next/static/chunks/app/game/layout-fab886915190fd0d.js) — SHA-256 `06f176116dc4c114cb12d23b2954ea44eb31fa035492a7a3e5ef0ff24294bbf9`
- [dashboard](https://reborn.hyperiums.com/_next/static/chunks/app/game/page-64ba37cbaf956950.js) — SHA-256 `69ebfe3267c72e114c581bacf6860814f84fe0de5645ac45d37362abedf35f16`
- [fleets](https://reborn.hyperiums.com/_next/static/chunks/app/game/fleets/page-b663634fe18a92c0.js) — SHA-256 `40481681240f6190562a7a49c324fc9a2ffdc1a70a1b8cd510a4dd3439adf3ec`
- [viewer](https://reborn.hyperiums.com/_next/static/chunks/4857-92774b8643e123a2.js) — SHA-256 `07466aa912e54f87b8c29853257e3d43d9ad6682be809bdef824008780cb16e0`
- [transit](https://reborn.hyperiums.com/_next/static/chunks/9276-9e12edd466c08894.js) — SHA-256 `adbadbe5eae0e273a88b2056cb51a7db5d4fc9ffe21425f1952ee5899b92ad4a`
- [alliances](https://reborn.hyperiums.com/_next/static/chunks/8977-aa8dd71056ac6ba3.js) — SHA-256 `6b61f024157abfca9ce2c74a49392507bce299da2ef49983704deb9125f57a48`
- [applications](https://reborn.hyperiums.com/_next/static/chunks/app/game/alliances/page-3592c65fa7c1e50c.js) — SHA-256 `43265856030135c5fab85ec89a223ca74f64bb27287ab37bba4934fc72f40caa`
- [reports](https://reborn.hyperiums.com/_next/static/chunks/app/game/events/page-966f5a5323225135.js) — SHA-256 `02fc2ae0bed4ccc9154d334d04bc0b1d3473871c921d013fbc84e19da9999072`
- [infiltration](https://reborn.hyperiums.com/_next/static/chunks/app/game/infiltration/page-a6ead743fe286545.js) — SHA-256 `7adbd84e14399aee2d97f008c47beb24354425a860845eaac527e482891b49f6`
- [detail](https://reborn.hyperiums.com/_next/static/chunks/app/game/planets/%5Bid%5D/page-ac536d6d91e68445.js) — SHA-256 `c1965c7c5c6a0645981b89aa2bb983795ac2aff8bd8343f8a8673009748729f2`
