import {
  agroWaterRange, atmosphereStrengthRange, defaultAgro, maxPolarIce, mineroDustOpacityRange,
  type AgroParameters, type PlanetKind,
} from '../agro/config.ts';
import { atmosphereHueForSeed, defaultWorldOdds, worldFeatures } from '../agro/worldGeneration.ts';
import { defaultMinero } from '../minero/config.ts';
import { defaultTechno } from '../techno/config.ts';
import { surfaceLibrary } from '../planet/surfaceLibrary.ts';
import { encodePlanetSpec, type GeneratorVersion } from '../planet/spec.ts';
import { starterRecipe } from '../surface/palette.ts';
import { seededRandom } from '../surface/patterns.ts';
import { studioSurfaceId } from '../surface/recipe.ts';

export const familyNames = { agro: 'Agro', minero: 'Minero', techno: 'Techno' } as const;
const defaults = { agro: defaultAgro, minero: defaultMinero, techno: defaultTechno };

// Short DNA identifies a specific generation rule set. Preserve earlier odds for replay.
const g1Odds = { moons:[1/3,1/3,1/3], rings:0.10, storms:0.25 };
export function generatePlanet(kind: PlanetKind, seed: number, version: GeneratorVersion = 2) {
  const random = seededRandom(seed ^ 0x2ad78f);
  const roll = (min = 0, max = 1) => Math.round(100 * (min + (max - min) * random())) / 100;
  const { moons, rings, storms, dust } = worldFeatures(seed, version === 1 ? g1Odds : defaultWorldOdds, kind);
  const procedural = random() < 0.5;
  const surfaces = surfaceLibrary[kind];
  const surface = procedural ? {
    surfaceId: studioSurfaceId, studioRecipe: starterRecipe(familyNames[kind]),
    surfaceSeed: Math.floor(random() * 1000000),
  } : {
    surfaceId: surfaces[Math.floor(random() * surfaces.length)].id, surfaceBlend: roll(),
  };
  const parameters: AgroParameters = {
    ...defaults[kind], ...surface, seed,
    seaLevel: kind === 'agro' ? roll(agroWaterRange.min, agroWaterRange.max) : 0,
    hue: kind === 'minero' ? roll(-0.08, 0.08) : roll(-0.2, 0.2),
    blueTint: kind === 'techno' ? roll() : 0,
    mineralContrast: kind === 'minero' ? roll(0.5, 1.8) : defaultAgro.mineralContrast,
    dustTint: kind === 'minero' ? roll() : 0,
    terrainWarp: roll(), ice: roll(0, maxPolarIce[kind]),
    clouds: kind === 'minero' ? roll(mineroDustOpacityRange.min, mineroDustOpacityRange.max) : roll(),
    cloudPhase: roll(), cloudSpeed: roll(), ...dust, ...storms,
    cloudsEnabled: random() < 0.9, citiesEnabled: random() < 0.9, atmosphereEnabled: random() < 0.95,
    population: roll(), cityIntensity: roll(0, 4),
    atmosphere: roll(atmosphereStrengthRange.min, atmosphereStrengthRange.max),
    atmosphereHue: atmosphereHueForSeed(seed, kind, defaults[kind].atmosphereHue),
    sunAngle: defaultAgro.sunAngle, twilight: defaultAgro.twilight,
    longitude: defaultAgro.longitude, rotationSpeed: defaultAgro.rotationSpeed,
    ...moons, ...rings,
  };
  return encodePlanetSpec(kind, parameters, seed, version);
}

export function generateBatch(batchSeed: number, version: GeneratorVersion = 2) {
  const random = seededRandom(batchSeed);
  const extraFamilies: PlanetKind[] = ['agro', 'minero', 'techno'];
  const families = [...extraFamilies, ...extraFamilies];
  const used = new Set<number>();
  return Array.from({ length: 8 }, () => {
    // Preserve the six original worlds in saved batches, then draw two distinct extra families.
    const pool = families.length ? families : extraFamilies;
    const [kind] = pool.splice(Math.floor(random() * pool.length), 1);
    let seed = Math.floor(random() * 1000000);
    while (used.has(seed)) seed = (seed + 1) % 1000000;
    used.add(seed);
    return generatePlanet(kind, seed, version);
  });
}
