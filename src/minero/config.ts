import { defaultAgro, mineroDustOpacityRange, type AgroParameters } from '../agro/config.ts';
import { planetScale } from '../planet/config.ts';

// The documented size 3.5 evaluates to 90% of the size-4 Agro globe.
export const MINERO_SCALE = planetScale(3.5);
export const defaultMinero: AgroParameters = {
  ...defaultAgro,
  seed: 37, seaLevel: 0, hue: 0, terrainWarp: 0.22, ice: 0.09,
  clouds: mineroDustOpacityRange.min, cloudsEnabled: true, cloudSpeed: 0.12,
  population: 0.48, cityIntensity: 1.65,
  atmosphereHue: 0.18,
  longitude: 2.65, rotationSpeed: 0.3,
  mineralContrast: 1.1, dustTint: 0.25,
};

export const mineroPresets = [
  { name:'Ferrum', note:'Iron plains · mining settlements', values:{...defaultMinero} },
  { name:'Cinder', note:'Dark mineral belts · sparse colonies', values:{...defaultMinero,seed:83,hue:-0.04,mineralContrast:1.55,ice:0.03,population:0.24,longitude:1.3} },
  { name:'Ochre', note:'Pale deposits · sunlit deserts', values:{...defaultMinero,seed:142,hue:0.06,mineralContrast:0.75,dustTint:0.85,ice:0.04,population:0.4,longitude:4.2} },
  { name:'Frostline', note:'Frozen poles · bare highlands', values:{...defaultMinero,seed:219,ice:0.28,mineralContrast:1.25,population:0.33,longitude:3.5} },
  { name:'Foundry', note:'Industrial world · dense cities', values:{...defaultMinero,seed:61,population:0.87,cityIntensity:2,ice:0.06,longitude:0.6,mineralContrast:1.3} },
  { name:'Sirocco', note:'Windblown dust · isolated outposts', values:{...defaultMinero,seed:307,cloudPhase:0.32,cloudSpeed:0.2,dustTint:0.7,population:0.28,ice:0.02,longitude:5.1,atmosphereHue:0.65} },
];
