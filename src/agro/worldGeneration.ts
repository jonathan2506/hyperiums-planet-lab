import { maxAtmosphereHue, ringParametersForSeed, type PlanetKind } from './config.ts';
import { seededRandom } from '../surface/patterns.ts';

export type WorldOdds = { moons: number[]; rings: number; storms: number };
export const defaultWorldOdds: WorldOdds = { moons:[1/3,1/3,1/3], rings:0.15, storms:0.33 };

export function dustMotionForSeed(seed: number) {
  const random = seededRandom(seed + 187013);
  return {
    cloudPhase: Math.floor(random() * 100) / 100,
    cloudSpeed: (1 + Math.floor(random() * 100)) / 100,
  };
}

export function atmosphereHueForSeed(seed: number, kind: PlanetKind, presetHue: number) {
  const random = seededRandom(seed + 319711);
  const roll = random();
  if (kind === 'agro' || kind === 'techno') {
    // Blue is common. Green (Agro) or violet (Techno) occupies the upper band.
    const upperBand = roll >= 0.75;
    const blueMax = kind === 'agro' ? 0.16 : 0.20;
    const upperMin = kind === 'agro' ? 0.32 : 0.55;
    const shade = random();
    const hue = upperBand ? upperMin + shade * (maxAtmosphereHue[kind] - upperMin) : shade * blueMax;
    return Math.round(hue * 100) / 100;
  }
  const low = Math.max(0, presetHue - 0.40);
  const high = Math.min(maxAtmosphereHue[kind], presetHue + 0.40);
  return Math.round((low + roll * (high - low)) * 100) / 100;
}

// Preserve the relative odds of the other two outcomes as one share changes.
export function setMoonShare(shares: number[], count: number, chance: number) {
  const otherTotal = shares.reduce((sum,p,i) => sum+(i === count ? 0 : p),0);
  return shares.map((p,i) => i === count ? chance : (1-chance)*(otherTotal ? p/otherTotal : 0.5));
}

export function worldFeatures(seed: number, odds: WorldOdds, kind: PlanetKind = 'agro') {
  const random = seededRandom(seed);
  const moonRoll = random();
  const count = moonRoll < odds.moons[0] ? 0 : moonRoll < odds.moons[0]+odds.moons[1] ? 1 : 2;
  const moons = {moonsEnabled:count > 0, moonCount:Math.max(1,count), moonSeed:Math.floor(random()*1000000)};
  const rings = ringParametersForSeed(Math.floor(random()*1000000),odds.rings);
  if (kind === 'minero') return {moons,rings,dust:dustMotionForSeed(seed)};
  const hasStorm = random() < odds.storms;
  const stormStrength = hasStorm ? (95 + Math.floor(random()*6)) / 100 : 0;
  return {moons, rings, storms:{stormStrength}};
}
