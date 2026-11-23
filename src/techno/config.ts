import { defaultAgro, maxAtmosphereHue, type AgroParameters } from '../agro/config.ts';
import { planetScale } from '../planet/config.ts';

// Documented size 3: 80% of the size-4 Agro diameter.
export const TECHNO_SCALE=planetScale(3);
export const defaultTechno:AgroParameters={
  ...defaultAgro,
  seed:71,seaLevel:0,hue:-0.04,blueTint:0.65,terrainWarp:0.3,ice:0.08,
  clouds:0.36,stormStrength:0.35,cloudPhase:0.18,cloudSpeed:0.25,
  population:0.88,cityIntensity:2.1,
  atmosphereHue:0.42,
  longitude:2.2,rotationSpeed:0.3,ringTint:0.8,
};

export const technoPresets=[
  {name:'Nexus',note:'Industrial districts · sprawling cities',values:{...defaultTechno}},
  {name:'Vesper',note:'Violet highlands · shifting clouds',values:{...defaultTechno,seed:113,hue:0.13,clouds:0.28,stormStrength:0.65,population:0.82,longitude:3.3,atmosphereHue:maxAtmosphereHue.techno}},
  {name:'Arcology',note:'Dense urban world · clear skies',values:{...defaultTechno,seed:181,clouds:0.14,stormStrength:0,population:1,cityIntensity:2.3,ice:0.035,longitude:4.7,hue:-0.04}},
  {name:'Cryos',note:'Polar metropolis · icy highlands',values:{...defaultTechno,seed:257,ice:0.28,clouds:0.46,stormStrength:0.15,population:0.8,longitude:1.35,hue:-0.09,atmosphereHue:0.12}},
  {name:'Stratus',note:'Storm fronts · luminous cities',values:{...defaultTechno,seed:349,clouds:0.76,stormStrength:1,cloudPhase:0.42,population:0.96,ice:0.1,longitude:0.65,atmosphere:1.2}},
  {name:'Outpost',note:'Young colonies · broad empty terrain',values:{...defaultTechno,seed:421,clouds:0.22,stormStrength:0,population:0.28,cityIntensity:1.7,ice:0.06,longitude:5.3,hue:0.08}},
];
