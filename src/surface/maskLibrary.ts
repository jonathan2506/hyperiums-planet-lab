import { extractRaster, type Raster } from './patterns';
import { familyMasks, type Family, type Source } from './recipe';
export { starterRecipe } from './palette';
import atlasUrl from './terrain-masks.webp';

export const families = ['Agro','Minero','Techno'] as const;
export type { Family, Source } from './recipe';
export { sources } from './recipe';
function familySources(family: Family): Source[] {
  const { bases, overlays } = familyMasks[family];
  return [...bases, ...overlays.map(([source]) => source)];
}
export const groups = {
  Agro: familySources('Agro'), Minero: familySources('Minero'), Techno: familySources('Techno'),
  Shared: ['noise','ridges'],
} as const;
export const descriptions: Record<Source,string> = {
  verdant: 'Forested continents and bright land edges surround dark inland seas.',
  alderaan: 'Terrain brightness from Alderaan, with pale rocky highlands and plains above darker forests.',
  bands: 'Sweeping strata and mineral deposits from the original Mineral Bands surface.',
  viaducts: 'Long viaducts and isolated cities cross the open plains of the original Techno map.',
  prismYards: 'Triangular yards and dark roof fields form the chevrons of Prism Yards.',
  forest: 'Canopy and clearings extracted from the Alderaan forest map.',
  rivers: 'Dark branching channels cut through broad floodplains. Multiply carves waterways into the canopy.',
  highlands: 'Impact rims and basin floors extracted from the Mars-like surface.',
  canyons: 'Long fault troughs with stepped walls and narrow floors. Multiply cuts them into the highlands.',
  districts: 'Angled roof fields and city blocks extracted from Patchwork Districts.',
  transit: 'Paired transit lines turn at 45° and meet at stations. Screen picks them out against the districts.',
  stripFields: 'Narrow hedgerows separate tiny rectangular crop strips with alternating harvest tones.',
  pivotFarms: 'Small groups of center-pivot circles have faint irrigation rings and wedge-shaped fallow sectors.',
  ringWards: 'Broken ring roads wind around older districts. Crooked side streets and intercity roads link their outer wards.',
  domeClusters: 'Unequal domes and annexes grow around branching streets, with cross-links between neighbouring settlements.',
  noise: 'Soft, irregular patches for broad surface variation.',
  ridges: 'Folded noise for fine ridges and weathering.',
};

// Row order in the shipping WebP matches scripts/prepare-studio-masks.py.
const artworkRows = ['forest','highlands','districts','verdant','alderaan','bands','viaducts','prismYards'] as const;
export type Artwork = Record<typeof artworkRows[number], Raster>;
let loading: Promise<Artwork> | undefined;
export function loadArtwork() {
  if (loading) return loading;
  loading = (async () => {
    const image = new Image();
    image.src = atlasUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently:true })!;
    ctx.drawImage(image,0,0);
    const h = canvas.height / artworkRows.length;
    return Object.fromEntries(artworkRows.map((key,i) => [key,extractRaster(ctx,i*h,canvas.width,h)])) as Artwork;
  })().catch(error => { loading=undefined; throw error; });
  return loading;
}
