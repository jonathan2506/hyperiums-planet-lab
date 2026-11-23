import catalogue from './catalogue.json' with { type: 'json' };

export type PlanetType = 'agro' | 'minero' | 'techno';
export const atmosphereColors = { agro: '#22c55e', minero: '#f87171', techno: '#60a5fa' };

// This is the original signed FNV-style seed hash, including Math.abs.
export function hashSeed(seed: unknown): number {
  const text = String(seed ?? 'default');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x1000193);
  }
  return Math.abs(hash);
}

export function selectSprite(type: string, seed: unknown, level = 1): string {
  const key = Object.hasOwn(catalogue, type) ? type as PlanetType : 'techno';
  const all = catalogue[key];
  const target = 10 + Math.min(34, Math.max(0, ((Number.isFinite(level) ? level : 1) - 1) * 3));
  const nearby = all.filter(name => Math.abs(Number.parseInt(name.match(/(\d+)/)?.[1] ?? '10', 10) - target) <= 6);
  const candidates = nearby.length >= 4 ? nearby : all;
  return `/planets/sprites/${candidates[hashSeed(seed) % candidates.length]}`;
}
