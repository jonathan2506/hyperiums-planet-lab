import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { seedOffsets, settlementCoverage, presets, ringParametersForSeed, defaultAgro, agroWaterRange } from '../src/agro/config.ts';
import * as THREE from 'three';
import { atmosphereRadius, framePlanet, galleryGlobeZoom } from '../src/agro/camera.ts';
import { createRings, createRingTexture } from '../src/agro/rings.ts';
import { weatherMotion } from '../src/agro/weatherMotion.ts';
import { defaultMinero, mineroPresets, MINERO_SCALE } from '../src/minero/config.ts';
import { defaultTechno, technoPresets, TECHNO_SCALE } from '../src/techno/config.ts';
import { surfaceLibrary, findSurface } from '../src/planet/surfaceLibrary.ts';

test('population growth preserves existing settlements and zero population emits nothing',()=>{
  for(let rank=0;rank<=1;rank+=0.01){
    assert.equal(settlementCoverage(rank,0),0);
    let previous=0;
    for(let pop=0;pop<=1;pop+=0.01){const next=settlementCoverage(rank,pop);assert.ok(next>=previous);previous=next;}
  }
});
test('seeds are stable and presets vary independently of population',()=>{
  assert.deepEqual(seedOffsets(17),seedOffsets(17));
  assert.notDeepEqual(seedOffsets(17),seedOffsets(43));
  for(const preset of presets)for(const value of seedOffsets(preset.values.seed))assert.ok(value>=0&&value<=1);
  assert.equal(new Set(presets.map(p=>p.values.seed)).size,6);
});
test('cloud motion cannot cancel planet spin and retains independent motion on three axes',()=>{
  const tau=2*Math.PI;
  function cloudTransform(t,spin,drift,seed){
    const weather=weatherMotion(0.17,t*drift*0.012,seed);
    // Inverse of the shader's Z * X * Y sampling rotations, followed by
    // the globe's rotation. This tracks a fixed feature in the cloud map.
    const sampling=new THREE.Matrix4().makeRotationZ(weather.crossZ)
      .multiply(new THREE.Matrix4().makeRotationX(weather.crossX))
      .multiply(new THREE.Matrix4().makeRotationY(weather.longitude*tau));
    return new THREE.Matrix4().makeRotationY(t*spin*0.12).multiply(sampling.invert());
  }
  for(const seed of [17,43,71])for(const drift of [0.01,0.4,0.3*0.12/(0.012*tau),1]){
    for(const spin of [0,0.3,1])for(const t of [0,20,100,500]){
      const before=cloudTransform(t,spin,drift,seed),after=cloudTransform(t+0.1,spin,drift,seed);
      const delta=new THREE.Quaternion().setFromRotationMatrix(after.multiply(before.invert()));
      assert.ok(delta.y*2/0.1>spin*0.12+drift*0.012*tau*0.9,'Positive drift adds motion instead of canceling the globe');
    }
    const initial=weatherMotion(0.17,0,seed),later=weatherMotion(0.17,1,seed);
    assert.equal(initial.crossX,0);assert.equal(initial.crossZ,0);
    assert.notEqual(later.crossX,0);assert.notEqual(later.crossZ,0);
    assert.ok(Math.abs(later.crossX)<=0.12 && Math.abs(later.crossZ)<=0.08,'Cross-axis motion stays gentle');
  }
  const initial=cloudTransform(0,0.3,0,17);
  const relativeAfter=new THREE.Matrix4().makeRotationY(-60*0.3*0.12).multiply(cloudTransform(60,0.3,0,17));
  for(let i=0;i<16;i++)assert.ok(Math.abs(initial.elements[i]-relativeAfter.elements[i])<1e-10,'Zero drift keeps clouds fixed to the rotating surface');
});
test('cyclone rotation is visible within seconds at maximum drift and never reverses',()=>{
  const at=seconds=>weatherMotion(0,seconds*0.012,17);
  assert.ok(at(0).stormLarge===0 && at(0).stormSmall===0);
  assert.ok(Math.abs(at(4).stormLarge)>Math.PI/6,'Large storm turns more than 30 degrees in four seconds');
  assert.ok(Math.abs(at(40).stormLarge)>2*Math.PI,'Large storm completes a full revolution');
  let previous=at(0);
  for(const seconds of [4,10,20,40,100]){
    const current=at(seconds);
    assert.ok(current.stormLarge<previous.stormLarge);
    assert.ok(current.stormSmall>previous.stormSmall);
    previous=current;
  }
});
test('ring recipes are reproducible and occurrence probability is independent of appearance',()=>{
  let ringed=0;
  for(let seed=0;seed<1000;seed++){
    const recipe=ringParametersForSeed(seed,0.2);
    assert.deepEqual(recipe,ringParametersForSeed(seed,0.2));
    assert.equal(ringParametersForSeed(seed,0).ringsEnabled,false);
    assert.equal(ringParametersForSeed(seed,1).ringsEnabled,true);
    assert.deepEqual({...recipe,ringsEnabled:true},ringParametersForSeed(seed,1));
    assert.ok(recipe.ringInner>1 && recipe.ringWidth>=0.62 && recipe.ringWidth<=1.3);
    assert.equal(recipe.ringOpacity,0.75);
    if(recipe.ringsEnabled)ringed++;
  }
  assert.ok(ringed>150 && ringed<250,`20% probability gives ${ringed}/1000 ringed worlds`);
});
test('gallery camera fits the full Agro atmosphere on desktop and mobile', () => {
  const camera = new THREE.OrthographicCamera();
  camera.zoom = galleryGlobeZoom;
  for (const aspect of [477/287, 104/137]) {
    framePlanet(camera, defaultAgro, aspect, 0);
    camera.updateMatrixWorld();
    const horizontal = new THREE.Vector3(atmosphereRadius, 0, 0).project(camera);
    const vertical = new THREE.Vector3(0, atmosphereRadius, 0).project(camera);
    assert.ok(Math.abs(Math.max(horizontal.x, vertical.y) - 0.95) < 1e-8);
  }
});

test('ringed camera matches the reference ellipse and restores the unringed view',()=>{
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,0.01,20);
  const geometry=new THREE.RingGeometry(1,2,128,1),texture=createRingTexture();
  const rings=createRings(geometry,texture,1,new THREE.Vector3(0,0,1));
  try {
    framePlanet(camera, {...defaultAgro, ringsEnabled:true, ringInner:1.25, ringWidth:0.85}, 477/287, 0);
    assert.ok(1/camera.top > 0.7, 'A typical ringed globe fills over 70% of the desktop frame height');
    for(const aspect of [0.76,1,16/9])for(const moonFit of [0,1.8]){
      const p={...defaultAgro,ringInner:1.7,ringWidth:1.3};
      for(const ringsEnabled of [false,true,false]){
        const params={...p,ringsEnabled};
        rings.update(params);
        framePlanet(camera,params,aspect,moonFit);
        camera.updateMatrixWorld();
        assert.equal(rings.mesh.visible,ringsEnabled);
        const center=new THREE.Vector3().project(camera);
        assert.ok(Math.hypot(center.x,center.y)<1e-10);
        if(!ringsEnabled){
          assert.deepEqual(camera.position.toArray(),[0,0,4]);
          assert.equal(camera.quaternion.w,1);
          assert.equal(camera.top,Math.max(1.17/Math.min(1,aspect),moonFit));
          continue;
        }
        const outer=p.ringInner+p.ringWidth;
        const right=new THREE.Vector3(outer,0,0).project(camera);
        const near=new THREE.Vector3(0,-outer,0).applyQuaternion(rings.mesh.quaternion).project(camera);
        const angle=Math.atan2(right.y,right.x*aspect);
        assert.ok(Math.abs(THREE.MathUtils.radToDeg(angle)-9.3)<1e-8);
        assert.ok(Math.abs(Math.hypot(near.x*aspect,near.y)/Math.hypot(right.x*aspect,right.y)-Math.sin(17*Math.PI/180))<1e-8);
        assert.ok(near.y<0 && near.z<right.z,'Near arc crosses the lower hemisphere');
        assert.ok(Math.abs(right.x)<1,'Both ring tips fit');
      }
    }
  } finally {rings.dispose();geometry.dispose();texture.dispose();}
});
function png(name,kind='agro'){
  const bytes=readFileSync(new URL(`../public/planets/${kind}/${name}.png`,import.meta.url));
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20),channels=bytes[25]===6?4:1;
  const chunks=[];
  for(let pos=8;pos<bytes.length;){const len=bytes.readUInt32BE(pos);if(bytes.toString('ascii',pos+4,pos+8)==='IDAT')chunks.push(bytes.subarray(pos+8,pos+8+len));pos+=len+12;}
  const data=inflateSync(Buffer.concat(chunks)),stride=w*channels+1;
  for(let y=0;y<h;y++)assert.equal(data[y*stride],0,'Preparation uses explicit filter-zero scanlines');
  return {w,h,channels,data,stride};
}
test('all shared maps are 512×256 with matched longitude edges and constant pole texels',()=>{
  for(const name of ['surface','surface-alderaan','clouds','cloud-weather','settlements']){
    const {w,h,channels,data,stride}=png(name);
    assert.equal(w,512);assert.equal(h,256);
    for(let y=0;y<h;y++)for(let c=0;c<channels;c++)assert.equal(data[y*stride+1+c],data[y*stride+1+(w-1)*channels+c],`${name}: seam at row ${y}`);
    for(const y of [0,h-1])for(let x=0;x<w;x++)for(let c=0;c<channels;c++)assert.equal(data[y*stride+1+x*channels+c],data[y*stride+1+c],`${name}: pole`);
  }
});
test('packed weather preserves original storm detail and adds a distinct calm field',()=>{
  const original=png('clouds'),weather=png('cloud-weather');
  assert.equal(weather.channels,4);
  let different=0,originalDensity=0,calmDensity=0;
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){
    const old=original.data[y*original.stride+1+x];
    const index=y*weather.stride+1+x*4;
    assert.equal(weather.data[index],old,'Full storm strength preserves every original texel');
    const calm=weather.data[index+1];
    if(calm!==old)different++;
    originalDensity+=old;calmDensity+=calm;
  }
  assert.ok(different>512*256*0.5,'Calm weather is not a faded duplicate');
  assert.ok(Math.abs(calmDensity-originalDensity)/originalDensity<0.1,'Cloud opacity remains comparable at both endpoints');
});
test('Agro water range keeps a forested default and approximately Earth-like maximum across seeds and warps',()=>{
  const detail=png('settlements');
  // Equal-area Fibonacci sphere, with the shader's geographic transform and
  // bilinear map sampling. Counting rectangular map pixels overweights poles.
  function sample(map,p,channel){
    const u=Math.atan2(p[2],-p[0])/(2*Math.PI)+0.5;
    const v=Math.asin(Math.max(-1,Math.min(1,p[1])))/Math.PI+0.5;
    const x=u*map.w-0.5,y=(1-v)*map.h-0.5,ix=Math.floor(x),iy=Math.floor(y);
    const fx=x-ix,fy=y-iy;
    const at=(x,y)=>map.data[Math.max(0,Math.min(map.h-1,y))*map.stride+1+((x+map.w)%map.w)*map.channels+channel]/255;
    return (at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;
  }
  function turn([x,y,z],a){return [Math.cos(a)*x+Math.sin(a)*z,y,-Math.sin(a)*x+Math.cos(a)*z];}
  function water(height,level){
    if(level<=0)return 0;
    const t=Math.max(0,Math.min(1,(height-level+0.025)/0.05));
    return 1-t*t*(3-2*t);
  }
  const count=16384,levels=[0,defaultAgro.seaLevel,0.35,0.5,agroWaterRange.max];
  for(const surfaceName of ['surface','surface-alderaan']){
    const surface=png(surfaceName);
    for(const {values} of presets){
      assert.ok(values.seaLevel>=agroWaterRange.min && values.seaLevel<=agroWaterRange.max);
      for(const warp of [0,defaultAgro.terrainWarp,1]){
        const offsets=seedOffsets(values.seed),totals=levels.map(()=>0);
        for(let i=0;i<count;i++){
          const y=1-2*(i+0.5)/count,r=Math.sqrt(1-y*y),a=i*Math.PI*(3-Math.sqrt(5));
          let p=turn([r*Math.cos(a),y,r*Math.sin(a)],offsets[0]*6.28);
          const delta=[Math.sin(p[1]*5+offsets[1]*9),Math.sin(p[2]*4+offsets[2]*9),Math.sin(p[0]*5+offsets[3]*9)];
          p=p.map((v,j)=>v+delta[j]*warp*0.18);
          const length=Math.hypot(...p);p=p.map(v=>v/length);
          const height=surfaceName==='surface-alderaan'?sample(surface,p,3):sample(surface,p,3)*0.55+sample(detail,turn(p,offsets[2]*6.28),2)*0.45;
          let previous=0;
          for(let j=0;j<levels.length;j++){
            const next=water(height,levels[j]);
            assert.ok(next>=previous,'Raising water only floods existing terrain');previous=next;totals[j]+=next;
          }
        }
        const coverage=totals.map(n=>n/count);
        assert.equal(coverage[0],0,'Minimum is fully dry');
        assert.ok(coverage[1]>0.13 && coverage[1]<0.25,`Land-rich default: ${coverage[1]}`);
        assert.ok(coverage[4]>0.65 && coverage[4]<0.76,`Earth-like maximum: ${coverage[4]}`);
      }
    }
  }
});
test('Minero retains the documented 90% scale, six dry presets and default dust haze',()=>{
  assert.equal(MINERO_SCALE,0.9);
  assert.equal(defaultMinero.clouds,0.55);
  assert.equal(mineroPresets.length,6);
  for(const {values} of mineroPresets){
    assert.equal(values.cloudsEnabled,true);
    assert.ok(values.clouds >= 0.55 && values.clouds <= 1);
    assert.equal(values.seaLevel,0);
    assert.ok(values.hue>=-0.08&&values.hue<=0.08);
  }
});
test('Techno uses the documented size, dedicated surfaces and six dry urban recipes',()=>{
  assert.equal(TECHNO_SCALE,0.8);
  assert.deepEqual(surfaceLibrary.techno.map(s=>s.url), ['districts','viaducts','prism-yards'].map(name=>`/planets/techno/surface-${name}.png`));
  assert.equal(technoPresets.length,6);
  assert.equal(new Set(technoPresets.map(p=>p.values.seed)).size,6);
  assert.ok(defaultTechno.population>defaultAgro.population);
  for(const {values} of technoPresets){
    assert.equal(values.seaLevel,0);
    assert.ok(values.atmosphere>=0.9 && values.atmosphere<=1.75);
    assert.ok(values.surfaceEnabled && values.citiesEnabled);
  }
  assert.ok(readFileSync(new URL('../public/planets/techno/concept.png',import.meta.url)).length>0);
});
test('Minero surface is low resolution, all solid land, and seamless at longitude/poles',()=>{
  for(const name of ['surface','surface-mars']){
  const {w,h,channels,data,stride}=png(name,'minero');
  assert.equal(w,512);assert.equal(h,256);assert.equal(channels,4);
  for(let y=0;y<h;y++){
    for(let x=0;x<w;x++)assert.equal(data[y*stride+1+x*4+3],255);
    for(let c=0;c<4;c++)assert.equal(data[y*stride+1+c],data[y*stride+1+(w-1)*4+c]);
  }
  for(const y of [0,h-1])for(let x=0;x<w;x++)for(let c=0;c<4;c++)assert.equal(data[y*stride+1+x*4+c],data[y*stride+1+c]);
  }
});
test('surface catalog preserves originals and restricts selections to their production type',()=>{
  assert.equal(findSurface('minero','original').url,'/planets/minero/surface.png');
  assert.equal(findSurface('agro','original').url,'/planets/agro/surface.png');
  assert.equal(findSurface('agro','alderaan').url,'/planets/agro/surface-alderaan.png');
  assert.throws(()=>findSurface('techno','alderaan'));
  assert.equal(findSurface('minero','mars').url,'/planets/minero/surface-mars.png');
  assert.throws(()=>findSurface('agro','mars'));
  for(const [kind,entries] of Object.entries(surfaceLibrary))for(const entry of entries){
    assert.equal(findSurface(kind,entry.id),entry);
    assert.ok(readFileSync(new URL(`../public${entry.url}`,import.meta.url)).length>0);
  }
});

test('Agro and Techno generate 75% blue and 25% green or violet atmospheres', async () => {
  const {atmosphereHueForSeed} = await import('../src/agro/worldGeneration.ts');
  for (const [kind,blueMax,upperMin,upperMax] of [['agro',0.16,0.32,0.43],['techno',0.20,0.55,0.71]]) {
    let upperCount = 0;
    for (let seed=0; seed<20000; seed++) {
      const hue = atmosphereHueForSeed(seed,kind,0);
      assert.equal(hue, atmosphereHueForSeed(seed,kind,0));
      assert.ok((hue >= 0 && hue <= blueMax) || (hue >= upperMin && hue <= upperMax));
      if (hue >= upperMin) upperCount++;
    }
    assert.ok(Math.abs(upperCount/20000 - 0.25) < 0.015);
  }
});

test('Minero atmosphere hues vary near each preset and repeat for the same seed', async () => {
  const {atmosphereHueForSeed} = await import('../src/agro/worldGeneration.ts');
  for (const {values} of mineroPresets) {
    const hues = new Set();
    for (let batch=0; batch<32; batch++) {
      const seed = batch + values.seed;
      const hue = atmosphereHueForSeed(seed, 'minero', values.atmosphereHue);
      assert.equal(hue, atmosphereHueForSeed(seed, 'minero', values.atmosphereHue));
      assert.ok(hue >= 0 && hue <= 1);
      assert.ok(Math.abs(Math.round(hue*100) - Math.round(values.atmosphereHue*100)) <= 40);
      hues.add(hue);
    }
    assert.ok(hues.size > 1);
    assert.ok([...hues].some(hue => Math.abs(hue - values.atmosphereHue) > 0.30));
  }
});

test('Agro batches roll independent moon counts, rings and storms at the configured odds', async () => {
  const {defaultWorldOdds, worldFeatures, setMoonShare} = await import('../src/agro/worldGeneration.ts');
  const totals = [0,0,0,0,0,0];
  for (let seed=0; seed<20000; seed++) {
    const {moons,rings,storms} = worldFeatures(seed,defaultWorldOdds);
    const strength = storms.stormStrength;
    assert.ok(strength === 0 || (strength >= 0.95 && strength <= 1));
    totals[moons.moonsEnabled ? moons.moonCount : 0]++;
    totals[3]+=Number(rings.ringsEnabled);
    totals[4]+=Number(storms.stormStrength>0);
    totals[5]+=Number(rings.ringsEnabled && storms.stormStrength>0);
  }
  [1/3,1/3,1/3,0.15,0.33,0.15*0.33].forEach((chance,i) => assert.ok(Math.abs(totals[i]/20000-chance)<0.015));
  for (let count=0;count<=2;count++) {
    const shares = setMoonShare(defaultWorldOdds.moons,count,1);
    assert.equal(shares.reduce((a,b)=>a+b),1);
    for (const chance of [0,1]) {
      const odds={moons:shares,rings:chance,storms:chance};
      const roll=worldFeatures(71,odds);
      assert.deepEqual(roll,worldFeatures(71,odds));
      assert.equal(roll.moons.moonsEnabled ? roll.moons.moonCount : 0,count);
      assert.equal(roll.rings.ringsEnabled,Boolean(chance));
      assert.equal(roll.storms.stormStrength>0,Boolean(chance));
    }
    assert.deepEqual(setMoonShare(shares,count,0),shares.map(p=>p?0:0.5));
  }
});

test('Minero and Techno batches share moon and ring odds, and only Techno rolls storms', async () => {
  const {defaultWorldOdds,worldFeatures} = await import('../src/agro/worldGeneration.ts');
  for (const seed of [37,71,307,421]) {
    for (const chance of [0,1]) {
      const odds = {...defaultWorldOdds,rings:chance,storms:chance};
      const agro = worldFeatures(seed,odds,'agro');
      assert.deepEqual(worldFeatures(seed,odds,'techno'),agro);
      const {dust,...mineroFeatures} = worldFeatures(seed,odds,'minero');
      assert.deepEqual(mineroFeatures,{moons:agro.moons,rings:agro.rings});
      assert.deepEqual(dust,worldFeatures(seed,defaultWorldOdds,'minero').dust);
      assert.ok(dust.cloudPhase >= 0 && dust.cloudPhase < 1);
      assert.ok(dust.cloudSpeed > 0 && dust.cloudSpeed <= 1);
      assert.equal(agro.storms.stormStrength>0,Boolean(chance));
    }
  }
});
