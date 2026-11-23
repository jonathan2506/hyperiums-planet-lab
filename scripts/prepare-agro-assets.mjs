// First resize masters using ImageMagick to 512x256, 8-bit rgb: and gray: raw files.
// Usage: node scripts/prepare-agro-assets.mjs surface.rgb clouds.gray
// ImageMagick performs resampling; this script packs masks and makes longitude
// edges/poles continuous. No lighting or ice is baked into the surface.
import { seamless, saveTexture } from './texture-utils.mjs';
import { mkdirSync, readFileSync } from 'node:fs';
const [surfacePath, cloudPath] = process.argv.slice(2);
if (!surfacePath || !cloudPath) throw new Error('Provide 512x256 RGB and grayscale raw files.');
const w = 512, h = 256, out = 'public/planets/agro';
mkdirSync(out, { recursive: true });
const raw = path => readFileSync(path);
const clamp = x => Math.max(0, Math.min(1, x));
const save = (name, data, channels) => saveTexture(`${out}/${name}.png`, data, channels);
const rgb = raw(surfacePath), surface = Buffer.alloc(w * h * 4);
for (let i = 0; i < w * h; i++) {
  const [r, g, b] = rgb.subarray(i * 3, i * 3 + 3);
  surface[i * 4] = r; surface[i * 4 + 1] = g; surface[i * 4 + 2] = b;
  surface[i * 4 + 3] = Math.round(255 * clamp(0.42 + (g - b) / 190 + (r - b) / 450));
}
seamless(surface, 4); save('surface', surface, 4);
const clouds = raw(cloudPath, true); seamless(clouds, 1); save('clouds', clouds, 1);
const hash = (x, y, z) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const mix = (a, b, t) => a * (1 - t) + b * t;
function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const plane = k => mix(mix(hash(ix, iy, k), hash(ix + 1, iy, k), fx), mix(hash(ix, iy + 1, k), hash(ix + 1, iy + 1, k), fx), fy);
  return mix(plane(iz), plane(iz + 1), fz);
}
const cities = Buffer.alloc(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const lon = x / (w - 1) * Math.PI * 2, lat = y / (h - 1) * Math.PI;
  const p = [Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)];
  const n = (s, off = 0) => noise(p[0] * s + off, p[1] * s + 12, p[2] * s + 21);
  const i = (y * w + x) * 4;
  cities[i] = Math.round(255 * (n(7) * 0.55 + n(19, 8) * 0.3 + n(47, 30) * 0.15));
  cities[i + 1] = Math.round(255 * n(125, 14));
  cities[i + 2] = Math.round(255 * n(3, 17));
  cities[i + 3] = Math.round(255 * n(12, 27));
}
seamless(cities, 4); save('settlements', cities, 4);
console.log('Wrote three shared 512×256 textures. Surface RGBA: albedo + elevation; clouds: density; settlements: growth, grain, warp, ice variation.');
