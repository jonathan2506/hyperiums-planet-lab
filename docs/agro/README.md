# Agro layered prototype — 2026-11-17

The `/?type=agro` route is a working Three.js Agro material study. `/?view=baseline` preserves the original three-type preview. No game APIs or live population data are connected. Population is a normalized 0–1 visual control.

## Rendering and reuse

- One WebGL renderer draws the main view, the synchronized small view, and six preset views using viewport/scissor regions. One 64 × 48 sphere geometry and three GPU textures are shared. Each world has material uniforms, not a unique baked texture.
- Surface sphere combines albedo, thresholded water, procedural polar ice and night-only city emission. Surface lighting is diffuse, without an ocean specular hotspot. A cloud sphere at radius 1.008 uses the independent weather phase. A back-face atmospheric shell at radius 1.035 supplies a view/light-dependent rim.
- Rendering uses the existing 30 FPS scheduler, pauses when requested or the document is hidden, and culls offscreen views. A final invalidated frame clears the fixed canvas when all worlds leave the viewport. Main and small views share one motion state even when one is offscreen.
- DPR is capped at 1.5. There is no per-preview bloom framebuffer, volumetric atmosphere, displacement, mountain normal map or shadow map. Cloud density supplies a cheap surface-shadow approximation. Clouds also attenuate city emission.
- Default lighting targets roughly one third of the visible disk in darkness. Sun angle is adjustable. Lighting remains separate from the reusable texture assets.

## Shared assets

All runtime maps are in `public/planets/agro/`:

| File | Size | Channels / interpretation |
| --- | --- | --- |
| `surface.png` | 512 × 256 | RGB unlit albedo (sRGB), A derived elevation/land-water field (linear) |
| `cloud-weather.png` | 512 × 256 | R original cyclones, G calm cloud fronts; linear RGBA data, one shared GPU texture |
| `clouds.png` | 512 × 256 | Original grayscale map preserved as source; not loaded at runtime |
| `settlements.png` | 512 × 256 | R settlement growth ranking, G fine intensity variation, B terrain variation, A ice-edge variation; linear data |
| `concept.jpg` | 288 × 288 | UI reference image only, never used as a GPU planet map |

Budget: approximately 2 MiB for three RGBA8 GPU maps with full mip chains, excluding framebuffers/geometry. The runtime PNGs total about 1088 KiB before transfer compression. Texture count remains three as views and parameter changes are exercised.

Surface and cloud source images were generated with the built-in image generation tool using the approved v3 Agro image as reference. `asset-prompts.json` records the exact prompts and source locations. Settlement/control data was generated deterministically in `scripts/prepare-agro-assets.mjs`. The script blends longitude edges and makes pole-row texels constant. Shader texture sampling also corrects longitude derivatives, avoiding false coarse mip selection at the atan wrap.

To rebuild from the recorded generated masters:

```sh
convert SURFACE_MASTER.png -resize 512x256! -depth 8 rgb:/tmp/agro-surface.rgb
convert CLOUD_MASTER.png -resize 512x256! -colorspace Gray -depth 8 gray:/tmp/agro-clouds.gray
node scripts/prepare-agro-assets.mjs /tmp/agro-surface.rgb /tmp/agro-clouds.gray
```

## Controls

### Alternative surface: Alderaan · temperate forests

Select this option under **Surface texture** to use a cooler garden-world surface inspired primarily by REF-02 Alderaan, with REF-12 Endor and REF-25 Naboo from the local planet reference atlas. It adds emerald forests, sage valleys and gray-green mountain chains. The original remains the default. Changing surfaces preserves controls and applies to all previews; preset selection and Reset retain the selected surface.

Built-in image generation produced `surface-alderaan-master.png`; `surface-alderaan-prompts.json` records the complete prompt and reference entries. The albedo is entirely land, without baked water, clouds, ice, lighting or cities. `scripts/prepare-agro-garden.mjs` derives an artistic height field from broad forest/foothill brightness and ranks it by spherical surface area. This alternate shader path uses that elevation directly, giving approximately 20% default water and an approximately 71% maximum while retaining the narrow, subdued shoreline. The original material path is preserved.

Rebuild the additional 512 × 256 RGBA runtime map with:

```sh
convert docs/agro/surface-alderaan-master.png -resize 512x256! -depth 8 rgb:/tmp/agro-garden.rgb
node scripts/prepare-agro-garden.mjs /tmp/agro-garden.rgb
```

Both surface maps load at startup. **Surface blend** mixes their land colors and elevations in seeded regions before the shader applies water, ice and city lighting. Tests cover both surfaces' seam/pole continuity and water range across the six seeds and three distortion settings. Browser validation confirmed different dry/default/maximum views, unchanged controls during selection, exact restoration of the original surface, preset persistence, texture reuse and no shader/browser errors. `alderaan-preview.png` shows the result with calm clouds; `alderaan-clear.png` and `alderaan-water-0.71.png` isolate the terrain and maximum water.

The mountain/desert revision uses `surface-alderaan-mountains-master.png`, edited with built-in image generation to accentuate pale exposed summit rock and regional yellow-ochre deserts. Its exact prompt is in `surface-alderaan-mountains-prompts.json`. Garden-surface grading is neutral so gray rock and sand retain their authored colors. The first master remains available; elevation is preserved separately in `surface-alderaan-elevation.png`, keeping the same coastlines and water coverage. The subsequent subtle-mountain revision, `surface-alderaan-subtle-master.png`, reduces the exposed rock footprint and replaces bright summit bands with muted earthy ridges, while retaining the ochre plains. Its prompt is in `surface-alderaan-subtle-prompts.json`. Both earlier masters remain available. Rebuild the current runtime texture with:

```sh
convert docs/agro/surface-alderaan-subtle-master.png -resize 512x256! -depth 8 rgb:/tmp/agro-garden.rgb
convert docs/agro/surface-alderaan-elevation.png -depth 8 gray:/tmp/agro-garden-elevation.gray
node scripts/prepare-agro-garden.mjs /tmp/agro-garden.rgb /tmp/agro-garden-elevation.gray
```

### Water and other controls

Agro starts with a forest-dominated surface inspired by Yavin 4: the default water threshold is 0.20, giving approximately 20% water before polar ice. Water level spans 0–0.71; zero is fully dry, while the maximum is calibrated to roughly Earth's 71% water / 29% land ratio. Equal-area spherical sampling across the six preset seeds and geography distortion values 0, 0.22 and 1 measures approximately 67–73% water at maximum. The slider shows an elevation threshold, not a coverage percentage; geography and ice affect the visible result. The renderer also clamps older out-of-range Agro recipes to this limit.

The Agro height field blends the original elevation alpha (55%) with the shared broad terrain variation (45%), giving formerly flat ocean floors forested shelves and basins. Water progressively floods the same terrain. Newly exposed land uses layered green canopy variation from the existing settlement map, preserving fine detail without another texture. Most presets are land-rich; Pelagic demonstrates the maximum. Techno retains its existing height blend and water range, and Minero remains dry. `water-dry.png`, `water-default.png` and `water-maximum.png` show the range with clouds hidden for inspection.

Seed changes geographic rotation, small spatial distortion and settlement alignment deterministically. Water level thresholds the blended terrain height; land hue is independent of ocean and cloud colors. Polar ice uses seeded procedural fields projected around each pole: broad lobes, inlets and fine coastline variation replace a circular latitude edge. Each hemisphere has a distinct shape; the existing ice control scales coverage without adding texture maps. Cloud coverage changes the density threshold. Storm strength blends the calm field (0) into the original cyclone field (1) before coverage is applied. Weather position changes their shared longitude. Positive drift moves the weather in the same direction as the globe plus an independent relative speed, avoiding the old camera-space cancellation near drift 0.4. Two gentle bounded cross-axis rotations add motion across latitudes without distorting the texture. Both weather fields move together. A drift of zero freezes the weather relative to the surface, and Pause freezes the entire preview. Both 512 × 256 fields occupy separate channels in one texture. Cyclone cores turn locally around their authored eyes, fading the rotation into the surrounding clouds. The large and small storms rotate continuously in opposite directions, completing a revolution in approximately 38 and 30 seconds at maximum Cloud drift (about 95 and 74 seconds at drift 0.4). Their cores rotate rigidly while density blending feathers the boundary into the original outer fronts, avoiding accumulated UV shear or a snap at each full revolution. This is a texture animation rather than simulated convection. It follows Cloud drift and Pause, introduces no extra controls or textures, and adds one cloud texture lookup while storms are turning. Calm weather remains unchanged. Cloud shadows and city attenuation use the same blended density. Original storm texels are preserved exactly; the calm map has matched opacity statistics, though intermediate blends can redistribute local cloud cover. Population lowers a stable occupation threshold, preserving existing settlements as new areas appear; zero population emits no artificial light. Intensity is separate. Atmosphere strength/color, sun angle, orientation and rotation speed are independent controls. Layer toggles isolate their contributions. Reset restores the selected preset; Copy planet recipe exports all parameters as JSON, with a selectable text fallback if clipboard permission is unavailable.

## Verification

- `npm run build`: TypeScript and Vite production build pass.
- `npm test`: original baseline and scheduler regressions, deterministic seeds, monotonic settlement growth, zero-population emission, asset dimensions, longitude continuity and pole continuity pass.
- `scripts/agro-browser-check.mjs test`: isolated headless Chrome with software WebGL checks shader compilation, shared GPU resources, paused idling, parameter inputs, layer switches, preset selection/reset, rendering changes from population, scrolling, animation cap, mobile overflow and offscreen culling. It captures desktop, population extremes, variations and mobile views in this directory.
- Browser test uses a separate Chrome debugging session on localhost port 9225 and Vite on port 5317. The browser profile is `/tmp/hyp-agro-chrome`, not the user's profile. Run it with `node scripts/agro-browser-check.mjs test` after starting those processes.
- Observed five visible views: three textures, one geometry, fifteen draw calls. Animated checks observed 22–33 frames over 1.1 seconds on software WebGL, below the 30 FPS scheduling cap. Paused frame count remained constant. No shader/browser errors.

## Limits and next refinement

This is a first live implementation, not an exact reproduction of the generated concept. The shared weather texture provides an original field with two authored cyclones and a calm field with no large vortices. Blending and rotating these fields does not synthesize entirely new weather patterns. Sea-level control uses an artistic height proxy derived from surface colors, not physical elevation. The texture library currently has one geography source, so sufficiently many worlds will repeat recognizable formations. More shared maps can be added later without changing the parameter model. The visible polar ice and city granularity are deliberately exposed for further art direction. Headless software-renderer checks verify behavior, not production GPU performance on every device.

### Optional rings

Agro, Minero and Techno share the Rings toggle and controls for inner radius, width, warm/cool tint and band variation. Ring width starts at 0.62 planet radii, and opacity is fixed at 0.75. Randomize rings creates an enabled configuration; copied recipes include all ring settings. Rings start disabled in the lab. `ringParametersForSeed(seed, probability)` provides deterministic occurrence and appearance for future game integration; the game supplies the probability rather than the editor imposing one.

A single generated 256 × 1 RGBA radial profile (about 2 KiB including mipmaps) and a 128-segment annulus are reused by every view. The profile stores irregular band widths, pigment values and densities. A short graphite, slate-blue, sand and ivory ramp gives each ring broad color zones. Band variation shifts the streaks and the main gap. The profile uploads only when rings are first shown. Rings have no extra animation loop, per-planet texture or shadow map. The shader computes the planet's shadow analytically from the shared sun direction and planet radius, with a soft penumbra tied to Day/night softness. The planet depth buffer occludes the rear rings; the front rings blend over the globe. Rings lie in the equatorial plane. For ringed planets the camera sits 17° above that plane, with the ring axis rising 9.3° to the right on screen. Ringed views fit the globe, moon framing and outer ring radius within the available aspect ratio, with a small horizontal margin at the ring tips. The current prototype shades the planet's shadow on the rings; it does not cast ring shadows back onto the planet.

### Calm weather asset

The current calm field was revised with built-in image generation to match the user's satellite-cloud reference: irregular multidirectional fronts, varied cloud banks, uneven clear areas and softer fine detail replace the previous repeated diagonal streams. The full prompt and channel layout are in `cloud-chaotic-prompts.json`, the generated master is `clouds-calm-chaotic-master.png`, and the supplied visual reference is `clouds-morphology-reference.png`. The previous master and its prompt remain in `clouds-calm-master.png` and `cloud-weather-prompts.json`. The original storm map `clouds.png` remains unchanged. Prepare the packed runtime asset with:

```sh
convert public/planets/agro/clouds.png -depth 8 gray:/tmp/hyp-clouds-original.gray
convert docs/agro/clouds-calm-chaotic-master.png -resize 512x256! -colorspace Gray -depth 8 gray:/tmp/hyp-clouds-calm.gray
node scripts/prepare-cloud-weather.mjs /tmp/hyp-clouds-original.gray /tmp/hyp-clouds-calm.gray
```

The preparation step makes the calm field seamless and matches its opacity distribution to the original. Both fields retain full resolution and mipmaps. The GPU allocation remains RGBA8, as the previous grayscale PNG was already uploaded as RGBA8 by Three.js. The packed download is larger; the GPU texture count and dimensions are unchanged. Minero keeps its separate dust shader and has no Storm strength control.

The revised calm map is shared by Agro and Techno. Set Storm strength to 0 to inspect it alone; intermediate values blend into the preserved original cyclones. `clouds-calm-runtime-preview.png` shows the packed green channel at its actual 512 × 256 runtime resolution.
