import { seededRandom } from './patterns.ts';
import type { Layer, Stop } from './texture';

export const sources = {
  noise:'Fractal noise', ridges:'Ridged noise', forest:'Forest canopy', rivers:'River basins',
  verdant:'Verdant Continents', alderaan:'Alderaan', bands:'Mineral Bands', viaducts:'Long Viaducts', prismYards:'Prism Yards',
  stripFields:'Strip fields', pivotFarms:'Center-pivot farms',
  ringWards:'Ring wards', domeClusters:'Dome clusters',
  highlands:'Cratered highlands', canyons:'Terraced canyons', districts:'District blocks', transit:'Transit corridors',
};
export type Source = keyof typeof sources;
export const familyMasks = {
  Agro: { bases:['forest','verdant','alderaan'], overlays:[['rivers',0.84],['stripFields',1],['pivotFarms',1]] },
  Minero: { bases:['highlands','bands'], overlays:[['canyons',0.92]] },
  Techno: { bases:['districts','viaducts','prismYards'], overlays:[['transit',0.92],['ringWards',1],['domeClusters',1]] },
} as const satisfies Record<string, { bases: readonly Source[]; overlays: readonly (readonly [Source,number])[] }>;
export type Family = keyof typeof familyMasks;

const overlaySources = new Set<Source>(Object.values(familyMasks).flatMap(family => family.overlays.map(([source]) => source)));
export function isOverlay(source: Source) {
  return overlaySources.has(source);
}

export function starterLayers(family: Family): Layer[] {
  const { bases, overlays } = familyMasks[family];
  // Preserve the layer IDs used to seed each starter mask independently.
  return [
    ...bases.map((source,i): Layer => ({
      id:i === 0 ? 1 : i+2, source, enabled:i === 0, mode:'Mix', amount:i === 0 ? 1 : 0.5, size:1, rotation:0,
    })),
    ...overlays.map(([source,amount],i): Layer => ({
      id:i === 0 ? 2 : bases.length+i+1, source, enabled:i === 0, mode:i > 0 ? 'Mix' : family === 'Techno' ? 'Screen' : 'Multiply', amount, size:1, rotation:0,
      inverted:source === 'pivotFarms' || source === 'domeClusters',
    })),
  ];
}

export const maxActiveMasks = 2;
export function activeLayers(layers: Layer[]) {
  return layers.filter(layer => layer.enabled !== false).slice(0,maxActiveMasks);
}

export const variationCount = 10;
export const maskSizeRange = { min:0.75, max:1.8 } as const;

function sizedForSeed(layer: Layer, seed: number): Layer {
  const random = seededRandom((seed + (layer.seedOffset ?? 0)) ^ Math.imul(layer.id,0x5bd1e995));
  const offset = 2*random()-1;
  const limit = offset < 0 ? maskSizeRange.min : maskSizeRange.max;
  // Favor the authored size. Either end of the permitted range is reachable.
  const size = layer.size + (limit-layer.size)*offset*offset;
  return { ...layer, size:Math.round(size*100)/100 };
}

function shufflePool(layers: Layer[], random: () => number) {
  // A manual row reorder should not change the seed's choice.
  layers.sort((a,b) => a.id-b.id);
  for (let i = layers.length-1; i > 0; i--) {
    const j = Math.floor(random()*(i+1));
    [layers[i],layers[j]] = [layers[j],layers[i]];
  }
}

export function layersForSeed(layers: Layer[], seed: number, seededPairs: boolean | undefined, family: Family): Layer[] {
  if (!seededPairs) return activeLayers(layers);
  let bases = layers.filter(layer => !isOverlay(layer.source));
  let overlays = layers.filter(layer => isOverlay(layer.source));
  // A detail-only recipe borrows a first base. A lone base borrows a detail.
  // Virtual layer IDs stay distinct from all saved layers.
  const needsBase = bases.length === 0;
  if (needsBase || layers.length === 1) {
    const defaults = starterLayers(family).map(layer => ({...layer,id:-layer.id}));
    if (needsBase) bases = defaults.filter(layer => !isOverlay(layer.source));
    if (!overlays.length) overlays = defaults.filter(layer => isOverlay(layer.source));
  }
  const random = seededRandom(Math.floor(seed / variationCount) ^ 0x5a639b);
  shufflePool(bases,random);
  shufflePool(overlays,random);

  // Count each unordered pair of authored bases once. Borrowed bases only
  // pair with details, so a detail-only stack always contributes a layer.
  const basePairCount = needsBase ? 0 : bases.length*(bases.length-1)/2;
  const mixedPairCount = bases.length*overlays.length;
  const total = mixedPairCount+basePairCount;
  const start = basePairCount ? Math.floor(random()*total) : 0;
  const slot = (start + seed % variationCount) % total;
  let base: Layer, overlay: Layer;
  if (slot < mixedPairCount) {
    const baseIndex = slot % bases.length;
    base = bases[baseIndex];
    overlay = overlays[(baseIndex+Math.floor(slot/bases.length)) % overlays.length];
  } else {
    // Index the triangle (0,1), (0,2), (1,2), (0,3), ... without building
    // a quadratic list of pairs for large custom recipes.
    const index = slot-mixedPairCount;
    const high = Math.floor((1+Math.sqrt(1+8*index))/2);
    const low = index-high*(high-1)/2;
    const first = bases[low], second = bases[high];
    [base,overlay] = first.id < second.id ? [first,second] : [second,first];
  }
  const low = Math.max(0,overlay.amount-0.25), high = Math.min(1,overlay.amount+0.25);
  const amount = Math.round(100*(low+(high-low)*seededRandom(seed ^ 0x2907a1)()))/100;
  return [sizedForSeed(base,seed),{...sizedForSeed(overlay,seed),amount}];
}

export const studioMapWidth = 1024;
export const studioSurfaceId = 'studio';
// Slot 0 is the original ramp. Slots 1–3 are the family's named variants.
export type RampSettings = {
  weights: number[];
  pinned?: number;
  edits?: Record<number, Stop[]>;
};
export type StudioRecipe = { layers: Layer[]; stops: Stop[]; colorVariation: number; seededPairs?: boolean; ramps?: RampSettings };

export function surfaceSeedOf(planet: {seed: number; surfaceSeed?: number}) {
  return planet.surfaceSeed ?? planet.seed;
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

const validId = (id: number) => Number.isSafeInteger(id) && id > 0 && id < Number.MAX_SAFE_INTEGER;

function validStops(stops: unknown): stops is Stop[] {
  return Array.isArray(stops) && stops.length >= 2
    && stops.every((s,i) => s && validId(s.id) && /^#[0-9a-f]{6}$/i.test(s.color)
      && inRange(s.position,0,1) && (!i || s.position > stops[i-1].position))
    && new Set(stops.map(s => s.id)).size === stops.length;
}

function validRampSettings(settings: RampSettings) {
  if (!settings || typeof settings !== 'object') return false;
  const { weights, pinned, edits } = settings;
  return Array.isArray(weights) && weights.length === 4
    && weights.every(w => Number.isInteger(w) && inRange(w,0,100))
    && (pinned === undefined || (Number.isInteger(pinned) && inRange(pinned,0,3)))
    && (edits === undefined || (edits !== null && typeof edits === 'object' && !Array.isArray(edits)
      && Object.entries(edits).every(([key,stops]) => /^[123]$/.test(key) && validStops(stops))));
}

type StoredLayer = Omit<Layer,'source'> & {source: Source | 'companyTowns' | 'oreTerminals'; detailColor?: unknown};
type StoredRecipe = Omit<StudioRecipe,'layers'> & {layers: StoredLayer[]};

export function isRetiredMask(source: StoredLayer['source']) {
  return source === 'companyTowns' || source === 'oreTerminals';
}

export function isStoredStudioRecipe(value: unknown): value is StoredRecipe {
  if (!value || typeof value !== 'object') return false;
  const { layers, stops, colorVariation, seededPairs, ramps } = value as Partial<StoredRecipe>;
  if (ramps !== undefined && !validRampSettings(ramps)) return false;
  if (seededPairs !== undefined && typeof seededPairs !== 'boolean') return false;
  if (!inRange(colorVariation,0,1) || !Array.isArray(layers) || !layers.length || !validStops(stops)) return false;
  return layers.every(l => l && validId(l.id) && (Object.hasOwn(sources,l.source) || isRetiredMask(l.source))
    && (l.inverted === undefined || typeof l.inverted === 'boolean')
    && (l.enabled === undefined || typeof l.enabled === 'boolean')
    && (l.seedOffset === undefined || (Number.isInteger(l.seedOffset) && inRange(l.seedOffset,0,999999)))
    && ['Mix','Screen','Multiply','Add'].includes(l.mode) && inRange(l.amount,0,1)
    && inRange(l.size,0.2,3) && inRange(l.rotation,-180,180))
    && (layers.every(l => l.enabled === undefined) || layers.filter(l => l.enabled !== false).length <= maxActiveMasks)
    && new Set(layers.map(l => l.id)).size === layers.length;
}
