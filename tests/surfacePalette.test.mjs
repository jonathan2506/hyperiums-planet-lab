import assert from 'node:assert/strict';
import test from 'node:test';
import { blendMasks, colorize } from '../src/surface/texture.ts';
import { baseRamp, defaultWeights, resolveRamp, seedRamp } from '../src/surface/palette.ts';

const channels = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));

test('palette grading preserves the recipe and reproduces every seed in a comparison row', () => {
  for (const family of ['Agro','Minero','Techno']) {
    const base = baseRamp(family);
    base.splice(2, 0, { id:9, position:0.25, color:'#506783' });
    const original = structuredClone(base);
    assert.deepEqual(seedRamp(family,1842,base,0), original);
    for (const first of [0,1840,999990]) {
      const seen = new Set();
      for (let seed=first; seed<first+10; seed++) {
        const graded = seedRamp(family,seed,base,0.85);
        assert.deepEqual(graded, seedRamp(family,seed,base,0.85));
        assert.deepEqual(graded.map(s => [s.id,s.position]), base.map(s => [s.id,s.position]));
        seen.add(graded.map(s => s.color).join(','));
      }
      assert.equal(seen.size, 10);
    }
    assert.deepEqual(base, original);
  }
});

test('the default land midtones stay in their family across the full-strength range', () => {
  for (const family of ['Agro','Minero','Techno']) {
    const base = baseRamp(family);
    for (let seed=0; seed<1000; seed++) {
      const [r,g,b] = channels(seedRamp(family,seed,base,1)[3].color);
      if (family === 'Agro') assert.ok(g > r && g > b);
      if (family === 'Minero') assert.ok(r > g && g > b);
      if (family === 'Techno') assert.ok(b > r && b > g);
    }
  }
});

test('inversion moves detail shapes between ramp endpoints and preserves terrain and soft edges', t => {
  if (!globalThis.ImageData) {
    globalThis.ImageData = class {
      constructor(width,height) { this.data = new Uint8ClampedArray(width*height*4); }
    };
    t.after(() => { delete globalThis.ImageData; });
  }
  const base = {source:'forest',mode:'Mix',amount:1};
  const terrain = Uint8Array.of(100,100,100,100);
  const stops = [{color:'#153025',position:0},{color:'#e8c795',position:1}];
  for (const source of ['stripFields','pivotFarms','ringWards','domeClusters']) {
    const light = ['ringWards','domeClusters'].includes(source);
    const mask = Uint8Array.from(light ? [0,128,255,255] : [255,127,0,0]);
    for (const mode of ['Mix',light ? 'Screen' : 'Multiply']) {
      for (const inverted of [false,true]) {
        const overlay = {source,mode,inverted,amount:1};
        const values = blendMasks([base,overlay],[terrain,mask],'Agro',2);
        const target = light !== inverted ? 255 : 0;
        assert.deepEqual([...values],[100,Math.round(100+(target-100)*128/255),target,target]);
        assert.deepEqual([...colorize(values,stops,false,2).data.slice(8,11)],channels(stops[target/255].color));
        assert.deepEqual(blendMasks([base,{...overlay,amount:0}],[terrain,mask],'Agro',2),terrain);
      }
    }
  }
  assert.deepEqual(blendMasks([{...base,inverted:true}],[terrain],'Agro',2),Uint8Array.of(155,155,155,155));
});

test('Agro crops follow the underlying coastline for either mask polarity and every blend mode', () => {
  // Include black, near-black, the water cutoff, the coast and dry land.
  const heights = Uint8Array.of(0,15,50,51,56,64,128,254);
  const footprint = new Uint8Array(heights.length); // Solid ink for both farm patterns.
  for (const baseInverted of [false,true]) {
    const base = {source:'forest',inverted:baseInverted};
    const terrain = baseInverted ? heights.map(h => 255-h) : heights;
    for (const source of ['stripFields','pivotFarms']) {
      for (const mode of ['Mix','Multiply','Screen','Add']) {
        for (const inverted of [false,true]) {
          const layers = [base,{source,mode,inverted,amount:1}];
          const masks = [terrain,footprint];
          const agro = blendMasks(layers,masks,'Agro');
          const dry = blendMasks(layers,masks,'Minero');
          assert.deepEqual(dry,blendMasks(layers,masks,'Techno'));
          assert.deepEqual(agro.slice(0,4),heights.slice(0,4));
          assert.deepEqual(agro.slice(5),dry.slice(5));
          if (mode === 'Mix') {
            assert.equal(dry[1],inverted ? 255 : 0);
            assert.ok(Math.abs(agro[4]-heights[4]) > 0);
            assert.ok(Math.abs(agro[4]-heights[4]) < Math.abs(dry[4]-heights[4]));
          }
        }
      }
    }
    for (const source of ['rivers','verdant','ringWards']) {
      const layers = [base,{source,mode:'Mix',amount:1}];
      assert.deepEqual(blendMasks(layers,[terrain,footprint],'Agro'),blendMasks(layers,[terrain,footprint],'Minero'));
    }
  }
});

test('weighted ramp selection reproduces rare layouts and follows the configured odds', () => {
  for (const family of ['Agro','Minero','Techno']) {
    const counts = [0,0,0,0];
    const lengths = new Set();
    const basic = baseRamp(family);
    for (let seed=0; seed<10000; seed++) {
      const settings = {weights:defaultWeights};
      const ramp = resolveRamp(family,seed,basic,0.85,settings);
      counts[ramp.slot]++;
      if (!ramp.slot) continue;
      lengths.add(ramp.stops.length);
      assert.equal(ramp.stops[0].position,0);
      assert.equal(ramp.stops.at(-1).position,1);
      const gaps = ramp.stops.slice(1).map((s,i) => s.position-ramp.stops[i].position);
      assert.ok(Math.min(...gaps)>0 && Math.min(...gaps)<0.071);
      assert.deepEqual(resolveRamp(family,seed,basic,0.85,settings),ramp);
      assert.deepEqual(resolveRamp(family,seed,basic,0,settings).effectiveStops,ramp.stops);
    }
    assert.deepEqual([...lengths].sort(),[4,5,6]);
    counts.forEach((n,i) => assert.ok(Math.abs(n/100-defaultWeights[i]) < 2));
    for (const slot of [0,1,2,3]) {
      const weights = defaultWeights.map((_,i) => Number(i === slot));
      assert.equal(resolveRamp(family,123,basic,1,{weights}).slot,slot);
      assert.equal(resolveRamp(family,123,basic,1,{weights,pinned:3}).slot,3);
    }
    for (const settings of [undefined,{weights:[0,0,0,0]}]) {
      assert.deepEqual(resolveRamp(family,1842,basic,0.85,settings).effectiveStops,seedRamp(family,1842,basic,0.85));
    }
  }
});
