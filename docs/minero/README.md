# Minero prototype — 2026-11-17

Open `/?type=minero` or select the Minero tab. Agro opens at `/?type=agro`, and the original baseline at `/?view=baseline`.

## Visual contract

- Size is 3.5 using the original `planetScale` function, or 90% of the size-4 Agro diameter. Camera framing is unchanged between types; the sphere and atmosphere scale together.
- Rust red, brown, copper, ochre and pale mineral formations follow `docs/baseline.md` and the approved v3 Minero concept. Ground stays geometrically smooth, with no displacement or mountain normal map.
- No surface water, shoreline tint, vegetation or ocean specular exists in the Minero shader branch. The entire surface alpha is 255 (solid land). Sea level is not exposed in the UI or exported Minero recipe.
- All six presets start with dust haze enabled at 0.55 opacity. The slider runs from 0.55 to 1. Each generated world gets a seeded dust position and drift.
- Polar ice, city emission, light angle and atmosphere remain adjustable. City growth preserves seeded settlement positions and fades emission on the sunlit hemisphere.
- Minero uses Agro’s warm amber emission color for its night-side city lights.

## Shared renderer and assets

`src/minero/config.ts` defines six presets and derives the documented scale. The existing lab, materials and renderer in `src/agro/` accept a production type. Minero uses a compile-time `MINERO` shader variant, so the water/vegetation/specular code is excluded. Mineral contrast is applied to luminance to preserve brown hues in dark areas. Pale-mineral tint and a constrained hue control provide variation within the production palette.

The original map is `public/planets/minero/surface.png`; the selectable Mars-like alternative is `public/planets/minero/surface-mars.png`. Both are 512 × 256 RGBA albedo maps: RGB is sRGB, alpha is constant solid land. The original was retained unchanged. The alternative depicts circular impact basins, crater fields and branching equatorial canyons, with no water or swirling atmospheric bands. Its prompt is recorded in `surface-mars-prompts.json`.

`public/planets/agro/settlements.png` is reused for settlement growth, local intensity, geographic variation, ice edges and dust density. Both surfaces load at startup and all eight views share them. The picker sets the starting surface and **Surface blend** reveals regions of the other map. Switching presets keeps both settings. Reset keeps the starting map and returns the blend to zero. Recipes store `surfaceId` and `surfaceBlend`. `concept.jpg` is only a UI reference.

The original mineral surface was generated with the built-in image generation tool, using the approved Minero concept as a palette reference. Exact prompt and original source location are in `asset-prompts.json`. To prepare it:

```sh
convert MINERO_MASTER.png -resize 512x256! -depth 8 rgb:/tmp/minero-surface.rgb
node scripts/prepare-minero-assets.mjs /tmp/minero-surface.rgb
```

`scripts/texture-utils.mjs` supplies the same longitude/pole continuity and PNG packing used by Agro. No illumination, city light, ice or haze is baked into the ground map.

## Controls

Mineral contrast, pale mineral tint, constrained mineral hue, geography distortion, polar ice, dust opacity/position/drift, population, light intensity, atmosphere strength/color, sun angle, orientation, rotation and seed. The shared internal parameter names `clouds`, `cloudPhase`, `cloudSpeed` and `cloudsEnabled` represent dust only for Minero. Recipes include `type: minero` and `planetSize: 3.5`. Population remains a normalized artistic control, not connected game data.

Day/night softness (`twilight`, default 0.32, range 0.03–0.6) controls wrapped diffuse illumination and the matching city/cloud transition on both planet types. It changes material lighting without adding textures, shadow maps or draw calls. The far night side remains dark. This is an artistic twilight approximation rather than volumetric atmospheric scattering.

## Validation

- Production build, TypeScript and all baseline/scheduler/layer tests pass.
- Unit tests check the exact relative scale, six dry presets, bare default, 512 × 256 dimensions, all-land alpha, longitude edges and constant polar texels.
- Isolated Chrome software-WebGL checks pass: shader compilation, correct type/scale, two shared textures, one geometry, no sea-level control, bare default, all parameter controls and toggles, preset/reset, population rendering changes, pause idling, animation cap, mobile overflow and offscreen culling. The same browser suite also passes for Agro.
- Five visible bare Minero views report two textures, one geometry and ten draw calls. One dust-enabled view adds a cloud-shell draw. Animation remained capped at 30 FPS in the test. Software rendering is functional validation, not a hardware performance guarantee.
- Desktop, variation, population and mobile captures are saved here. Run `node scripts/agro-browser-check.mjs test minero` against the isolated debugging Chrome on port 9225 and Vite on port 5317; omit `minero` to test Agro.

## Current limits

Minero now has two authored geological maps; major formations can still recur within each family. Dust is a cheap broad opacity effect driven by existing noise, not a physical dust-storm simulation. City lights remain an artistic population visualization. Additional surface families can be added through `src/planet/surfaceLibrary.ts` without changing the parameter model.
