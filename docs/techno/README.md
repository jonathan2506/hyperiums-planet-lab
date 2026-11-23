# Techno layered prototype

Open `/?type=techno` or select the Techno tab. The visual reference is the existing `docs/concepts/2026-11-16/techno-v3-288.png`, copied unchanged to the reference panel.

- Size 3 uses the existing `planetScale` mapping: 80% of Agro's diameter, with the same camera framing. Clouds, atmosphere and rings scale with the globe.
- All three surfaces are dry. Techno uses the authored terrain colors and has a terrain hue control.
- Default population is 0.88 versus Agro's 0.62. The shared settlement mask has broader dim urban regions with irregular bright cores. Warm gold/ivory lights contrast with the cool terrain, following the existing concept. Emission remains restricted to uniced land on the night side; zero population removes all city light.
- Clouds, irregular polar ice, soft twilight, atmosphere range 0.9–1.75, seeded geography, pause behavior and optional rings use the existing implementation. The ringed camera shows the equatorial rings at a shallow angle with a soft planetary shadow.

## Shared assets and controls

The lab loads Patchwork Districts, Long Viaducts and Prism Yards together. The surface picker selects the starting map. **Surface blend** reveals the other maps in seeded regions across the planet. Each 512 × 256 surface wraps around the globe. All previews share the selected terrain, `agro/cloud-weather.png` and `agro/settlements.png`. The settlement mask independently drives the warm night lights. The [generation prompts](surface-prompts.json) describe each design.

Storm strength blends calm fronts with the original cyclones, independently of coverage; Arcology and Outpost use calm weather, while Stratus retains full storms.

Six presets—Nexus, Vesper, Arcology, Cryos, Stratus and Outpost—vary terrain, clouds, ice, population and atmosphere. Outpost intentionally demonstrates low population while retaining Techno's material identity. Every parameter remains adjustable, with reset and recipe export. Techno recipes include `type: "techno"` and `planetSize: 3`. Population is an artistic control until connected to game data.

## Validation

`npm test` covers size, presets, shared asset selection and inherited ring alignment. `node scripts/agro-browser-check.mjs test techno` checks shader compilation, actual GPU resources, layer controls, population changes, reset, animation cap, mobile layout, ring behavior and absence of browser errors. Screenshots are stored in this directory. These software-renderer checks do not measure performance on every target GPU.
