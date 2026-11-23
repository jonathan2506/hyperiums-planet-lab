import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { hashSeed, selectSprite } from '../src/planet/sprites.ts';
import { planetScale, rotationStep } from '../src/planet/config.ts';
import { generateEquirectangularTexture } from '../src/planet/texture.ts';

function fakeCanvas() {
  let pixels;
  const context = {
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: image => { pixels = image.data; },
    getImageData: () => ({ data: pixels }),
  };
  return { width: 0, height: 0, getContext: () => context };
}
const documentMock = { createElement: () => fakeCanvas() };
globalThis.document = documentMock;
after(() => { delete globalThis.document; });
const modules = new Map([[33786, { fY: {} }]]);
function requireReference(id) { return modules.get(id); }
requireReference.r = () => {};
requireReference.d = (exports, definitions) => {
  for (const [key, get] of Object.entries(definitions)) Object.defineProperty(exports, key, { get });
};
for (const [name, id] of [['sprites', 18652], ['texture', 23320]]) {
  const source = readFileSync(new URL(`../docs/reference/${name}.txt`, import.meta.url), 'utf8');
  const exports = {};
  vm.runInNewContext(`(${source})`, { document: documentMock })({}, exports, requireReference);
  modules.set(id, exports);
}
const referenceSprites = modules.get(18652);
const referenceTexture = modules.get(23320);
const referenceScale = vm.runInNewContext(`(${readFileSync(new URL('../docs/reference/scale.txt', import.meta.url), 'utf8')})`);

test('seed hashes and sprite selection match the original module, including edge cases', () => {
  for (const seed of ['baseline-agro', 'baseline-minero', 'baseline-techno', '', '日本語🪐', null, 12345]) {
    assert.equal(hashSeed(seed), referenceSprites.My(seed));
    for (const type of ['agro', 'minero', 'techno', 'unknown']) {
      for (const level of [1, 2, 7, 13, 99, -1, NaN, Infinity]) {
        assert.equal(selectSprite(type, seed, level), referenceSprites.Zh(type, seed, level));
      }
    }
  }
});

test('generated textures are byte-identical to original arithmetic and repeat deterministically', () => {
  const colors = Array.from({ length: 700 }, (_, i) => [(i * 31) % 256, (i * 71) % 256, (i * 113) % 256]);
  for (const seed of ['baseline-agro', 'baseline-minero', 'baseline-techno', 12345]) {
    const actual = generateEquirectangularTexture(colors, seed).getContext('2d').getImageData().data;
    const expected = referenceTexture.generateEquirectangularTexture(colors, seed).getContext('2d').getImageData().data;
    assert.deepEqual(actual, expected);
    const repeat = generateEquirectangularTexture(colors, seed).getContext('2d').getImageData().data;
    assert.deepEqual(actual, repeat);
  }
});

test('size scaling and per-frame rotation match the original formula', () => {
  for (const size of [-10, 0, 1, 2, 2.5, 3, 4, 20, NaN]) {
    const scale = planetScale(size);
    assert.equal(scale, referenceScale(size));
    for (const multiplier of [0, 0.5, 1, 2]) assert.equal(rotationStep(scale, multiplier), 0.002 * multiplier / referenceScale(size));
  }
  assert.equal(planetScale(1), 0.4);
  assert.equal(planetScale(4), 1);
  assert.equal(rotationStep(planetScale(4)), 0.002);
});

test('all 132 source sprites exist locally with the recorded checksums', () => {
  const provenance = JSON.parse(readFileSync(new URL('../docs/provenance.json', import.meta.url)));
  assert.equal(provenance.sprites.length, 132);
  assert.equal(readdirSync(new URL('../public/planets/sprites/', import.meta.url)).length, 132);
  for (const sprite of provenance.sprites) {
    const bytes = readFileSync(new URL(`../public/planets/sprites/${sprite.file}`, import.meta.url));
    assert.equal(bytes.length, sprite.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sprite.sha256);
  }
});
