import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {defaultAgro,moonParametersForSeed,ringParametersForSeed} from '../src/agro/config.ts';
import {moonLayout,moonSizeRange,createMoons,moonOrbitPeriod} from '../src/agro/moons.ts';

test('seeded moons have independent occurrence, reproducible one/two counts and Bespin size limits',()=>{
  let enabled=0;const counts=new Set();let min=1,max=0;
  for(let seed=0;seed<2000;seed++){
    const recipe=moonParametersForSeed(seed*137,0.5);
    assert.deepEqual(recipe,moonParametersForSeed(seed*137,0.5));
    assert.equal(moonParametersForSeed(seed,0).moonsEnabled,false);
    assert.equal(moonParametersForSeed(seed,1).moonsEnabled,true);
    assert.deepEqual({...recipe,moonsEnabled:true},moonParametersForSeed(seed*137,1));
    counts.add(recipe.moonCount);enabled+=Number(recipe.moonsEnabled);
    for(const moon of moonLayout({...defaultAgro,...recipe},new THREE.Vector3(0,1,0))){
      assert.ok(moon.radius>=0.08 && moon.radius<=0.16);
      min=Math.min(min,moon.radius);max=Math.max(max,moon.radius);
    }
  }
  assert.deepEqual([...counts].sort(),[1,2]);assert.ok(enabled>850&&enabled<1150);
  assert.ok(min<0.081 && max>0.159);assert.equal(moonSizeRange.max,2*moonSizeRange.min);
});

test('inclined full orbits clear planet, rings and each other with and without rings',()=>{
  const normal=new THREE.Vector3(0,1,0);
  for(const ringsEnabled of [false,true])for(let seed=0;seed<10;seed++){
    const p={...defaultAgro,...ringParametersForSeed(seed,1),...moonParametersForSeed(seed*197,1),moonCount:2,ringsEnabled,
      ringInner:seed%2?1.1:1.7,ringWidth:seed%2?0.2:1.3};
    const initial=moonLayout(p,normal);
    for(let step=0;step<60;step++){
      const moons=moonLayout(p,normal,initial[1].period*step/59);
      for(const moon of moons){
        assert.ok(Math.abs(moon.position.length()-moon.distance)<1e-10,'Circular orbit has constant radius');
        assert.ok(Math.abs(moon.position.dot(moon.normal))<1e-10,'Path stays in its own fixed orbital plane');
        assert.ok(moon.position.length()-moon.radius>1.035,'Moon clears planet and atmosphere');
        if(ringsEnabled)assert.ok(moon.position.length()-moon.radius>p.ringInner+p.ringWidth,'Even equator crossings are beyond the rings');
        const inclination=Math.acos(moon.normal.dot(normal))*180/Math.PI;
        assert.ok(inclination>=25-1e-9 && inclination<=40+1e-9,'Orbit is inclined relative to the equator');
      }
      assert.ok(moons[0].position.distanceTo(moons[1].position)>moons[0].radius+moons[1].radius,'Moons cannot collide at any relative phase');
    }
  }
});

test('orbits move independently of spin, close after one period and obey Kepler scaling',()=>{
  const p={...defaultAgro,moonsEnabled:true,moonCount:2},normal=new THREE.Vector3(0,1,0);
  const initial=moonLayout(p,normal),later=moonLayout(p,normal,5);
  assert.ok(initial[1].period>initial[0].period,'Outer moon travels more slowly');
  assert.ok(Math.abs(moonOrbitPeriod(2.8)/moonOrbitPeriod(1.4)-Math.sqrt(8))<1e-10);
  for(let index=0;index<2;index++){
    assert.ok(later[index].position.distanceTo(initial[index].position)>0.15,'Motion is readable within five seconds');
    assert.ok(moonLayout(p,normal,initial[index].period)[index].position.distanceTo(initial[index].position)<1e-10);
  }
  assert.deepEqual(moonLayout({...p,rotationSpeed:0,longitude:4},normal,5),later);
  assert.deepEqual(moonLayout({...p,rotationSpeed:1,longitude:1},normal,5),later);
});

test('whole-orbit framing stays fixed, moons remain tidally locked, toggling retains layout',()=>{
  const geometry=new THREE.SphereGeometry(1,24,16);
  const referenceFraming=new Map();
  for(const scale of [1,0.9,0.8]){
    const moons=createMoons(geometry,scale,new THREE.Vector3(0,0,1));
    try{
      for(const ringsEnabled of [false,true])for(const moonCount of [1,2])for(const aspect of [0.5,1,2.5]){
        const p={...defaultAgro,moonsEnabled:true,moonCount,ringsEnabled,ringInner:1.7,ringWidth:1.3};
        moons.update(p);
        const extent=moons.framing(aspect),positions=moons.group.children.map(m=>m.position.toArray());
        const key=`${moonCount}:${aspect}`;
        if(scale===1 && !ringsEnabled)referenceFraming.set(key,extent);
        else assert.equal(extent,referenceFraming.get(key),'Camera framing is independent of rings and planet scale');
        for(let seconds=0;seconds<600;seconds+=7){
          moons.update(p,seconds);
          assert.equal(moons.framing(aspect),extent,'Camera framing never pumps during the orbit');
          for(const moon of moons.group.children.filter(m=>m.visible)){
            if(!ringsEnabled){
              assert.ok(Math.abs(moon.position.x)+moon.scale.x<extent*aspect);
              assert.ok(Math.abs(moon.position.y)+moon.scale.x<extent);
            }
            assert.ok(Math.abs(moon.position.z)+moon.scale.z<3.99,'Moons stay behind the camera near plane');
            const face=new THREE.Vector3(0,0,1).applyQuaternion(moon.quaternion);
            assert.ok(face.dot(moon.position.clone().normalize().negate())>1-1e-10,'Same surface face points at the planet');
          }
        }
        moons.update({...p,moonsEnabled:false});assert.equal(moons.framing(aspect),0);
        moons.update(p);assert.deepEqual(moons.group.children.map(m=>m.position.toArray()),positions);
      }
    }finally{moons.dispose();}
  }
  geometry.dispose();
});
