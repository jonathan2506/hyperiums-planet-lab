import { defaultAgro, type AgroParameters, type PlanetKind } from '../agro/config';
import { atmosphereHueForSeed, dustMotionForSeed } from '../agro/worldGeneration';
import { defaultMinero } from '../minero/config';
import { defaultTechno } from '../techno/config';
import { studioSurfaceId, type StudioRecipe } from './recipe';

export function studioPlanet(kind: PlanetKind, seed: number, recipe: StudioRecipe, previous?: AgroParameters): AgroParameters {
  const defaults = {agro:defaultAgro,minero:defaultMinero,techno:defaultTechno}[kind];
  const p = previous ?? { ...defaults, ...(kind === 'minero' ? dustMotionForSeed(seed) : {}), longitude:0, ice:0, atmosphereHue:atmosphereHueForSeed(seed,kind,defaults.atmosphereHue) };
  const worldSeed = previous?.seed ?? seed;
  const surfaceSeed = previous?.surfaceSeed !== undefined || seed !== worldSeed ? {surfaceSeed:seed} : {};
  return { ...p, seed:worldSeed, ...surfaceSeed, surfaceId:studioSurfaceId, studioRecipe:recipe, surfaceEnabled:true,
    cloudsEnabled:true, citiesEnabled:true, atmosphereEnabled:true,
    clouds:p.clouds || 0.28, population:p.population || 0.6, cityIntensity:p.cityIntensity || 1.8 };
}
