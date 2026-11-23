import assert from 'node:assert/strict';
import { test } from 'node:test';
import { presets, ringParametersForSeed, moonParametersForSeed } from '../src/agro/config.ts';
import { mineroPresets } from '../src/minero/config.ts';
import { technoPresets } from '../src/techno/config.ts';
import { decodePlanetSpec, encodePlanetSpec } from '../src/planet/spec.ts';
import { generatedDna, codeFromGeneratedDna } from '../src/planet/dna.ts';
import { generatePlanet } from '../src/gallery/generate.ts';
import { createHash } from 'node:crypto';

test('G1 DNA replays the original recipes for all three families', () => {
  const digest = createHash('sha256');
  for (const kind of ['agro', 'minero', 'techno']) {
    for (const seed of [0,1,2,17,43,61,127,1842,20257,999999]) {
      const dna = generatedDna(kind, seed, 1);
      assert.equal(dna.length, 9);
      const code = codeFromGeneratedDna(' ' + dna.toLowerCase() + ' ');
      assert.equal(code, generatePlanet(kind, seed, 1));
      digest.update(code + '\n');
    }
  }
  assert.equal(generatedDna('agro', 1842, 1), 'G1-A-01F6');
  assert.equal(digest.digest('hex'), '1af5f307792ae6d8d530d055d6f99e79e756699999dfacbdba306f189c8acb1e');
  for (const dna of ['G1-A-ZZZZ', 'G1-X-0000', 'G3-A-0000', 'G1-A-000', 'G1-A-00!0']) {
    assert.throws(() => codeFromGeneratedDna(dna));
  }
});

test('G2 DNA replays the new odds and survives edits to the world seed', () => {
  for (const kind of ['agro','minero','techno']) {
    for (const seed of [0,17,43,1842,999999]) {
      const dna = generatedDna(kind, seed);
      assert.ok(dna.startsWith('G2-'));
      const code = codeFromGeneratedDna(dna);
      assert.equal(code, generatePlanet(kind, seed));
      const {parameters, ancestorSeed, generatorVersion} = decodePlanetSpec(code);
      const edited = {...parameters, seed:(seed + 1) % 1000000};
      const saved = decodePlanetSpec(encodePlanetSpec(kind, edited, ancestorSeed, generatorVersion));
      assert.equal(generatedDna(kind, saved.ancestorSeed, saved.generatorVersion), dna);
      assert.deepEqual(saved.parameters, edited);
    }
  }
});

test('full codes retain edited recipes and the original DNA independently', () => {
  for (const kind of ['agro', 'minero', 'techno']) {
    for (const seed of [0, 1, 999999]) {
      const {parameters} = decodePlanetSpec(generatePlanet(kind, seed, 1));
      const edited = {...parameters, cloudsEnabled:false, population:0, seed:(seed + 1) % 1000000};
      const code = encodePlanetSpec(kind, edited, seed);
      const saved = decodePlanetSpec(code);
      assert.deepEqual(saved, {kind, parameters:edited, ancestorSeed:seed});
      assert.equal(encodePlanetSpec(kind, saved.parameters, saved.ancestorSeed), code);
      assert.deepEqual(decodePlanetSpec(codeFromGeneratedDna(generatedDna(kind, saved.ancestorSeed, 1))).parameters, parameters);
      assert.equal(encodePlanetSpec(kind, parameters, seed), encodePlanetSpec(kind, parameters));
      const row = JSON.parse(code);
      for (const invalid of [[7,-1,row[2]], [7,1.5,row[2]], [7,0,row], [7,0], [...row,0]]) {
        assert.throws(() => decodePlanetSpec(JSON.stringify(invalid)));
      }
    }
  }
});

import { activeLayers, layersForSeed, starterLayers } from '../src/surface/recipe.ts';
import { blendMasks, sampleMask } from '../src/surface/texture.ts';

// A stored V1 row pins the field order independently of the encoder.
const saved = '[1,"agro","alderaan",49,61,0.22,0.04,0.33,0.07,1.2,0.21,0.54,0.35,0.18,0.41,0.73,2.1,1.05,0.42,82,0.31,0.16,2.7,0.29,2,81,1.35,0.72,64,-27,0.33,0.82,0.37]';
test('a stored V1 row retains its field and switch meanings', () => {
  const parameters = {
    surfaceId:'alderaan', surfaceBlend:0, emissionDensity:'low', blueTint:0, surfaceEnabled:true, cloudsEnabled:false, citiesEnabled:false,
    atmosphereEnabled:false, ringsEnabled:true, moonsEnabled:true,
    seed:61, seaLevel:0.22, hue:0.04, terrainWarp:0.33, ice:0.07, mineralContrast:1.2, dustTint:0.21,
    clouds:0.54, stormStrength:0.35, cloudPhase:0.18, cloudSpeed:0.41, population:0.73, cityIntensity:2.1,
    atmosphere:1.1, atmosphereHue:0.42, sunAngle:82, twilight:0.31, longitude:2.7, rotationSpeed:0.29,
    moonCount:2, moonSeed:81, ringInner:1.35, ringWidth:0.72,
    ringTint:0.33, ringOpacity:0.75, ringVariation:0.37,
  };
  assert.deepEqual(decodePlanetSpec(saved), {kind:'agro', parameters});
  assert.deepEqual(decodePlanetSpec(encodePlanetSpec('agro', parameters)), {kind:'agro', parameters});
});

test('older ring widths and opacity load with the current limits', () => {
  for (const width of [0.2,0.61,0.62,0.85,1.3]) {
    const row = saved.replace('1.35,0.72,', '1.35,'+width+',');
    const {kind,parameters} = decodePlanetSpec(row);
    assert.equal(parameters.ringWidth,Math.max(0.62,width));
    assert.equal(parameters.ringOpacity,0.75);
    const encoded = encodePlanetSpec(kind,parameters);
    assert.equal(JSON.parse(encoded)[21],0); // Retired effect slot in legacy DNA.
    assert.equal(JSON.parse(encoded)[31],0.75);
    assert.deepEqual(decodePlanetSpec(encoded).parameters,parameters);
  }
});

test('each preset and full-precision edits survive a storage round trip', () => {
  for (const [kind, worlds] of [['agro', presets], ['minero', mineroPresets], ['techno', technoPresets]]) {
    for (const { values } of worlds) {
      assert.deepEqual(decodePlanetSpec(encodePlanetSpec(kind, values)), {kind, parameters:values});
      const edited = {
        ...values, ...ringParametersForSeed(9347, 0), ...moonParametersForSeed(6812, 0),
        surfaceId:kind === 'minero' ? 'mars' : values.surfaceId, surfaceBlend:0.43567, population:1,
      };
      const recipe = {...edited, blueTint:kind === 'techno' ? 0.64 : 0};
      assert.deepEqual(decodePlanetSpec(encodePlanetSpec(kind, recipe)), {kind, parameters:recipe});
    }
  }
});

test('older atmosphere hues load within each planet type’s current range', () => {
  for (const [kind, maximum] of [['agro', 0.43], ['minero', 1], ['techno', 0.71]]) {
    for (const atmosphereHue of [0.16, 0.42, 0.43, 0.70, 0.71, 0.72, 0.86, 1]) {
      const code = encodePlanetSpec(kind, {...presets[0].values, atmosphereHue});
      assert.equal(decodePlanetSpec(code).parameters.atmosphereHue, Math.min(atmosphereHue, maximum));
    }
  }
});

test('legacy polar ice settings load within the limit for each planet type', () => {
  for (const [kind, maximum] of [['agro', 0.41], ['minero', 0.35], ['techno', 0.55]]) {
    const row = JSON.parse(saved);
    row[1] = kind;
    row[2] = 'original';
    for (const ice of [0, 0.12345, maximum, 0.55]) {
      row[8] = ice;
      assert.equal(decodePlanetSpec(JSON.stringify(row)).parameters.ice, Math.min(ice, maximum));
    }
    row[8] = 0.56;
    assert.throws(() => decodePlanetSpec(JSON.stringify(row)), /ice/);
  }
});

test('invalid, truncated and unknown codes fail before loading', () => {
  for (const bad of ['', 'null', '{}', '1,2,3', saved.replace('[1,','[2,'), saved.replace('[1,','[3,'),
    saved.replace('[1,','[2,').replace(']',',"unknown"]'), saved.replace('"agro"','"techno"'),
    saved.replace('"agro"','"other"'), saved.replace(',49,',',64,'), saved.replace(',61,',',null,'),
    saved.replace(',61,',',1e999,'), saved.replace(',61,',',-1,'), saved.replace(',2,81,',',1.5,81,'),
    saved.replace(',0.37]',']'), saved.replace(']',',0]')]) assert.throws(() => decodePlanetSpec(bad));
});

test('older emission and tint settings load with pure surfaces', () => {
  const v2 = JSON.parse(saved);
  v2[0] = 2;
  v2.push('medium');
  for (const retired of ['medium', 'high']) {
    const migrated = decodePlanetSpec(JSON.stringify([...v2.slice(0,-1), retired]));
    assert.deepEqual(migrated, decodePlanetSpec(saved));
    assert.deepEqual(decodePlanetSpec(encodePlanetSpec(migrated.kind, migrated.parameters)), migrated);
  }
  assert.equal(decodePlanetSpec(JSON.stringify(v2)).parameters.surfaceBlend, 0);
  const v3 = [3, 'techno', 'terraces', ...v2.slice(3), 0.67];
  const {parameters} = decodePlanetSpec(JSON.stringify(v3));
  assert.equal(parameters.surfaceId, 'prism-yards');
  assert.equal(parameters.blueTint, 0.67);
  assert.equal(parameters.surfaceBlend, 0);
  for (const blend of [-0.01, 1.01, null, '0.5']) {
    assert.throws(() => decodePlanetSpec(JSON.stringify([4, ...v3.slice(1), blend])), /surface blend/);
  }
});

test('a Studio planet retains its seed, ordered layer IDs, transforms, stops and lighting switches', () => {
  const studioRecipe = {
    layers:[{id:7,source:'transit',inverted:true,size:1.38,rotation:-57,mode:'Mix',amount:1},
      {id:3,source:'ridges',size:0.87,rotation:30,mode:'Screen',amount:0.37}],
    stops:[{id:5,position:0.07,color:'#102058'},{id:3,position:0.82,color:'#a59bd7'}],
    colorVariation:0.43,
  };
  for (const [kind,preset] of [['techno',technoPresets[0]],['minero',mineroPresets[0]],['agro',presets[0]]]) {
    const parameters = {...preset.values,seed:1847,surfaceId:'studio',studioRecipe};
    const code = encodePlanetSpec(kind,parameters);
    assert.deepEqual(decodePlanetSpec(code),{kind,parameters});
    for (const surfaceSeed of [0, 999999]) {
      const rerolled = {...parameters, surfaceSeed};
      const stored = encodePlanetSpec(kind,rerolled);
      assert.deepEqual(decodePlanetSpec(stored),{kind,parameters:rerolled});
      const malformed = JSON.parse(stored);
      malformed[malformed.length-1] = 1000000;
      assert.throws(() => decodePlanetSpec(JSON.stringify(malformed)), /surface seed/);
    }
    const oldTint = JSON.parse(code);
    oldTint.at(-1).layers[0].detailColor = '#e04080';
    assert.deepEqual(decodePlanetSpec(JSON.stringify(oldTint)).parameters.studioRecipe,studioRecipe);
    oldTint.at(-1).layers[0].inverted = 'yes';
    assert.throws(() => decodePlanetSpec(JSON.stringify(oldTint)), /Studio recipe/);
    const invalid = JSON.parse(code);
    invalid.at(-1).layers[1].id = 7;
    assert.throws(() => decodePlanetSpec(JSON.stringify(invalid)), /Studio recipe/);
  }
});

test('spare masks, independent seed offsets, and legacy stacks survive loading', () => {
  const layers = ['verdant','alderaan','bands','viaducts','prismYards'].map((source,i) => ({
    source,id:i+1,mode:'Screen',amount:0.7,rotation:-30,size:1.2,enabled:i===2 || i===4,seedOffset:37*i,
  }));
  const recipe = {layers,stops:[{id:1,color:'#000000',position:0},{id:2,color:'#ffffff',position:1}],colorVariation:0.6};
  const load = layers => decodePlanetSpec(encodePlanetSpec('techno',{
    ...technoPresets[0].values,surfaceId:'studio',surfaceSeed:0,studioRecipe:{...recipe,layers},
  })).parameters.studioRecipe.layers;
  assert.deepEqual(load(layers),layers);
  assert.deepEqual(activeLayers(load(layers)),[layers[2],layers[4]]);
  assert.deepEqual(activeLayers(load(layers.map(l => ({...l,enabled:false})))),[]);
  assert.deepEqual(blendMasks([],[],'Agro',16),new Uint8Array(128));
  const legacy = layers.map(({enabled,seedOffset,...layer}) => layer);
  assert.deepEqual(load(legacy), legacy.map((l,i) => i<2 ? l : {...l,enabled:false}));
  for (const change of [{enabled:true},{enabled:'no'},{seedOffset:-1},{seedOffset:0.5}]) {
    assert.throws(() => load([{...layers[0],...change},...layers.slice(1)]), /Studio recipe/);
  }
  const layer = {...layers[0],source:'noise',seedOffset:0};
  const original = sampleMask(layer,71,{},32);
  const rerolled = sampleMask({...layer,seedOffset:5},71,{},32);
  assert.notDeepEqual(original,rerolled);
  assert.deepEqual(rerolled,sampleMask(layer,76,{},32));
});

test('seeded mask pairs cover the available base and detail combinations and reproduce the saved blend', () => {
  const layers = ['districts','viaducts','prismYards','transit'].map((source,i) => ({
    id:i+1,source,enabled:i===0 || i===3,seedOffset:20*i,mode:i===3 ? 'Screen' : 'Mix',
    amount:[0,0.5,1,0.92][i],size:1.15,rotation:-32,
  }));
  const recipe = {seededPairs:true,layers,stops:[{id:1,color:'#112244',position:0},{id:2,color:'#ffffff',position:1}],colorVariation:0.7};
  const original = structuredClone(recipe);
  const load = settings => decodePlanetSpec(encodePlanetSpec('techno',{
    ...technoPresets[0].values,surfaceId:'studio',studioRecipe:settings,surfaceSeed:1845,
  })).parameters.studioRecipe;
  const savedRecipe = load(recipe);
  assert.deepEqual(savedRecipe,recipe);
  for (const start of [0,1840,999990]) {
    const pairs = new Set(), amounts = new Set();
    for (let seed=start; seed<start+10; seed++) {
      const [base,overlay] = layersForSeed(layers,seed,true,'Techno');
      assert.ok(['districts','viaducts','prismYards'].includes(base.source));
      assert.notEqual(overlay.id,base.id);
      const authored = layers[overlay.id-1];
      assert.deepEqual({...overlay, amount:authored.amount, size:authored.size},authored);
      assert.ok(overlay.amount >= 0 && overlay.amount <= 1 && Math.abs(overlay.amount-authored.amount) <= 0.250001);
      assert.deepEqual(layersForSeed(savedRecipe.layers,seed,savedRecipe.seededPairs,'Techno'),[base,overlay]);
      pairs.add(base.id+'-'+overlay.id);
      amounts.add(overlay.amount);
    }
    assert.equal(pairs.size,6);
    assert.ok(amounts.size>1);
  }
  assert.deepEqual(layersForSeed(layers,1845,false,'Techno'),[layers[0],layers[3]]);
  assert.deepEqual(recipe,original);
  assert.throws(() => load({...recipe,seededPairs:'yes'}), /Studio recipe/);
});

test('saved Minero recipes drop retired masks and keep the surviving layer settings', () => {
  const layers = starterLayers('Minero');
  const recipe = {layers, stops:[{id:1,position:0,color:'#000000'},{id:2,position:1,color:'#ffffff'}], colorVariation:0.85,seededPairs:true};
  for (const surfaceSeed of [undefined,1841]) {
    const load = stored => {
      const parameters = {...mineroPresets[0].values, surfaceSeed, surfaceId:'studio', studioRecipe:{...recipe,layers:stored}};
      return decodePlanetSpec(encodePlanetSpec('minero',parameters)).parameters.studioRecipe;
    };
    const retired = ['companyTowns','oreTerminals'].map((source,i) => ({...layers[0],id:i+4,source,enabled:i===0}));
    const retained = layers.map(layer => ({...layer,enabled:layer.id===1,seedOffset:42}));
    assert.deepEqual(load([retired[0],...retained,retired[1]]),{...recipe,layers:retained});
    assert.deepEqual(load(retired),{...recipe,layers:[layers[0]]});
    assert.throws(() => load([{...retired[0],source:'unknownMask'}]),/Invalid Surface Studio recipe/);
  }
});

test('each family seeds distinct base/base and base/detail pairs, regardless of row order', () => {
  for (const [family,bases,overlays] of [
    ['Agro',['forest','verdant','alderaan'],['rivers','stripFields','pivotFarms']],
    ['Minero',['highlands','bands'],['canyons']],
    ['Techno',['districts','viaducts','prismYards'],['transit','ringWards','domeClusters']],
  ]) {
    const layers = starterLayers(family);
    const recipe = {seededPairs:true,layers,stops:[{id:1,position:0,color:'#000000'},{id:2,position:1,color:'#ffffff'}],colorVariation:0};
    const saved = decodePlanetSpec(encodePlanetSpec(family.toLowerCase(),{...technoPresets[0].values,surfaceId:'studio',studioRecipe:recipe}));
    const reversed = saved.parameters.studioRecipe.layers.toReversed();
    const expected = new Set(bases.flatMap((b,i) => [...bases.slice(i+1), ...overlays].map(o => b+'+'+o)));
    const allSeen = new Set();
    for (const start of [0,1840,71620,999990]) {
      const seen = new Set();
      for (let i=0; i<10; i++) {
        const seed = start+i;
        const pair = layersForSeed(layers,seed,true,family);
        assert.deepEqual(pair,layersForSeed(reversed,seed,true,family));
        const key = pair.map(l => l.source).join('+');
        assert.ok(expected.has(key));
        if (i < expected.size) assert.ok(!seen.has(key));
        seen.add(key);
        allSeen.add(key);
      }
      assert.equal(seen.size,Math.min(10,expected.size));
    }
    assert.deepEqual(allSeen,expected);
    for (const onlyBases of [true,false]) {
      const stack = layers.filter(l => onlyBases === bases.includes(l.source));
      for (let seed=0; seed<10; seed++) {
        const [base,overlay] = layersForSeed(stack,seed,true,family);
        assert.ok(bases.includes(base.source));
        assert.ok(base.id !== overlay.id);
        assert.ok(stack.some(l => l.id === overlay.id));
        if (onlyBases) assert.ok(stack.some(l => l.id === base.id));
        else assert.ok(base.id < 0 && overlays.includes(overlay.source));
      }
    }
  }
});

test('mask sizes stay bounded and repeatable for single masks, pairs and legacy codes', () => {
  const layers = [0.2,3].map((size,i) => ({id:i+1,source:'noise',mode:'Mix',rotation:70,amount:0.5,size}));
  const recipe = {layers,stops:[{id:1,color:'#000000',position:0},{id:2,color:'#ffffff',position:1}],colorVariation:0};
  const code = encodePlanetSpec('agro',{...presets[0].values,surfaceId:'studio',studioRecipe:recipe});
  const loaded = decodePlanetSpec(code).parameters.studioRecipe.layers;
  assert.deepEqual(layersForSeed(loaded,7,false,'Agro').map(l => l.size),[0.75,1.8]);
  for (const stack of [loaded, [{...loaded[0],size:1}]]) {
    const seen = new Set();
    for (let seed=0; seed<200; seed++) {
      const actual = layersForSeed(stack,seed,true,'Agro');
      assert.deepEqual(actual,layersForSeed(stack,seed,true,'Agro'));
      for (const layer of actual) {
        assert.ok(layer.size >= 0.75 && layer.size <= 1.8);
        if (layer.id > 0) assert.equal(layer.rotation,70);
        seen.add(layer.size);
      }
    }
    assert.ok(seen.size > 20);
  }
});

test('rare ramp odds, selection and edited stops survive a Studio code round trip', () => {
  const stops = [{id:1,color:'#001122',position:0},{id:7,color:'#398765',position:1}];
  const ramps = {weights:[90,8,2,0],pinned:3,edits:{3:stops}};
  const recipe = {layers:starterLayers('Agro'),stops,colorVariation:0.9,ramps};
  const roundTrip = settings => decodePlanetSpec(encodePlanetSpec('agro',{
    ...presets[0].values,surfaceId:'studio',surfaceSeed:42,studioRecipe:{...recipe,ramps:settings},
  })).parameters.studioRecipe;
  assert.deepEqual(roundTrip(ramps),recipe);
  for (const invalid of [{weights:[-1,5,0,0]},{weights:[10]},{...ramps,pinned:4},{...ramps,edits:{1:stops.toReversed()}}]) {
    assert.throws(() => roundTrip(invalid),/Invalid Surface Studio recipe/);
  }
});

test('gallery batches reproduce eight distinct worlds and their entire recipes from DNA', async () => {
  const { generateBatch } = await import('../src/gallery/generate.ts');
  const batch = generateBatch(1842);
  assert.deepEqual(generateBatch(1842), batch);
  assert.notDeepEqual(generateBatch(1843), batch);
  const worlds = batch.map(decodePlanetSpec);
  assert.deepEqual(worlds.slice(0, 6).map(world => world.kind).sort(), ['agro','agro','minero','minero','techno','techno']);
  assert.equal(worlds.length, 8);
  assert.equal(new Set(worlds.slice(6).map(world => world.kind)).size, 2);
  assert.equal(new Set(worlds.map(world => world.parameters.seed)).size, 8);
  const surfaces = new Set();
  for (let seed = 0; seed < 15; seed++) {
    for (const code of generateBatch(seed)) {
      const world = decodePlanetSpec(code);
      const { sunAngle, twilight, longitude, rotationSpeed } = world.parameters;
      assert.deepEqual({ sunAngle, twilight, longitude, rotationSpeed },
        { sunAngle: 68, twilight: 0.32, longitude: 2.5, rotationSpeed: 0.3 });
      surfaces.add(world.parameters.surfaceId);
      assert.deepEqual(decodePlanetSpec(encodePlanetSpec(world.kind, world.parameters, world.ancestorSeed, world.generatorVersion)), world);
      if (world.kind !== 'agro') assert.equal(world.parameters.seaLevel, 0);
      if (world.parameters.surfaceId === 'studio') {
        assert.ok(Number.isInteger(world.parameters.surfaceSeed));
        assert.ok(world.parameters.studioRecipe.layers.length);
      }
    }
  }
  assert.ok(surfaces.has('studio') && surfaces.has('original'));
});
