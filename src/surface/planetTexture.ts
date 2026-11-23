import * as THREE from 'three';
import { loadArtwork, type Family } from './maskLibrary';
import { resolveRamp } from './palette';
import { blendMasks, colorize, sampleMask } from './texture';
import { layersForSeed, studioMapWidth, type StudioRecipe } from './recipe';

export async function createStudioTextureCache(family: Family, anisotropy: number) {
  const artwork = await loadArtwork();
  const maps = new Map<string, THREE.CanvasTexture>();
  const recipeIds = new WeakMap<StudioRecipe, number>();
  let nextId = 0;
  function keyFor(recipe: StudioRecipe, seed: number) {
    let id = recipeIds.get(recipe);
    if (id === undefined) { id = nextId++; recipeIds.set(recipe, id); }
    return id + '/' + seed;
  }
  function clear() {
    for (const texture of maps.values()) texture.dispose();
    maps.clear();
  }
  function get(recipe: StudioRecipe, seed: number, compact: boolean) {
    const key = keyFor(recipe, seed);
    const cached = maps.get(key);
    const width = compact ? studioMapWidth/2 : studioMapWidth;
    if (cached && cached.image.width >= width) return cached;
    const layers = layersForSeed(recipe.layers,seed,recipe.seededPairs,family);
    const masks = layers.map(layer => sampleMask(layer, seed, artwork, width));
    const image = colorize(blendMasks(layers, masks, family, width), resolveRamp(family, seed, recipe.stops, recipe.colorVariation, recipe.ramps).effectiveStops, false, width);
    const canvas = document.createElement('canvas');
    canvas.width=image.width; canvas.height=image.height;
    canvas.getContext('2d')!.putImageData(image,0,0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = anisotropy;
    cached?.dispose();
    maps.set(key,texture);
    return texture;
  }
  function retain(keys: Set<string>) {
    for (const [key,texture] of maps) if (!keys.has(key)) { texture.dispose(); maps.delete(key); }
  }
  return { get, keyFor, retain, clear, maps };
}
