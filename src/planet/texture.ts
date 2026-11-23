import { hashSeed, selectSprite } from './sprites.ts';

type RGB = [number, number, number];
const imageCache = new Map<string, HTMLImageElement>();
const textureCache = new Map<string, HTMLCanvasElement>();
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

function random(seed: number) {
  let state = seed >>> 0;
  return () => (state = (1664525 * state + 0x3c6ef35f) >>> 0) / 0x100000000;
}

function noiseHash(x: number, y: number, seed: number) {
  let h = 0x165667b1 * x ^ 0x27d4eb2f * y ^ 0x3a8f05c5 * seed;
  h = (h ^ h >>> 13) >>> 0;
  h = (0x4bf19f61 * h) >>> 0;
  return (0xffffff & h) / 0xffffff;
}

function valueNoise(x: number, y: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = noiseHash(ix, iy, seed), b = noiseHash(ix + 1, iy, seed);
  const c = noiseHash(ix, iy + 1, seed), d = noiseHash(ix + 1, iy + 1, seed);
  const top = a + (b - a) * sx;
  return top + (c + (d - c) * sx - top) * sy;
}

function layeredNoise(x: number, y: number, seed: number, octaves = 3) {
  let result = 0, amplitude = 0.5, frequency = 1;
  for (let i = 0; i < octaves; i++) {
    result += amplitude * valueNoise(x * frequency, y * frequency, seed + 31 * i);
    amplitude *= 0.5;
    frequency *= 2.1;
  }
  return result;
}

function canvas2D(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser could not create a 2D texture canvas.');
  return { canvas, context };
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url);
  if (cached) return Promise.resolve(cached);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => { imageCache.set(url, image); resolve(image); };
    image.onerror = () => reject(new Error(`Could not load planet sprite: ${url}`));
    image.src = url;
  });
}

export function extractCircleSamples(image: HTMLImageElement, crop = 0.6): RGB[] {
  const { context } = canvas2D(56, 56);
  const scale = 56 / (image.width * crop);
  const width = image.width * scale, height = image.height * scale;
  context.drawImage(image, (56 - width) / 2, (56 - height) / 2, width, height);
  const data = context.getImageData(0, 0, 56, 56).data;
  const samples: RGB[] = [];
  for (let y = 0; y < 56; y++) for (let x = 0; x < 56; x++) {
    if ((x - 28) ** 2 + (y - 28) ** 2 > 784) continue;
    const index = (56 * y + x) * 4;
    const r = data[index], g = data[index + 1], b = data[index + 2];
    if (data[index + 3] < 32 || (r < 18 && g < 18 && b < 18)) continue;
    samples.push([r, g, b]);
  }
  return samples.length ? samples : [[96, 128, 96]];
}

function paletteFor(samples: RGB[], seed: number, count: number): RGB[] {
  let subset = samples;
  if (samples.length > 384) {
    const rng = random(seed + 17), seen = new Set<number>();
    subset = [];
    while (subset.length < 384 && seen.size < samples.length) {
      const index = Math.floor(rng() * samples.length);
      if (!seen.has(index)) { seen.add(index); subset.push(samples[index]); }
    }
  }
  const colors = [subset[Math.floor(random(seed)() * subset.length)]];
  while (colors.length < count && colors.length < subset.length) {
    let candidate: RGB | null = null, bestDistance = -1;
    for (const color of subset) {
      let distance = Infinity;
      for (const existing of colors) {
        distance = Math.min(distance, (color[0] - existing[0]) ** 2 + (color[1] - existing[1]) ** 2 + (color[2] - existing[2]) ** 2);
      }
      if (distance > bestDistance) { bestDistance = distance; candidate = color; }
    }
    if (!candidate) break;
    colors.push(candidate);
  }
  return colors;
}

export function generateEquirectangularTexture(samples: RGB[], seed: unknown, width = 512, height = 256): HTMLCanvasElement {
  const hash = typeof seed === 'number' ? seed : hashSeed(seed);
  const palette = paletteFor(samples, hash, 10 + hash % 5);
  const { canvas, context } = canvas2D(width, height);
  const image = context.createImageData(width, height), data = image.data;
  const samplePalette = (value: number): RGB => {
    const position = clamp(value, 0, 1) * (palette.length - 1);
    const lower = Math.floor(position), upper = Math.min(palette.length - 1, lower + 1);
    return mix(palette[lower], palette[upper], position - lower);
  };
  const bands = 3 + hash % 4, warp = 1.2 + hash % 3 * 0.3, offset = 0.001 * hash;
  for (let y = 0; y < height; y++) {
    const v = y / height, polar = 2 * Math.abs(v - 0.5), band = Math.sin(v * Math.PI * bands);
    for (let x = 0; x < width; x++) {
      const angle = x / width * Math.PI * 2, cosine = Math.cos(angle), sine = Math.sin(angle);
      const base = layeredNoise(3.8 * cosine + offset, 6.5 * v + 3.8 * sine, hash);
      const detail = layeredNoise(9 * cosine + 17.3, 14 * v + 9 * sine + 29.7, hash + 97);
      let color = samplePalette((0.62 * base + 0.1 * (band + 0.08 * Math.sin(angle * warp)) + 0.1) % 1);
      if (detail > 0.58) color = mix(color, samples[Math.floor(noiseHash(40 * cosine, 40 * v + 40 * sine, hash + 500) * samples.length)], (detail - 0.58) * 2.2);
      const grain = (noiseHash(120 * cosine, 120 * v + 120 * sine, hash + 900) - 0.5) * 10;
      color = [clamp(color[0] + grain, 0, 255), clamp(color[1] + grain, 0, 255), clamp(color[2] + grain, 0, 255)];
      if (polar > 0.72) {
        const light: RGB = [clamp(color[0] + 45, 0, 255), clamp(color[1] + 45, 0, 255), clamp(color[2] + 45, 0, 255)];
        color = mix(color, light, 0.4 * ((polar - 0.72) / 0.28));
      }
      const index = (y * width + x) * 4;
      data[index] = color[0]; data[index + 1] = color[1]; data[index + 2] = color[2]; data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

export async function createPlanetTextureCanvas(url: string, seed: unknown) {
  const key = `${url}::${hashSeed(seed)}::periodicU`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const canvas = generateEquirectangularTexture(extractCircleSamples(await loadImage(url), 0.6), seed);
  textureCache.set(key, canvas);
  return canvas;
}

export function prefetchPlanetTexture(type: string, seed: unknown, level = 1) {
  return createPlanetTextureCanvas(selectSprite(type, seed, level), seed);
}
