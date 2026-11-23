import * as THREE from 'three';
import { ringOpacity, type AgroParameters } from './config.ts';
import { seededRandom } from '../surface/patterns.ts';

// One tiny radial profile shared by every ring. The shader stretches it around
// the annulus; no large image, per-planet map, or shadow framebuffer is needed.
export function createRingTexture() {
  const data=new Uint8Array(256*4);
  // Adjacent bands have independent widths, tones and densities. Mipmaps
  // average the fine streaks when the rings occupy only a few screen pixels.
  const random=seededRandom(2718);
  let x=0;
  while(x<256) {
    const width=1+Math.floor(16*random()**2);
    const texel=[Math.round(255*random()),Math.round(255*random()),0,255];
    const end=Math.min(256,x+width);
    for(;x<end;x++)data.set(texel,x*4);
  }
  const texture=new THREE.DataTexture(data,256,1,THREE.RGBAFormat);
  texture.wrapS=THREE.RepeatWrapping;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export function createRings(geometry:THREE.RingGeometry,texture:THREE.Texture,planetScale:number,sunDirection:THREE.Vector3) {
  const uniforms={
    uProfile:{value:texture},uInner:{value:1.25},uWidth:{value:0.85},
    uTint:{value:0.25},uOpacity:{value:ringOpacity},uVariation:{value:0.3},
    uSun:{value:sunDirection},uRadius:{value:planetScale},uSoftness:{value:0.04},
  };
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    // A flat, double-sided transparent sheet only needs one draw call.
    forceSinglePass:true,
    vertexShader:/* glsl */`
      varying float vRadial;
      varying vec3 vPosition, vRingNormal;
      uniform float uInner,uWidth;
      void main(){
        vRadial=length(position.xy)-1.0;
        vec3 point=vec3(normalize(position.xy)*(uInner+vRadial*uWidth),0.0);
        vPosition=(modelMatrix*vec4(point,1.0)).xyz;
        vRingNormal=normalize(mat3(modelMatrix)*vec3(0.0,0.0,1.0));
        gl_Position=projectionMatrix*viewMatrix*vec4(vPosition,1.0);
      }`,
    fragmentShader:/* glsl */`
      precision highp float;
      varying float vRadial;
      varying vec3 vPosition,vRingNormal;
      uniform sampler2D uProfile;
      uniform vec3 uSun;
      uniform float uTint,uOpacity,uVariation,uRadius,uSoftness;
      void main(){
        float radial=clamp(vRadial,0.0,1.0);
        float profile=pow(radial,mix(0.82,1.22,uVariation));
        vec2 band=texture2D(uProfile,vec2(profile*0.64+uVariation,0.5)).rg;
        // A smoky inner band gives way to blue-gray dust, pale sand and an icy rim.
        float tone=mix(0.10,0.85,smoothstep(0.06,0.66,profile));
        tone-=0.30*smoothstep(0.74,0.85,profile);
        tone=clamp(tone+(band.r-0.5)*0.46+(0.35-uTint)*0.16,0.0,1.0);
        vec3 pigment=mix(vec3(0.07,0.065,0.075),vec3(0.19,0.34,0.48),smoothstep(0.02,0.33,tone));
        pigment=mix(pigment,vec3(0.72,0.56,0.39),smoothstep(0.51,0.82,tone));
        pigment=mix(pigment,vec3(0.94,0.90,0.83),smoothstep(0.82,1.0,tone));
        pigment*=mix(vec3(1.08,1.0,0.88),vec3(0.78,0.96,1.20),uTint);

        // Keep a pale blue-white rim even on the warmest tint setting.
        float rim=smoothstep(0.90,0.954,radial);
        pigment=mix(pigment,vec3(0.91,1.02,1.14),rim);
        float gap=smoothstep(0.008,0.028,abs(profile-0.72));
        float edges=smoothstep(0.0,0.025,radial)*(1.0-smoothstep(0.98,1.0,radial));
        float density=mix(0.30,1.0,smoothstep(0.02,0.32,profile))*mix(0.72,1.0,band.g);
        float alpha=uOpacity*mix(density,1.0,rim)*mix(0.08,1.0,gap)*edges;
        if(alpha<0.003)discard;
        // Distance from each ring point to the sun ray through the planet.
        // Only the anti-solar half can be eclipsed. World coordinates keep the
        // shadow aligned with sunlight regardless of ring tilt or planet spin.
        float along=dot(vPosition,uSun);
        float axisDistance=length(vPosition-uSun*along);
        float penumbra=uRadius*uSoftness*(1.0+max(0.0,-along)/uRadius);
        float light=along<0.0?smoothstep(uRadius-penumbra,uRadius+penumbra,axisDistance):1.0;
        float incidence=abs(dot(normalize(vRingNormal),uSun));
        vec3 color=pigment*(0.025+light*(0.35+1.65*incidence));
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.scale.setScalar(planetScale);mesh.renderOrder=3;
  // RingGeometry starts in XY. The planet spins about Y.
  mesh.rotation.x=-Math.PI/2;
  // Shader expands the annulus beyond its source geometry bounds.
  mesh.frustumCulled=false;
  return {
    mesh,
    update(p:AgroParameters) {
      mesh.visible=p.ringsEnabled;
      uniforms.uInner.value=p.ringInner;uniforms.uWidth.value=p.ringWidth;
      uniforms.uTint.value=p.ringTint;
      uniforms.uVariation.value=p.ringVariation;
      uniforms.uSoftness.value=0.015+p.twilight*0.13;
    },
    dispose:()=>material.dispose(),
  };
}
