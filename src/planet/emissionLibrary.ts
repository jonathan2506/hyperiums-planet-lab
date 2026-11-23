export const emissionMaps = {
  low: { name: 'Low · River towns', url: '/planets/agro/river-towns.png' },
} as const;

export type EmissionDensity = keyof typeof emissionMaps;

export function isEmissionDensity(value: unknown): value is EmissionDensity {
  return typeof value === 'string' && Object.hasOwn(emissionMaps, value);
}
