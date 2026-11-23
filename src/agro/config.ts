import type { StudioRecipe } from '../surface/recipe.ts';
import type { EmissionDensity } from '../planet/emissionLibrary.ts';

export type PlanetKind = 'agro' | 'minero' | 'techno';
export const maxPolarIce = { agro: 0.41, minero: 0.35, techno: 0.55 } as const satisfies Record<PlanetKind, number>;

export function clampPolarIce(kind: PlanetKind, ice: number) {
  return Math.max(0, Math.min(maxPolarIce[kind], ice));
}

export const maxAtmosphereHue = { agro: 0.43, minero: 1, techno: 0.71 } as const satisfies Record<PlanetKind, number>;
export const mineroDustOpacityRange = { min: 0.55, max: 1 } as const;
export const atmosphereStrengthRange = { min: 1.1, max: 1.75 } as const;
// Calibrated against spherical surface area with the Agro shelf-height blend.
// These are elevation thresholds, not percentages: 0.20 ≈ 20% water;
// 0.71 ≈ Earth's 71% water. Seed/warp and polar ice shift visible coverage.
export const agroWaterRange = { min: 0, max: 0.71 } as const;
// Apparent opening and upward slope of the rings in the Saturn reference.
export const ringView = { elevation:17, positionAngle:9.3 } as const;
export const ringWidthRange = { min:0.62, max:1.3 } as const;
export const ringOpacity = 0.75;
export interface AgroParameters {
  surfaceId: string;
  studioRecipe?: StudioRecipe;
  surfaceSeed?: number;
  surfaceBlend: number;
  emissionDensity: EmissionDensity;
  mineralContrast: number;
  dustTint: number;
  seed: number;
  seaLevel: number;
  hue: number;
  blueTint: number;
  terrainWarp: number;
  ice: number;
  clouds: number;
  stormStrength: number;
  cloudPhase: number;
  cloudSpeed: number;
  population: number;
  cityIntensity: number;
  atmosphere: number;
  atmosphereHue: number;
  sunAngle: number;
  twilight: number;
  longitude: number;
  rotationSpeed: number;
  moonsEnabled: boolean;
  moonCount: number;
  moonSeed: number;
  ringsEnabled: boolean;
  ringInner: number;
  ringWidth: number;
  ringTint: number;
  ringOpacity: number;
  ringVariation: number;
  surfaceEnabled: boolean;
  cloudsEnabled: boolean;
  citiesEnabled: boolean;
  atmosphereEnabled: boolean;
}

export const defaultAgro: AgroParameters = {
  surfaceId:'original', surfaceBlend:0, emissionDensity:'low',
  mineralContrast: 1, dustTint: 0,
  seed: 17, seaLevel: 0.20, hue: 0.03, blueTint: 0, terrainWarp: 0.22, ice: 0.16,
  clouds: 0.08, stormStrength:0, cloudPhase: 0.03, cloudSpeed: 0.4,
  population: 0.62, cityIntensity: 1.8, atmosphere: atmosphereStrengthRange.min, atmosphereHue: 0,
  sunAngle: 68, twilight: 0.32, longitude: 2.5, rotationSpeed: 0.3,
  moonsEnabled:false, moonCount:1, moonSeed:17,
  ringsEnabled:false, ringInner:1.25, ringWidth:0.85,
  ringTint:0.25, ringOpacity, ringVariation:0.3,
  surfaceEnabled: true, cloudsEnabled: true, citiesEnabled: true, atmosphereEnabled: true,
};

export const presets = [
  { name: 'Verdant', note: 'Lush forests · inland seas', values: { ...defaultAgro } },
  { name: 'Pelagic', note: 'Broad oceans · scattered settlements', values: { ...defaultAgro, seed: 43, seaLevel: 0.71, clouds: 0.42, stormStrength:0, population: 0.26, ice: 0.08, longitude: 1.7, hue: -0.06 } },
  { name: 'Boreal', note: 'Glacial · dense weather', values: { ...defaultAgro, seed: 91, seaLevel: 0.23, ice: 0.35, clouds: 0.73, stormStrength:0.35, population: 0.42, longitude: 3.8, hue: 0.08 } },
  { name: 'Solace', note: 'Warm grasslands · clear skies', values: { ...defaultAgro, seed: 127, seaLevel: 0.14, ice: 0.03, clouds: 0.16, stormStrength:0, population: 0.37, longitude: 2.5, hue: -0.12 } },
  { name: 'Confluence', note: 'Garden world · metropolitan', values: { ...defaultAgro, seed: 61, seaLevel: 0.25, ice: 0.12, clouds: 0.35, population: 0.9, cityIntensity: 2.2, longitude: 4.9 } },
  { name: 'Tempest', note: 'Storm world · thriving colonies', values: { ...defaultAgro, seed: 203, seaLevel: 0.35, ice: 0.19, clouds: 0.86, stormStrength:1, cloudPhase: 0.27, population: 0.72, longitude: 0.65 } },
];

export function seedOffsets(seed: number) {
  let s = Math.abs(Math.round(seed)) >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  return [next(), next(), next(), next()];
}

// The game can supply its own occurrence probability. The lab uses an explicit
// toggle; generating a recipe never depends on frame timing or global randomness.
export function ringParametersForSeed(seed: number, probability: number) {
  const [a, b, , chance] = seedOffsets(seed + 73471);
  const [, tint, , variation] = seedOffsets(seed + 192811);
  return {
    ringsEnabled:chance<Math.max(0,Math.min(1,probability)),
    ringInner:1.15+a*0.4, ringWidth:ringWidthRange.min+b*(1.25-ringWidthRange.min),
    ringTint:tint, ringOpacity, ringVariation:variation,
  };
}

// Same threshold as the shader. Growth is nested: existing cities never move.
export function settlementCoverage(rank: number, population: number) {
  if (population <= 0) return 0;
  const threshold = 0.79 - population * 0.43;
  const t = Math.max(0, Math.min(1, (rank - threshold) / 0.09));
  return t * t * (3 - 2 * t) * Math.min(1, population * 15);
}

// Occurrence is independent from rings. Disabling the layer preserves its recipe.
export function moonParametersForSeed(seed: number, probability: number = 0.5) {
  const [count, , , chance] = seedOffsets(seed + 483211);
  return {
    moonsEnabled: chance < Math.max(0, Math.min(1, probability)),
    moonCount: count < 0.5 ? 1 : 2,
    moonSeed: seed,
  };
}
