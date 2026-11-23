import * as THREE from 'three';
import { seedOffsets, type AgroParameters } from './config.ts';
import { proceduralNoise } from './proceduralNoise.ts';

// REF-04: roughly 16px moon / 214px planet diameter. Round up to 8%.
// Radius ratios equal diameter ratios, independent of production type scale.
export const moonSizeRange = { min: 0.08, max: 0.16 } as const;

// Compressed demo time: two minutes at 1.4 planet radii. All moons around
// a given planet share the same Kepler scaling, so outer moons move slower.
export function moonOrbitPeriod(distance:number) {
  return 120*Math.pow(distance/1.4,1.5);
}

export function moonLayout(p:AgroParameters, planetAxis:THREE.Vector3, seconds=0) {
  const count=p.moonsEnabled?Math.max(1,Math.min(2,Math.round(p.moonCount))):0;
  const equatorNormal=planetAxis.clone().normalize();
  const tangent=new THREE.Vector3().crossVectors(equatorNormal,new THREE.Vector3(0,0,1));
  if(tangent.lengthSq()<0.000001)tangent.set(1,0,0);
  tangent.normalize();
  return Array.from({length:count},(_,index)=>{
    const [size,phaseSeed,gap,node]=seedOffsets(p.moonSeed+index*17497);
    const radius=moonSizeRange.min+size*(moonSizeRange.max-moonSizeRange.min);
    // Radially separate the complete orbits, not just today's positions. Even
    // when crossing the equatorial plane, neither moon can touch the rings.
    const inner=p.ringsEnabled?Math.max(1.035,p.ringInner+p.ringWidth):1.035;
    const orbitSpacing=moonSizeRange.max+0.1+gap*0.08+index*0.44;
    const distance=inner+orbitSpacing;
    const inclination=THREE.MathUtils.degToRad(25+phaseSeed*15);
    const normal=equatorNormal.clone().multiplyScalar(Math.cos(inclination))
      .add(tangent.clone().applyAxisAngle(equatorNormal,(node-0.5)*Math.PI*0.8).multiplyScalar(Math.sin(inclination)));
    // Start near the visible limb. The basis is fixed for the whole orbit,
    // independent of both planet longitude and axial rotation speed.
    const u=new THREE.Vector3(normal.y,-normal.x,0).normalize();
    if(u.lengthSq()<0.000001)u.set(-1,0,0);
    if(u.x>0)u.negate();
    const v=new THREE.Vector3().crossVectors(normal,u).normalize();
    const period=moonOrbitPeriod(distance);
    const phase=(phaseSeed-0.5)*0.3+index*Math.PI+(seconds%period)/period*Math.PI*2;
    const position=u.clone().multiplyScalar(Math.cos(phase)).addScaledVector(v,Math.sin(phase)).multiplyScalar(distance);
    // Frame the ordinary orbit even when rings push the actual moon farther out.
    const framingDistance=1.035+orbitSpacing;
    const extent=new THREE.Vector2(framingDistance*Math.hypot(u.x,v.x)+radius+0.04,
      framingDistance*Math.hypot(u.y,v.y)+radius+0.04);
    return {radius,position,normal,distance,period,extent};
  });
}

export function createMoons(geometry:THREE.SphereGeometry,planetScale:number,sunDirection:THREE.Vector3) {
  const group=new THREE.Group();
  const moons=Array.from({length:2},()=>{
    const material=new THREE.ShaderMaterial({
      uniforms:{uSun:{value:sunDirection},uSeed:{value:new THREE.Vector2()},uTwilight:{value:0.1}},
      vertexShader:/* glsl */`
        varying vec3 vLocal,vNormal;
        void main(){
          vLocal=position;
          vNormal=normalize(mat3(modelMatrix)*normal);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        }`,
      fragmentShader:/* glsl */`
        varying vec3 vLocal,vNormal;
        uniform vec3 uSun;
        uniform vec2 uSeed;
        uniform float uTwilight;
        ${proceduralNoise}
        void main(){
          // Two planar fields on the sphere: no image maps, UV seams or poles.
          float broad=iceNoise(vLocal.xy*3.2+uSeed)*0.65+iceNoise(vLocal.yz*3.7+uSeed.yx)*0.35;
          float detail=iceNoise(vLocal.xz*13.0+uSeed);
          float patches=smoothstep(0.34,0.68,broad);
          vec3 stone=mix(vec3(0.13,0.14,0.15),vec3(0.43,0.44,0.45),patches);
          stone*=0.94+detail*0.12;
          float sun=dot(normalize(vNormal),uSun);
          float light=pow(clamp((sun+uTwilight)/(1.0+uTwilight),0.0,1.0),1.15);
          gl_FragColor=vec4(stone*(0.045+light*1.6),1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh=new THREE.Mesh(geometry,material);group.add(mesh);return mesh;
  });
  const planetAxis=new THREE.Vector3(0,1,0);
  const origin=new THREE.Vector3(),extent=new THREE.Vector2();
  return {
    group,
    update(p:AgroParameters,seconds=0) {
      group.visible=p.moonsEnabled;
      const layout=moonLayout(p,planetAxis,seconds);
      extent.set(0,0);
      moons.forEach((mesh,index)=>{
        const moon=layout[index];mesh.visible=Boolean(moon);
        if(!moon)return;
        mesh.position.copy(moon.position).multiplyScalar(planetScale);
        mesh.scale.setScalar(moon.radius*planetScale);
        // Synchronous rotation: the same local +Z face always points inward.
        mesh.up.copy(moon.normal);mesh.lookAt(origin);
        // Use common reference units to preserve the relative planet sizes.
        extent.max(moon.extent);
        const [a,b]=seedOffsets(p.moonSeed+index*17497);
        mesh.material.uniforms.uSeed.value.set(a*31,b*31);
        mesh.material.uniforms.uTwilight.value=p.twilight;
      });
    },
    framing(aspect:number) {
      if(!group.visible)return 0;
      return Math.max(extent.x/aspect,extent.y);
    },
    dispose(){moons.forEach(moon=>moon.material.dispose());},
  };
}
