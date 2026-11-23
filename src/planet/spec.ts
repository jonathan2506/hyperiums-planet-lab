import { maskSizeRange, maxActiveMasks, isStoredStudioRecipe, isRetiredMask, starterLayers, studioSurfaceId } from '../surface/recipe.ts';
import { mineroDustOpacityRange, maxAtmosphereHue, atmosphereStrengthRange, clampPolarIce, ringOpacity, ringView, ringWidthRange, defaultAgro, type AgroParameters, type PlanetKind } from '../agro/config.ts';
import { isEmissionDensity } from './emissionLibrary.ts';
import { findSurface } from './surfaceLibrary.ts';

// V1 wire order. Keep these slots and flag bits fixed for saved recipes.
export type GeneratorVersion = 1 | 2;
const flags = ['surfaceEnabled', 'cloudsEnabled', 'citiesEnabled', 'atmosphereEnabled',
  'ringsEnabled', 'moonsEnabled'] as const;
type NumberField = Exclude<keyof AgroParameters, typeof flags[number] | 'surfaceId' | 'emissionDensity' | 'blueTint' | 'surfaceBlend' | 'studioRecipe' | 'surfaceSeed'>;
// Keep the retired effect slot at zero and preserve the legacy ring camera settings.
const legacySlots = {reservedGlow:0, ringTilt:90 - ringView.elevation, ringAngle:ringView.positionAngle};
type WireNumberField = NumberField | keyof typeof legacySlots;
const ranges = {
  seed: [0, 999999], seaLevel: [0, 0.71], hue: [-0.2, 0.2], terrainWarp: [0, 1],
  ice: [0, 0.55], mineralContrast: [0.5, 1.8], dustTint: [0, 1],
  clouds: [0, 1], stormStrength: [0, 1], cloudPhase: [0, 1], cloudSpeed: [0, 1],
  population: [0, 1], cityIntensity: [0, 4], atmosphere: [0.9, atmosphereStrengthRange.max], atmosphereHue: [0, 1],
  sunAngle: [0, 120], twilight: [0.03, 0.6], reservedGlow: [0, 1], longitude: [0, 6.28], rotationSpeed: [0, 1],
  moonCount: [1, 2], moonSeed: [0, 999999], ringInner: [1.1, 1.7], ringWidth: [0.2, ringWidthRange.max],
  ringTilt: [0, 75], ringAngle: [-90, 90], ringTint: [0, 1], ringOpacity: [0.1, 1], ringVariation: [0, 1],
} satisfies Record<WireNumberField, [number, number]>;
const numberFields = Object.keys(ranges) as WireNumberField[];

function planetSettings(kind: PlanetKind, parameters: AgroParameters) {
  const mask = flags.reduce((bits, key, index) => bits | (Number(parameters[key]) << index), 0);
  const wireParameters = {...parameters, ...legacySlots, ringOpacity};
  const settings = [kind, parameters.surfaceId, mask, ...numberFields.map(key => wireParameters[key]), parameters.emissionDensity];
  settings.push(parameters.blueTint ?? 0, parameters.surfaceBlend ?? 0);
  if (parameters.surfaceId === studioSurfaceId) {
    if (parameters.surfaceSeed !== undefined) return [6, ...settings, parameters.studioRecipe, parameters.surfaceSeed];
    return [5, ...settings, parameters.studioRecipe];
  }
  return [4, ...settings];
}

// V7 carries the G1 ancestor seed when an edit changes the world seed.
// V8 records a G2 ancestor, including when its seed matches the recipe.
export function encodePlanetSpec(kind: PlanetKind, parameters: AgroParameters, ancestorSeed = Math.round(parameters.seed), generatorVersion: GeneratorVersion = 1): string {
  const settings = planetSettings(kind, parameters);
  if (generatorVersion === 2) return JSON.stringify([8, ancestorSeed, settings]);
  return JSON.stringify(ancestorSeed === Math.round(parameters.seed) ? settings : [7, ancestorSeed, settings]);
}

export function decodePlanetSpec(code: string): { kind: PlanetKind; parameters: AgroParameters; ancestorSeed?: number; generatorVersion?: GeneratorVersion } {
  let values: unknown;
  try { values = JSON.parse(code); }
  catch { throw new Error('Enter a complete planet code.'); }
  let ancestorSeed: number | undefined;
  let generatorVersion: GeneratorVersion = 1;
  if (Array.isArray(values) && (values[0] === 7 || values[0] === 8)) {
    if (values.length !== 3 || !Number.isInteger(values[1]) || values[1] < 0 || values[1] > 999999) {
      throw new Error('Invalid planet ancestor seed.');
    }
    generatorVersion = values[0] === 8 ? 2 : 1;
    ancestorSeed = values[1];
    values = values[2];
  }
  if (!Array.isArray(values) || ![1, 2, 3, 4, 5, 6].includes(values[0])) throw new Error('Unsupported planet code version.');
  const version = values[0];
  if (values.length !== 4 + numberFields.length + (version - 1)) throw new Error('Incorrect number of planet settings.');
  const [, storedKind, storedSurfaceId, mask] = values;
  const kind: unknown = storedKind;
  const surfaceId = kind === 'techno' && storedSurfaceId === 'terraces' ? 'prism-yards' : storedSurfaceId;
  if (kind !== 'agro' && kind !== 'minero' && kind !== 'techno') throw new Error('Unknown planet type.');
  if (typeof surfaceId !== 'string') throw new Error('Invalid surface ID.');
  if (!Number.isInteger(mask) || mask < 0 || mask >= 2 ** flags.length) throw new Error('Invalid layer switches.');
  const storedEmission = version === 1 ? 'low' : values[4 + numberFields.length];
  const emissionDensity = storedEmission === 'medium' || storedEmission === 'high' ? 'low' : storedEmission;
  if (!isEmissionDensity(emissionDensity)) throw new Error('Unknown emission map.');
  const blueTint = version >= 3 ? values[5 + numberFields.length] : 0;
  if ((version === 3 && kind !== 'techno') || !Number.isFinite(blueTint) || blueTint < 0 || blueTint > 1) {
    throw new Error('Invalid blue terrain tint.');
  }
  const surfaceBlend = version >= 4 ? values[6 + numberFields.length] : 0;
  if (!Number.isFinite(surfaceBlend) || surfaceBlend < 0 || surfaceBlend > 1) throw new Error('Invalid surface blend.');
  const parameters: AgroParameters = { ...defaultAgro, surfaceId, emissionDensity, blueTint, surfaceBlend };
  const studioRecipe = values[7 + numberFields.length];
  if (version >= 5) {
    if (surfaceId !== studioSurfaceId || !isStoredStudioRecipe(studioRecipe)) throw new Error('Invalid Surface Studio recipe.');
    // Unrestricted legacy stacks retain their order and settings as spare layers.
    const layers = studioRecipe.layers;
    const legacyStack = layers.length > maxActiveMasks && layers.every(l => l.enabled === undefined);
    const remaining = layers.flatMap((stored,i) => {
      // Older Studio codes could paint a detail after the color ramp.
      const { detailColor: _oldColor, source, ...layer } = stored;
      if (isRetiredMask(source)) return [];
      return [{
        ...layer, source,
        size:Math.max(maskSizeRange.min,Math.min(maskSizeRange.max,layer.size)),
        ...(legacyStack && i >= maxActiveMasks ? {enabled:false} : {}),
      }];
    });
    if (!remaining.length) {
      const family = ({minero:'Minero', agro:'Agro', techno:'Techno'} as const)[kind];
      remaining.push(starterLayers(family)[0]);
    }
    parameters.studioRecipe = {...studioRecipe, layers:remaining};
  } else findSurface(kind, surfaceId);
  if (version === 6) {
    const surfaceSeed = values.at(-1);
    if (!Number.isInteger(surfaceSeed) || surfaceSeed < 0 || surfaceSeed > 999999) throw new Error('Invalid surface seed.');
    parameters.surfaceSeed = surfaceSeed;
  }
  flags.forEach((key, index) => { parameters[key] = Boolean(mask & (1 << index)); });
  numberFields.forEach((key, index) => {
    const value = values[index + 4];
    const [min, max] = ranges[key];
    if (!Number.isFinite(value) || value < min || value > max || (key === 'moonCount' && !Number.isInteger(value))) {
      throw new Error(`Invalid planet setting: ${key}.`);
    }
    if (key !== 'reservedGlow' && key !== 'ringTilt' && key !== 'ringAngle' && key !== 'ringOpacity') parameters[key] = value;
  });
  // Older codes can contain rings narrower than the editor minimum.
  parameters.ringWidth = Math.max(ringWidthRange.min, parameters.ringWidth);
  if (kind === 'minero') parameters.clouds = Math.max(mineroDustOpacityRange.min, parameters.clouds);
  parameters.atmosphereHue = Math.min(parameters.atmosphereHue, maxAtmosphereHue[kind]);
  // Older codes allowed atmosphere strength down to 0.9.
  parameters.atmosphere = Math.max(atmosphereStrengthRange.min, parameters.atmosphere);
  // Saved codes originally allowed ice up to 0.55 for every family.
  parameters.ice = clampPolarIce(kind, parameters.ice);
  // Older V1 Techno codes included inland seas. Keep their wire format readable.
  if (kind === 'techno') parameters.seaLevel = 0;
  if (generatorVersion === 2) return { kind, parameters, ancestorSeed, generatorVersion };
  return ancestorSeed === undefined ? { kind, parameters } : { kind, parameters, ancestorSeed };
}
