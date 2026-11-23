# Integrating the new planets into Hyperiums Reborn

Give each game planet one saved visual recipe. Use that same recipe for its sidebar image, fleet avatar and animated detail view. The game continues to own the planet ID, production type, level, population and account preferences. The generator produces artwork from a family and a seed. It can run without React or a game connection.

## Run one known planet

From the project root with Node 24, run `npm ci`, then `npm test` and `npm run dev`. Open the printed local URL to see the eight-world gallery. Append `/?view=gallery&dna=G2-A-01F6` to the origin to inspect Agro seed 1842 with an Alderaan surface and one moon. A second fixture, `G2-T-0000`, exercises procedural Techno terrain, rings and zero moons. These are useful comparison worlds when moving the renderer into the game.

This example also runs directly from the root on Node 24. It exercises the complete persistence path without a browser.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { generatePlanet } from './src/gallery/generate.ts';
import { generatedDna, codeFromGeneratedDna } from './src/planet/dna.ts';
import { decodePlanetSpec, encodePlanetSpec } from './src/planet/spec.ts';

const dna = generatedDna('agro', 1842, 2);
const code = generatePlanet('agro', 1842, 2);
assert.equal(dna, 'G2-A-01F6');
assert.equal(codeFromGeneratedDna(dna), code);

const world = decodePlanetSpec(code);
const edited = { ...world.parameters, seed: 1843, cloudsEnabled: false };
const saved = encodePlanetSpec(world.kind, edited, world.ancestorSeed, world.generatorVersion);
const restored = decodePlanetSpec(saved);
assert.deepEqual(restored.parameters, edited);
assert.equal(generatedDna(restored.kind, restored.ancestorSeed, restored.generatorVersion), dna);
console.log(dna, restored.parameters.seed, restored.parameters.cloudsEnabled);
JS
```

## What to persist

| Value | Meaning | Game use |
| --- | --- | --- |
| Game planet ID | The game's existing stable identity | Primary key for ownership, links and game state. Multiple IDs can have identical artwork. |
| Short DNA, e.g. `G2-A-01F6` | Generation rules (G1 or G2), family (A/M/T) and a four-character base-36 seed in the integer range 0–999999 | Recreate a generated ancestor with `codeFromGeneratedDna`. Editing its weather or terrain leaves this ancestry intact. |
| Full planet code | Versioned JSON array returned **as a string** by `generatePlanet` or `encodePlanetSpec` | Store in a nullable text field such as `planet_spec`. Decode once and pass the returned parameters to both render paths. This is the authoritative value for curated worlds. |
| Gallery batch seed | Replays eight sample codes through `generateBatch(batchSeed, version)` | Reopen the same showcase using its complete URL. A batch contains several independent game-size seeds. |

On creation, map the game's production type to `agro`, `minero` or `techno`, choose a seed once, generate with explicit version 2 and persist the full code. For existing planets, one repeatable backfill is `hashSeed(String(gamePlanet.id)) % 1_000_000` using the existing helper in `src/planet/sprites.ts`. This is a proposed assignment rule. Use an immutable, consistently formatted ID. Different IDs can map to the same seed. A conditional write only where the spec is still null makes backfill retries safe and preserves curated assignments.

On read, prefer the saved spec. If importing a short DNA, expand it once. Validate incoming codes through the decoder and check the decoded family against the game record. For old unwrapped specs, ancestry is `world.ancestorSeed ?? Math.round(world.parameters.seed)` and the generator version is `world.generatorVersion ?? 1`. Carry those values forward when re-encoding edits, including changes to the world seed. New generation defaults to G2, while the bare encoder defaults to G1. Supply both arguments explicitly when preserving ancestry.

The codec reads V1–V6 setting layouts. V7 wraps a G1 recipe with an ancestor seed, and V8 wraps a G2 recipe. The decoder handles older limits, renamed terrain and retired fields. Keep existing flag bits, array slots, surface catalogue order and seeded selection behavior when evolving the format. Pin the generator, shader code and art revision together for visual comparisons. The full code captures settings, while shaders and texture files determine the rendered pixels. [Codec and legacy fixtures](../tests/planetSpec.test.mjs)

## What to bring into the game

| Entry point | Responsibility |
| --- | --- |
| [generate.ts](../src/gallery/generate.ts), [worldGeneration.ts](../src/agro/worldGeneration.ts) | Select family defaults, surface, color, weather, moons and rings from a seed. New worlds have a 50% procedural-surface draw. G2 uses a 15% ring chance and a 33% storm draw for Agro and Techno. Minero uses dust. |
| [dna.ts](../src/planet/dna.ts), [spec.ts](../src/planet/spec.ts) | Encode ancestry, expand DNA and validate saved recipes. These modules and their generator dependencies work in Node. |
| [planetTexture.ts](../src/surface/planetTexture.ts), [surfaceLibrary.ts](../src/planet/surfaceLibrary.ts) | For `surfaceId === 'studio'`, sample the recipe's mask layers and ramp using its surface seed, falling back to the world seed. Library surfaces use ordered image maps and a blend setting. |
| [renderer.ts](../src/agro/renderer.ts), [materials.ts](../src/agro/materials.ts), [camera.ts](../src/agro/camera.ts) | Browser runtime for **all three families**, including lighting, atmosphere, weather, night emission, rings, moons and still capture. |
| [PlanetGallery.tsx](../src/gallery/PlanetGallery.tsx) | Working caller showing one renderer per family and identical parameters for live views and PNGs. The game can import the functions directly. |
| [PlanetPreview.tsx](../src/planet/PlanetPreview.tsx), [baseline notes](baseline.md) | Local reproduction of the legacy sprite-based viewer. Use it to identify existing inputs and compare framing. |

For the first integration, preserve the source tree and import these entry points with their transitive dependencies. Bundle Three.js **0.169.0** from the lockfile. Copy the supplied family maps under `public/planets/{agro,minero,techno}/` to their origin-root `/planets/…` URLs. All families use Agro settlement/emission assets. Include the bundler-imported `src/surface/terrain-masks.webp` and resolve that import to an image URL in the host bundler. Include `public/game-image-inventory.json` for capture presets. The checked-in artwork is ready to use. Regenerating image assets requires separate preparation scripts and is unnecessary for ordinary builds.

## Replace the two rendering paths

**Start with the shared static avatar.** The inventory records ten square display sizes from 14 to 80 CSS pixels. Use the matching entry by context ID, including its `uniform`, `circular`, `sourceWidth` and `sourceHeight` values. The sidebar displays at 14 × 14 from an 80 × 80 PNG with uniform globe size. The controlled-planets card uses 80 × 80 from a 160 × 160 PNG and retains family scale. Entries with the same raster dimensions can differ in lighting and framing.

**Then migrate the shared live viewer.** Dashboard/network/infiltration, map selection and planet detail share this path. Size the host from the game's actual responsive layout. The observed desktop detail frame was 477 × 287 CSS pixels and the mobile sample was 104 × 137. Preserve the game's rotation preference, overlays and loading/error behavior. The old viewer used level and per-planet size inputs. The replacement uses each family's visual scale (1, 0.9 and 0.8) and a recipe-level population control in the range 0–1. If game size or live population should influence appearance, define that mapping explicitly with the owner. [Full context and sizing inventory](game-image-inventory/README.md)

Here is a browser adapter for one planet. Paths assume a module at the project root. Call it after its host element mounts. The returned cleanup owns the renderer. If an async mount resolves after navigation, immediately call the cleanup. For a page with multiple planets, use the gallery's family grouping.

```ts
import { createAgroRenderer } from './src/agro/renderer';
import { galleryGlobeZoom } from './src/agro/camera';
import { decodePlanetSpec } from './src/planet/spec';
import { studioSurfaceId } from './src/surface/recipe';
import inventory from './public/game-image-inventory.json';

export async function mountPlanet(host: HTMLElement, gameId: string, code: string, staticPlanets: boolean) {
  const { kind, parameters } = decodePlanetSpec(code);
  const engine = await createAgroRenderer(kind, parameters.surfaceId === studioSurfaceId);
  try {
    engine.setPaused(staticPlanets || matchMedia('(prefers-reduced-motion: reduce)').matches);
    const sidebar = inventory.items.filter(item => item.id === 'my-planets');
    const png = engine.renderStills(parameters, sidebar)['my-planets'].url;
    engine.register(host, () => parameters, gameId, galleryGlobeZoom);
    return { png, dispose: () => engine.dispose() };
  } catch (error) {
    engine.dispose();
    throw error;
  }
}
```

- **Canvas placement.** Give the host nonzero dimensions. The renderer appends a transparent viewport-sized canvas to `document.body` and draws into each registered host's screen rectangle. Port the `.agro-renderer` rule from [agro.css](../src/agro/agro.css) and check its stacking order against game dialogs and scroll containers. The renderer monitors page scroll and window resize. If an inner game panel scrolls, call `invalidate()` when its slot moves.
- **Lifecycle.** Share the engine across visible slots of the same family, use stable motion keys, and invalidate after parameter changes. Before switching an existing engine to procedural terrain, await `prepareStudio()`. Reapply `setPaused` when the account preference changes. There is no per-slot unregister API. Dispose and rebuild the affected group when its membership changes. Disposal releases observers, listeners, materials, textures and the WebGL context.
- **Static delivery.** `renderStills` can run without registering a live view. It returns a per-ID `{ canvas, url }` record at zero elapsed motion. Use the PNG data URL in an image or persist the canvas as a PNG blob. Generate only the required contexts and cache by full recipe, context ID and renderer/art revision. A list of avatars can display cached images with no active planet canvases. For a server-side bake, use a WebGL-capable browser process. Plain Node supports the generator and codec only.
- **Loading failure.** Keep a cached still or the current legacy image visible until the new viewer is ready. Missing textures, invalid codes and unavailable WebGL can each fail independently. Keep the stored recipe available for diagnosis.

## Rollout and acceptance

1. In the game repository, trace one sidebar avatar and one planet detail canvas back to their shared components and data loader. The inventory records observed deployed bundle IDs 84975 and 86518 as clues. Local game filenames and database schema must be identified in that checkout.
2. Add the optional visual field and a single resolver keyed by game planet ID. Introduce the new art behind a game-side switch. Start with a small cohort covering all three families. A second backfill run should write zero previously assigned rows.
3. Compare the known DNA fixtures above in the gallery, a sidebar, desktop detail and mobile detail. Check shape, motion, ring clearance and transparent PNG corners. Regenerate a still while the globe is rotating and verify the still holds its initial pose. Change a recipe, reload, and confirm that both paths use the edit.
4. Check static-planets mode, reduced motion, hide/show, repeated mount/unmount and a missing-art failure. Use `getPerformance()` to compare active view counts and resource use after repeated navigation. Keep map diagram nodes and production/race/unit icons on their existing paths.
5. Enable each shared component after its comparisons pass. Switching back to the legacy components should restore the old art immediately while retaining the new recipes for a later rollout.

For a coding assistant, the first deliverable in the game checkout is a single existing planet displayed by both shared components from one persisted spec. The gallery fixture, inventory and source tests above provide concrete acceptance cases before widening the migration.
