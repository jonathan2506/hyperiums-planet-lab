import { makePattern, seededRandom, type Raster } from './patterns.ts';
import type { Artwork, Source } from './maskLibrary';

import { detailPattern } from './detailPatterns.ts';
import { isOverlay, studioMapWidth, type Family } from './recipe.ts';

// Surface masks are evaluated on a unit sphere so rotation and scale stay seamless.
const WIDTH = studioMapWidth;
export type Mode = 'Mix' | 'Multiply' | 'Screen' | 'Add';
export type Layer = { id: number; enabled?: boolean; seedOffset?: number; source: Source; inverted?: boolean; size: number; rotation: number; mode: Mode; amount: number };
export type Stop = { id: number; position: number; color: string };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (x: number) => Math.min(1, Math.max(0, x));

function noiseSampler(seed: number) {
  const grid = new Float32Array(32 ** 3);
  for (let i = 0; i < grid.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    grid[i] = seed / 4294967296;
  }
  const at = (x: number, y: number, z: number) => grid[(x & 31) + ((y & 31) << 5) + ((z & 31) << 10)];
  return (x: number, y: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const u = smooth(x-i), v = smooth(y-j), w = smooth(z-k);
    const front = lerp(lerp(at(i,j,k), at(i+1,j,k), u), lerp(at(i,j+1,k), at(i+1,j+1,k), u), v);
    const back = lerp(lerp(at(i,j,k+1), at(i+1,j,k+1), u), lerp(at(i,j+1,k+1), at(i+1,j+1,k+1), u), v);
    return lerp(front, back, w);
  };
}

function rasterSampler(map: Raster, size: number, seed: number) {
  const random = seededRandom(seed);
  const longitude = random();
  const tilt = (random()-0.5) * 1.6;
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const { width, height, pixels } = map;
  // Collapse each pole to its row average so longitude has a unique limit.
  const poleMean = (row: number) => pixels.subarray(row*width,(row+1)*width).reduce((a,b) => a+b,0)/width;
  const north = poleMean(0), south = poleMean(height-1);
  return (x: number, y: number, z: number) => {
    // Scale in stereographic coordinates around the front of the sphere.
    // This zoom is continuous across the longitude seam at every supported size.
    const denom = size*size*(1+z) + (1-z);
    const sy = 2*size*y/denom;
    const sz = (size*size*(1+z) - (1-z))/denom;
    const rx = 2*size*x/denom, ry = sy*ct - sz*st, rz = sy*st + sz*ct;
    const u = (Math.atan2(rx,rz)/(2*Math.PI) + longitude + 1.5)*width - 0.5;
    const v = Math.max(0,Math.min(height-1,(0.5-Math.asin(Math.max(-1,Math.min(1,ry)))/Math.PI)*height-0.5));
    const ix = Math.floor(u), iy = Math.floor(v);
    const x0 = ix%width, x1 = (ix+1)%width, y1 = Math.min(height-1,iy+1);
    const a = lerp(pixels[iy*width+x0],pixels[iy*width+x1],u-ix);
    const b = lerp(pixels[y1*width+x0],pixels[y1*width+x1],u-ix);
    const value = lerp(a,b,v-iy);
    return lerp(v < height/2 ? north : south, value, smooth(clamp(Math.min(v,height-1-v)/4)));
  };
}

// Box-filter the artwork once per smaller tier. A single point sample of
// the full artwork would make tiny craters flicker in the comparison row.
const smallerArtwork = new WeakMap<Raster, Raster>();
function artworkForWidth(map: Raster, width: number): Raster {
  if (map.width < 2*width) return map;
  let smaller = smallerArtwork.get(map);
  if (!smaller) {
    const w = map.width/2, h = map.height/2, pixels = new Uint8Array(w*h);
    for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
      const i = 2*y*map.width+2*x;
      pixels[y*w+x] = Math.round((map.pixels[i]+map.pixels[i+1]+map.pixels[i+map.width]+map.pixels[i+map.width+1])/4);
    }
    smaller = {width:w, height:h, pixels};
    smallerArtwork.set(map,smaller);
  }
  return artworkForWidth(smaller,width);
}

function isArtwork(source: Source, artwork: Artwork): source is keyof Artwork {
  return Object.hasOwn(artwork,source);
}

function maskSampler(source: Source, size: number, seed: number, artwork: Artwork, width: number) {
  if (source !== 'noise' && source !== 'ridges') {
    const map = isArtwork(source,artwork) ? artworkForWidth(artwork[source],width) : makePattern(source,seed,width);
    return rasterSampler(map,size,seed);
  }
  const noise = noiseSampler(seed);
  const frequency = 3 / size;
  const octaves = Math.min(8, Math.max(1, 1+Math.floor(Math.log(width/(Math.PI*frequency))/Math.log(2.07))));
  return (rx: number, ry: number, rz: number) => {
    let x = rx*frequency, y = ry*frequency, z = rz*frequency;
    // Low-frequency distortion breaks up the lattice before adding fine detail.
    const warp = noise(x+5, y-1, z+11) * 1.8;
    x += warp;
    z -= warp * 0.75;
    let sum = 0, totalWeight = 0, weight = 0.5;
    for (let octave = 0; octave < octaves; octave++) {
      const value = noise(x, y, z);
      sum += weight * (source === 'ridges' ? 1 - Math.abs(2 * value - 1) : value);
      x = x * 2.07 + 3;
      y = y * 2.07 - 5;
      z = z * 2.07 + 7;
      totalWeight += weight;
      weight *= 0.55;
    }
    return 255 * clamp((sum / totalWeight - 0.5) * 1.6 + 0.5);
  };
}

export function sampleMask(layer: Layer, planetSeed: number, artwork: Artwork, width = WIDTH) {
  const { id, source, size, rotation } = layer;
  const seed = planetSeed + (layer.seedOffset ?? 0) + Math.imul(id, 2654435761);
  const sample = maskSampler(source,size,seed,artwork,width);
  const height = width / 2;
  const data = new Uint8Array(width * height);
  const cosLon = new Float32Array(width), sinLon = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const lon = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
    cosLon[x] = Math.cos(lon);
    sinLon[x] = Math.sin(lon);
  }
  const angle = rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  for (let row = 0; row < height; row++) {
    const lat = (0.5 - (row + 0.5) / height) * Math.PI;
    const radius = Math.cos(lat), py = Math.sin(lat);
    for (let col = 0; col < width; col++) {
      const px = radius * sinLon[col];
      const rx = px*c - py*s, ry = px*s + py*c, rz = radius*cosLon[col];
      data[row*width+col] = Math.round(sample(rx,ry,rz));
    }
  }
  return data;
}

// Studio encodes Agro water at the dark end of its terrain ramp. Keep the
// lowest fifth clear and ease into full farm coverage by one quarter scale.
const agroFarmLand = Float32Array.from({length:256}, (_,value) =>
  smooth(clamp((value/255-0.20)/0.05)));

export function blendMasks(layers: Layer[], masks: Uint8Array[], family: Family, width = WIDTH) {
  if (!masks.length) return new Uint8Array(width*width/2);
  const result = masks[0].slice();
  if (layers[0].inverted) {
    for (let p = 0; p < result.length; p++) result[p] = 255-result[p];
  }
  for (let i = 1; i < layers.length; i++) {
    const { source, mode, amount, inverted } = layers[i];
    const mask = masks[i];
    const pattern = detailPattern(source);
    const background = pattern?.background === '#fff' ? 255 : 0;
    // Invert the blend on both sides for overlays. A dark mark multiplied
    // onto terrain becomes a light screened mark with the same footprint.
    const reverseBlend = inverted && isOverlay(source);
    const coastalFarms = family === 'Agro' && (source === 'stripFields' || source === 'pivotFarms');
    for (let p = 0; p < result.length; p++) {
      const current = result[p], a = reverseBlend ? 255-current : current;
      // The six sparse patterns have a neutral background even in Mix mode.
      let coverage = pattern ? Math.abs(mask[p]-background)/255 : 1;
      if (coastalFarms) coverage *= agroFarmLand[current];
      const tone = pattern ? 255-background : mask[p];
      const b = inverted && !reverseBlend ? 255-tone : tone;
      let value = b;
      if (mode === 'Multiply') value = a * b / 255;
      if (mode === 'Screen') value = 255 - (255-a) * (255-b) / 255;
      if (mode === 'Add') value = Math.min(255, a + b);
      result[p] = Math.round(lerp(current,reverseBlend ? 255-value : value,amount*coverage));
    }
  }
  return result;
}

export function rampColor(stops: Stop[], value: number) {
  // Callers provide stops ordered by position.
  const upper = stops.findIndex(stop => stop.position > value);
  const left = stops[upper < 0 ? stops.length-1 : Math.max(0, upper-1)];
  const right = upper < 0 ? left : stops[upper];
  const t = left === right ? 0 : clamp((value - left.position) / (right.position - left.position));
  const channel = (offset: number) => Math.round(lerp(parseInt(left.color.slice(offset, offset+2),16), parseInt(right.color.slice(offset, offset+2),16), t));
  return [channel(1), channel(3), channel(5)];
}

export function colorize(mask: Uint8Array, stops: Stop[], grayscale: boolean, width = WIDTH) {
  const palette = Array.from({ length:256 }, (_,i) => grayscale ? [i,i,i] : rampColor(stops,i/255));
  const image = new ImageData(width, mask.length / width);
  for (let i = 0; i < mask.length; i++) {
    const rgb = palette[mask[i]], p = i * 4;
    image.data[p] = rgb[0];
    image.data[p+1] = rgb[1];
    image.data[p+2] = rgb[2];
    image.data[p+3] = 255;
  }
  return image;
}
