# Hyperiums planet lab

The home page opens the **Planet Gallery** with eight generated worlds. Each card opens its exact recipe in Planet Lab. The header also links to Planet Lab and Surface Studio.

For the game owner and coding assistant, start with the [Hyperiums Reborn integration handover](docs/game-integration.md). It covers assigning DNA to existing game planets, saving edited recipes, and replacing both avatar images and live viewers.

The **Agro planet lab** at `/?type=agro` has an adjustable layered 3D planet, a main preview capped at the measured in-game detail view (477 × 287 CSS pixels on desktop, 104 × 137 on mobile) and a synchronized 144px preview, and six seeded variants sharing 512 × 256 terrain maps and a 768 × 384 night-light texture. It uses one WebGL renderer and one shared sphere geometry. Surface/ice, clouds, city emission and atmosphere can be adjusted independently. The last approved Agro concept is shown alongside the live render.

The **Minero** tab (`/?type=minero`) adds six dry Mars-like mineral worlds, rendered at the documented size 3.5 / 90% of Agro. It uses a dedicated rust/ochre surface and shares the settlement detail and emission textures. Water and ocean reflection are absent from its shader. Dust haze is enabled by default over its mineral terrain. Polar ice, night cities and a thin warm atmosphere are adjustable. See [Minero prototype notes](docs/minero/README.md).

The **Techno** tab (`/?type=techno`) adds six blue/violet worlds at the documented size 3 / 80% of Agro. Choose a dry engineered surface from Patchwork Districts, Long Viaducts and Prism Yards. Each uses the shared weather and settlement detail maps plus the selected emission texture for its warm metropolitan lights. Clouds, irregular ice, atmosphere and rings use the shared layer system. See [Techno prototype notes](docs/techno/README.md).

Agro, Minero and Techno open with **Procedural · Surface Studio** selected. To blend the original artwork, choose a map under **Surface texture**, then move **Surface blend**. At 0% the planet uses the selected map. At 100% it uses the map at the end of the sequence shown below the slider. In between, seeded regions reveal the other terrain, including a third map on Techno. Agro blends elevation along with land color, so water and night cities follow the new coastlines. Each lab loads its own surface maps once per renderer and shares them across previews and still PNGs. **Light & motion → Day/night softness** adjusts a shared twilight profile for terrain, cloud/dust lighting and city emission, with a softer default of 0.32 on all prototypes.

**Low · River towns** supplies the night lights for all three planet types. The first positive step on both Population and Light intensity matches the former Population 1.0 and Light intensity 3.06 setting. Raising Population reveals fainter towns and connecting streets. Light intensity adjusts their brightness. Setting either slider to zero turns the lights off. Saved codes using a retired emission map load with River towns.

**Clouds → Storm strength** blends calm fronts (0) with the original cyclones (1). The calm map now follows the supplied satellite reference, with irregular multidirectional cloud banks and softer detail. Both full-resolution weather fields share one packed texture; coverage remains independently adjustable on Agro and Techno.

Run `npm run dev`, then open the local URL. The original three-type baseline remains at `/?view=baseline`; its source and regression tests are preserved. The new renderer lives in `src/agro/`. See [Agro implementation and validation](docs/agro/README.md) for asset packing, controls, costs and limitations.

## Random planet gallery

Open **Planet gallery** in any lab or visit `/?view=gallery`. Each batch contains eight worlds: two Agro, two Minero, two Techno, and two more drawn from distinct families. Each card shows its rotating 3D planet in the measured detail frame (477 × 287 CSS pixels on desktop, 104 × 137 on mobile), followed by PNG stills at the 14 documented in-game sizes. Use **Pause animation** to freeze the live views or **Open in lab** to edit a world.

**Planet DNA** is a nine-character identifier for a generated world. For example, `G2-A-01F6` selects generator version 2, Agro, and world seed 1842 in base 36. Paste it into **Recreate from DNA** or visit `/?view=gallery&dna=G2-A-01F6` to recreate the planet and inspect its decoded attributes. Earlier G1 identifiers and batch links replay with their original generation odds. Generation works across browsers without a lookup service. The gallery URL also restores a whole batch on refresh.

The lab's **Planet code** saves the full visual recipe. **Planet DNA** underneath identifies the generated ancestor and stays fixed as you edit. A preset or older code uses its family and stored world seed as its starting DNA. If you edit the world seed, the full code also records the original ancestor seed. The gallery still accepts full planet codes and existing `?spec=` links.

## Surface Studio

Open **Surface Studio** from any planet preview, or visit `/?view=surfaces`. The standalone editor blends grayscale mask layers from top to bottom, starting with the base mask. Change each mask’s size and rotation, then adjust the blend mode and amount on additional layers. Switch between the globe and the flat map to inspect the colored surface or its grayscale composite. The linear color ramp has editable colors and positions for each stop.

Use **Preview this planet** to open the selected Studio seed in the normal planet lab with weather, atmosphere and night-side city lights enabled. Minero uses its dust haze. The **Surface texture** menu also offers **Procedural · Surface Studio** for the current world seed. **Edit in Surface Studio** reopens the ordered masks, transforms, stops and color variation. Use **Randomize surface** beside **Surface seed** to reroll the terrain and its seeded palette independently of the world seed. Enter a previous surface seed to reproduce it. In **Six different worlds**, each procedural card displays its own surface seed. **Generate six worlds** rolls moons and rings for all three families and assigns fresh seeds to procedural surfaces. Under **Moons** and **Rings**, the defaults are equal chances of zero, one or two moons and a 15% ring chance. Agro and Techno also roll storms with an editable 33% chance under **Clouds**. Minero rolls dust position and drift for each generated world. Selecting a card opens its displayed surface. Individual seed edits follow the card while the page is open. Planet codes store a separate surface seed in V6; V5 procedural codes continue to use the world seed. The hero, small view, seeded presets and PNG gallery use the same surface generator. Lighting, weather and optional polar ice are applied over the Studio albedo.

The variations row shows ten consecutive seeds using the current layer stack, ramp and preview channel. Each card names its selected ramp. **Base color ramp → Ramp probabilities** sets the relative weights for Basic and three family variants, initially 80, 12, 6 and 2. If all weights are zero, the seed uses Basic. **Ramp selection** lets you choose any variant directly or return to **Weighted by seed**. Rare ramps generate four to six stops with a narrow shoreline or accent transition. Editing a variant saves its stops for that family’s recipe. **Restore generated stops** resumes seeded layouts. **Color variation** defaults to 85% and controls the seed’s color shift within the selected ramp. At zero the selected stop colors are used exactly. Older codes open with Basic at 100%. The ramp below the editor shows the selected seed’s resulting colors. Select a globe to inspect it at full size. Editing the recipe updates the whole row. Shuffle moves to the group containing the new seed. **Seed mask pairs & blend** is on by default for new recipes. Each seed blends two different base layers or blends a detail overlay onto a base. Spares participate. Each ten-seed row cycles through distinct eligible pairs before repeating. Reordering the same layers preserves their seeded selection. A detail-only stack borrows a base from its family, and a lone base borrows a family detail. Two or more bases can blend on their own. The second mask’s blend amount varies by up to 25 percentage points. Each card shows its pair and effective amount. Planet Lab and saved planet codes reproduce the selection. Turning the option off restores the manual pair.

Each family starts with two enabled masks and an editable palette. Agro combines Alderaan forest canopy with branching river basins. Minero cuts terraced canyons into cratered Mars highlands. Techno overlays paired transit corridors and stations on Patchwork Districts. Verdant Continents, Alderaan terrain brightness, Mineral Bands, Long Viaducts and Prism Yards are also available as grayscale artwork. Agro also offers Strip fields and Center-pivot farms. Techno adds Ring wards and Dome clusters. On Agro, Strip fields and Center-pivot farms skip the darkest 20% of the base mask’s grayscale range and fade in between 20% and 25%. This coastline follows the base after inversion and before the color ramp. These four overlays use the full grayscale range before the terrain color ramp. In **Mask settings**, **Invert mask** swaps black and white. On these overlays the shapes change polarity while the surrounding terrain keeps its original values. The blend amount controls their strength. Planet codes store inversion per layer. River basins, Terraced canyons and Transit corridors also belong to the overlay pool. The shared noise masks count as bases when added to a recipe. To compare them on the same terrain, turn off **Seed mask pairs & blend**, keep the base enabled, and toggle one overlay at a time. Add and edit spares freely, and enable up to two masks. In manual mode the first enabled row is the base. The second blends over it before the color ramp. Each layer has a seed offset for rerolling it independently. Switching families retains each recipe until reload.

The eight artwork masks share one 1.74 MB WebP atlas built from the 1774 × 887 masters. Studio and the active Planet Lab world use 1024 × 512 maps. The comparison rows use smaller maps with the same seeded geometry. In Studio, choose **Flat map → Actual pixels** to inspect the terrain at full resolution. To rebuild it from the original surface maps, run `python3 scripts/prepare-studio-masks.py` with Pillow and NumPy. The nine procedural family masks are drawn from seeded vector shapes. Shuffle changes the orientation of the base artwork and the layout of the generated network. Entering the same seed restores the same pattern for the same layer settings.

## Storing a planet

Store the **Planet code** from **Planet controls** in one `TEXT` column such as `planet_spec`. Paste it into the same field and choose **Load code** to open that planet, including its type, surface, seeds and all layer settings. The loaded URL can also be bookmarked. Animation starts at its initial phase.

`src/planet/spec.ts` exports `encodePlanetSpec(kind, parameters)` and `decodePlanetSpec(code)`. The planet code is a compact JSON array beginning with the version, planet type, surface ID and six layer switches packed into an integer. Version 2 keeps the numeric settings in their original slots and appends the emission density. Version 3 Techno codes append the blue terrain tint. Version 4 stores tint and surface blend for every type. Versions 1–3 load with zero blend. Versions 1–2 use zero tint. Version 1 codes load with Low density. Disabled layers keep their settings. Each code contains every value, so changes to preset defaults leave saved recipes intact.

When adding a specification, give the new layout its own version and keep the V1 reader with an explicit default for the added field. The saved-row test pins the V1 layout.

## In-game sizes and still PNGs

All three labs now include **In-game sizes · still images** below the existing comparison. See the current planet at 14, 22, 24, 26, 28, 36, 40, 44, 52 and 80 CSS pixels, plus measured dashboard, map-panel, desktop-detail and mobile-detail rectangles. Every gallery image is a still PNG; labels distinguish static versus animated usage in the game, and measured versus source-verified contexts. Editing the recipe updates the stills. Individual PNGs and the JSON inventory are downloadable.

Choose **Original** or **Filtered** above the gallery to compare the same capture at its game display size. Moving the Contrast or Sharpness slider selects Filtered. Setting both sliders to zero reproduces the original PNG. Downloads use the selected version. These gallery controls work on captured pixels independently of the live 3D view and planet recipe.

The 14 px **My planets** preview uses a uniform globe size; the other sizes retain the local type scale. Small exports match the game’s `max(2 × size, 80)` source resolution and circular clipping, including ring clipping. Large views are responsive samples and scroll rather than shrink on narrow screens. Read [the inventory and measurement limits](docs/game-image-inventory/README.md) for page coverage and provenance.

## Moons

All three labs include **Moons → Enable Moons**, a one/two count control and **Randomize moons**. Like rings, the layer starts disabled. Randomization enables it and varies count, size, placement and surface patches. Changing the world seed regenerates the moon configuration while preserving the switch; switching moons off and on retains the configuration. Copied recipes include `moonsEnabled`, `moonCount` and `moonSeed`.

REF-04 Bespin supplies the size and near-limb placement reference: each moon is 8–16% of its planet’s diameter (approximately the reference size through twice that size). Moons now travel on circular orbits inclined 25–40° to the equator, independently of axial rotation and cloud drift. Each keeps the same local face toward its planet (synchronous rotation). Outer moons travel more slowly: the period scales with orbital radius to the power 1.5. Time is compressed for visibility: an orbit at 1.4 planet radii takes two minutes. Ringed orbits sit beyond the outer ring edge, and two moons use separated orbital radii, preventing physical collisions throughout their paths. Natural projected overlaps and planet occlusion are allowed as moons pass in front or behind. Ringed worlds use a shallow view from above the equator in both live previews and stills. The camera fits the ring tips. Distant moons can extend beyond the frame.

`moonParametersForSeed(seed, probability)` supports reproducible occurrence independently from rings (default probability 0.5); the lab’s randomize button requests probability 1. Moon materials reuse the polar-ice value noise for gray terrain with darker patches and follow the planet’s sunlight. No moon image maps are loaded or generated. All views share one 24 × 16 sphere geometry; each visible moon adds one draw call and 720 triangles. Materials and shared geometry are disposed with the renderer and included in performance accounting.

The **Pause animation** button freezes planet, clouds and moons together. Moons continue orbiting when planet rotation and cloud drift are set to zero. Disabling moons freezes their elapsed orbital time; enabling them resumes the same phase. Main and small previews share one clock. Reset restores phase zero, and exported stills always use the same reproducible initial phase. Reduced-motion preferences start paused; hidden/offscreen scenes suspend without catching up through hidden time.

`npm test` covers deterministic generation, both counts, size bounds, full-orbit collision clearance, Kepler scaling, tidal locking, constant framing and toggle restoration. `node scripts/moons-browser-check.mjs` uses the isolated Chrome instance on port 9225 to verify all three labs, toggles, counts, randomization, moons with rings, unchanged texture counts, independent moon motion with stationary terrain, pause/resume, offscreen idling, reduced motion and mobile layout. Visual checks are saved to `/tmp/moons-*.png`; [two Agro moons](docs/agro/moons.png) and [moons with rings](docs/agro/moons-rings.png) show the reference treatment.

## Planet reference archive

Open **Reference archive** in the lab header, or visit `/?view=references`. The 33 worlds from your supplied collage have stable IDs (`REF-01`–`REF-33`), searchable visual traits, approximate palettes, individual links, a clickable original image, and comparison for up to three worlds. Copy individual or combined design briefs for future planet requests. The original image is archived unchanged, and the full catalogue is downloadable as JSON. See [the reference guide](docs/references/README.md) for all entries and suggested Agro, Minero and Techno starting points.

## Original baseline

A local reproduction of the Agro, Minero, and Techno planet previews in [Hyperiums Reborn](https://reborn.hyperiums.com/). The visuals preserve the existing renderer, textures, lighting, and atmosphere, with centered, responsive framing. Rendering is capped at 30 FPS; time-based rotation preserves the original 60 Hz speed, and paused or hidden previews do no continuous rendering. The page contains three stacked preview rows, without game UI or account access.

## Run locally

Requires Node.js 24 (tested with 24.14.1) and npm.

```sh
npm ci
npm run dev
```

Open the Local URL printed by Vite (normally http://127.0.0.1:5317). The development server binds only to loopback. All 132 planet sprites are included locally, so the running preview does not request data from the game.

```sh
npm test          # Compare algorithms against captured original modules; check assets
npm run typecheck
npm run build    # TypeScript check and production output in dist/
npm run preview  # Serve the production build locally
```

## Structure

- `src/planet/PlanetPreview.tsx`: React mounting, animation, observers, pause, and cleanup.
- `src/planet/scene.ts`: direct Three.js scene construction and resource ownership.
- `src/planet/renderLoop.ts`: 30 FPS scheduling, invalidation, and idle suspension.
- `src/planet/texture.ts`: the original texture-generation algorithm, adapted into readable TypeScript.
- `src/planet/sprites.ts` and `catalogue.json`: deterministic sprite selection and original catalogue ordering.
- `src/samples.ts`: the three fixed demonstration fixtures.
- `docs/baseline.md`: technical reference, responsiveness, interfaces, and deliberate limitations.
- `docs/provenance.json` and `docs/reference/`: source URLs, checksums, and small original reference excerpts used for validation.
- `docs/validation.md`: recorded test results and a screenshot. Open `/validation.html` on the dev server to repeat the original/adapted browser comparisons and lifecycle checks.

## Baseline versus future work

Three.js is pinned to **0.169.0**. The viewer keeps the soft procedural surface and uniform atmospheric shell. The camera now centers each planet and fits the largest sphere plus atmosphere inside the frame, including after resizing. Its first optimization keeps rotation at the original nominal 60 Hz speed (about 52.36 seconds per revolution at size 4) while rendering at up to 30 FPS. Paused planets render only when invalidated, such as by resizing; offscreen and hidden-document previews cancel their callbacks and resume without catching up through hidden time. It does not yet add cloud layers, night-side emission, new terrain, improved atmosphere, or changes to resolution, pixel ratio, antialiasing, or scene detail. Those changes should be compared against this baseline in a later milestone.

The local samples use synthetic stable IDs, level 1, and planet sizes 4 (Agro), 3.5 (Minero), and 3 (Techno), corresponding to relative sphere scales of 100%, 90%, and 80%. They are not live account planets. The original sprite art and captured logic come from Hyperiums Reborn; this project does not claim authorship or a new license for those materials. See the provenance record before redistributing them.

To refresh assets from the recorded public source URLs, run `npm run assets:fetch`. The original deployment URLs are versioned and may stop being available; the committed local copies are sufficient for normal use.

## Live performance readout

Agro, Minero and Techno labs include a **3D performance** panel above the previews. It samples the shared renderer once per second without requesting extra frames or re-rendering the editor. The original baseline and reference archive are unchanged.

- **Rendered FPS** counts actual rendered frames, with the existing 30 FPS target (33.3 ms/frame). Frame interval and CPU render time show p95 to expose stutters; details include means and intervals above 50 ms. CPU time covers scene updates and WebGL submission, not asynchronous GPU execution. Short startup windows show no FPS until at least 500 ms have elapsed.
- **Resources** includes the last frame's draw calls and triangles across visible previews, uploaded texture/geometry counts, shader programs, cached surfaces, drawing-buffer resolution and effective DPR. Shared resources count once. Counts remain those of the last frame while idle.
- **Memory** includes an RGBA8 texture estimate with exact mip chains for all owned maps, including cached surfaces and the ring map, plus shared geometry buffer bytes. These are asset estimates, not total GPU memory; framebuffer/MSAA/driver allocations are excluded. Optional `performance.memory` reports approximate page-wide JS heap, with an explicit unavailable state in unsupported browsers. It does not isolate the 3D display's heap.
- **Save baseline** retains a snapshot for comparison during the current page session. **Export report** downloads current metrics, any saved baseline, timestamp, viewport and browser information as JSON. Compare identical viewport, visible previews, motion and layer settings after warm-up; repeat on target hardware. Initial shader compilation and newly loaded surfaces may temporarily spike timing.

Project warning thresholds are FPS below 27, p95 frame interval above 50 ms, p95 CPU render above 16.7 ms, more than 64 calls or 300,000 triangles per frame, and more than 32 MiB estimated textures. They are initial review guardrails, not hardware guarantees or an automatic quality adjustment. Paused, hidden, offscreen and static scenes are marked idle rather than reported as slow; renderer errors remain visible. Timing storage is bounded to 240 samples and monitoring is cleaned up on unmount. No dependencies or GPU synchronization calls are added.

`npm test` includes deterministic monitor checks for cadence, CPU cost, stalls, idle/resume transitions, bounded storage and mip estimates. With an isolated Chrome debugging instance on port 9225, run `APP_URL=http://127.0.0.1:5317 node scripts/performance-browser-check.mjs` to verify all three labs, paused/offscreen idling, baseline/export, and mobile layout. Screenshots go to `/tmp/planet-performance-{desktop,mobile}.png`; headless software rendering is for functional checks, not a hardware performance benchmark.

Metric semantics: [Three.js renderer information](https://threejs.org/docs/pages/WebGLRenderer) and [limitations of browser heap reporting](https://developer.mozilla.org/en-US/docs/Web/API/Performance/memory). The implementation uses the installed Three.js 0.169 API.

## Private Cloudflare Pages demo

Connect the private GitHub repository to **Cloudflare Pages** using the production branch `main`, repository root, build command `npm run build` and output directory `dist`. Use Node 24 for the build. The root `functions/_middleware.js` and `public/_routes.json` protect the gallery, deep links and direct asset requests. Cloudflare builds new deployments from Git pushes. [Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/) · [Pages middleware](https://developers.cloudflare.com/pages/functions/middleware/)

Set the encrypted **GALLERY_PASSWORD** secret for Production. Set it separately for Preview if preview links should accept a password. Redeploy after changing a binding. The browser sign-in uses the fixed username `reborn` and the shared password. Without the secret the deployment returns HTTP 503. An incorrect or missing login returns 401. Select **Fail closed** in Pages Functions settings so a quota error also blocks content. Before sharing, open the home page and a direct texture URL in a fresh private window and verify both prompt for credentials. The local Vite dev and preview servers serve directly without the Pages middleware. [Cloudflare secret bindings](https://developers.cloudflare.com/pages/functions/bindings/#secrets)
