import type { PlanetKind } from '../agro/config.ts';
import { generatePlanet } from '../gallery/generate.ts';

import type { GeneratorVersion } from './spec.ts';

const families = { A: 'agro', M: 'minero', T: 'techno' } as const;
const letters = { agro: 'A', minero: 'M', techno: 'T' } as const;

export function generatedDna(kind: PlanetKind, seed: number, version: GeneratorVersion = 2): string {
  if (!Number.isInteger(seed) || seed < 0 || seed > 999999) throw new Error('Invalid DNA seed.');
  return 'G' + version + '-' + letters[kind] + '-' + seed.toString(36).toUpperCase().padStart(4, '0');
}

export function codeFromGeneratedDna(input: string): string {
  const match = /^G([12])-([AMT])-([0-9A-Z]{4})$/.exec(input.trim().toUpperCase());
  if (!match) throw new Error('Enter a valid 9-character planet DNA.');
  const seed = parseInt(match[3], 36);
  if (seed > 999999) throw new Error('Invalid DNA seed.');
  return generatePlanet(families[match[2] as keyof typeof families], seed, match[1] === '1' ? 1 : 2);
}
