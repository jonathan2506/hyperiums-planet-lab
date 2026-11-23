import type { PlanetType } from './planet/sprites';

export const samples: Array<{ type: PlanetType; name: string; seed: string; level: number; planetSize: number }> = [
  { type: 'agro', name: 'Agro', seed: 'baseline-agro', level: 1, planetSize: 4 },
  { type: 'minero', name: 'Minero', seed: 'baseline-minero', level: 1, planetSize: 3.5 },
  { type: 'techno', name: 'Techno', seed: 'baseline-techno', level: 1, planetSize: 3 },
];
