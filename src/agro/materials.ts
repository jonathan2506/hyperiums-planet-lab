import * as THREE from 'three';
import type { EmissionDensity } from '../planet/emissionLibrary';
import { proceduralNoise } from './proceduralNoise';
import { maxAtmosphereHue, clampPolarIce, seedOffsets, atmosphereStrengthRange, agroWaterRange, type AgroParameters, type PlanetKind } from './config';
import { weatherMotion } from './weatherMotion';

export interface AgroTextures { surfaces: ReadonlyMap<string, readonly THREE.Texture[]>; clouds: THREE.Texture; settlements: THREE.Texture; emission: Record<EmissionDensity, THREE.Texture> }

const vertexShader = /* glsl */`
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vLocal = normalize(position);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const shared = /* glsl */`
precision highp float;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
uniform sampler2D uClouds;
uniform sampler2D uSettlements;
uniform vec4 uSeed;
uniform vec3 uSun;
uniform float uSea, uHue, uWarp, uIce, uCloudCover, uCloudPhase;
uniform float uStormStrength;
uniform vec4 uCloudCrossDrift;
uniform vec2 uStormTurn;
uniform float uPopulation, uCityIntensity, uAtmosphere, uAtmosphereHue;
uniform float uSurfaceOn, uCloudsOn, uCitiesOn;
uniform float uMineralContrast, uDustTint;
#ifdef TECHNO
uniform float uBlueTint;
#endif
uniform float uTwilight;
const float PI = 3.14159265359;
vec2 sphereUV(vec3 p) {
  p = normalize(p);
  return vec2(atan(p.z, -p.x) / (2.0 * PI) + 0.5, asin(clamp(p.y, -1.0, 1.0)) / PI + 0.5);
}
// atan wraps at the date line. Correct its derivatives so the seam does not
// accidentally select the coarsest mip and draw a vertical stripe on the globe.
vec4 globeSample(sampler2D map, vec2 uv) {
  vec2 dx=dFdx(uv), dy=dFdy(uv);
  dx.x -= floor(dx.x+0.5);
  dy.x -= floor(dy.x+0.5);
  return texture2DGradEXT(map,uv,dx,dy);
}
vec3 turn(vec3 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z);
}
vec3 geography(vec3 p) {
  p = turn(p, uSeed.x * 6.28);
  vec3 d = vec3(sin(p.y*5.0+uSeed.y*9.0), sin(p.z*4.0+uSeed.z*9.0), sin(p.x*5.0+uSeed.w*9.0));
  return normalize(p + d * uWarp * 0.18);
}
vec3 turnStorm(vec2 uv,vec2 center,vec2 metric,float inner,float outer,float angle) {
  vec2 delta=uv-center;
  delta.x-=floor(delta.x+0.5);
  vec2 local=delta*metric;
  float weight=1.0-smoothstep(inner,outer,length(local));
  float c=cos(angle),s=sin(angle);
  vec2 turned=vec2(c*local.x-s*local.y,s*local.x+c*local.y);
  return vec3(uv+(turned-local)/metric,weight);
}
float cloudDensity(vec3 p) {
  // Sample the same moving field for visible clouds, ground shade and city
  // occlusion. Rotate in 3D before projection to avoid UV/polar stretching.
  p = turn(p, uCloudPhase * 6.28318);
  float cx=uCloudCrossDrift.x,sx=uCloudCrossDrift.y;
  p = vec3(p.x,cx*p.y-sx*p.z,sx*p.y+cx*p.z);
  float cz=uCloudCrossDrift.z,sz=uCloudCrossDrift.w;
  p = vec3(cz*p.x-sz*p.y,sz*p.x+cz*p.y,p.z);
  vec2 uv = sphereUV(p);
  #ifdef MINERO
  // Broad dust suspension, not the Agro hurricane map. Reuse variation data.
  vec4 field = globeSample(uSettlements, uv);
  float dust = smoothstep(0.66-uCloudCover*0.4,0.9-uCloudCover*0.25,field.b*0.7+field.a*0.3);
  return dust * uCloudCover * 0.58 * uCloudsOn;
  #else
  // Keep calm fronts fixed to the drifting weather field. Only cyclone
  // cores rotate rigidly around their eyes, blending into fixed outer fronts.
  vec2 weather = globeSample(uClouds, uv).rg;
  if(uStormStrength>0.0 && dot(abs(uStormTurn),vec2(1.0))>0.00001) {
    // Centers are measured in the authored cloud map (texture V points up).
    // Metrics account for equirectangular scale at each cyclone's latitude.
    vec3 large=turnStorm(uv,vec2(0.297,0.404),vec2(1.91,1.0),0.09,0.22,uStormTurn.x);
    vec3 small=turnStorm(uv,vec2(0.801,0.760),vec2(1.37,1.0),0.04,0.105,uStormTurn.y);
    // The two masks do not overlap. Blend densities, not UV angles: full
    // revolutions remain continuous without winding up or snapping the edge.
    vec3 storm=large.z>small.z?large:small;
    float rotated=globeSample(uClouds,storm.xy).r;
    weather.r=mix(weather.r,rotated,storm.z);
  }
  // Apply the same blend to cloud lighting, ground shade and city occlusion.
  float density = mix(weather.g,weather.r,uStormStrength);
  float threshold = 0.5 * pow(1.0-uCloudCover, 2.0);
  return pow(clamp((density-threshold)/(1.0-threshold),0.0,1.0),0.8) * min(1.0, uCloudCover * 8.0) * uCloudsOn;
  #endif
}
vec3 airColor() {
  #ifdef MINERO
  return mix(vec3(0.36,0.15,0.12),vec3(0.95,0.32,0.07),uAtmosphereHue);
  #elif defined(TECHNO)
  return mix(vec3(0.035,0.32,1.0),vec3(0.34,0.085,0.85),uAtmosphereHue);
  #else
  float teal = mix(uAtmosphereHue,smoothstep(0.0,0.48,uAtmosphereHue),0.8);
  vec3 blueToTeal = mix(vec3(0.025,0.27,0.85),vec3(0.025,0.74,0.34),teal);
  return mix(blueToTeal,vec3(0.07,0.78,0.10),smoothstep(0.40,1.0,uAtmosphereHue));
  #endif
}
vec3 hueRotate(vec3 color, float a) {
  vec3 axis = normalize(vec3(1.0));
  return max(vec3(0.0), color*cos(a) + cross(axis, color)*sin(a) + axis*dot(axis,color)*(1.0-cos(a)));
}
float daylightAmount(float sun) { return smoothstep(-uTwilight,uTwilight,sun); }
float surfaceIllumination(float sun) {
  // Wrapped diffuse lighting extends a gentle twilight band past the terminator.
  // All layers share this profile so clouds/emission do not reveal a hard edge.
  return pow(clamp((sun+uTwilight)/(1.0+uTwilight),0.0,1.0),1.15);
}
`;

const surfaceFragment = shared + proceduralNoise + /* glsl */`
uniform sampler2D uEmission, uSurface, uSurfaceMiddle, uSurfaceEnd;
uniform float uSurfaceBlend;
uniform bool uThreeSurfaces, uStudio;
uniform vec3 uGardenSources;

// Decode each source before blending. The original Agro map has a baked
// ocean floor, while Alderaan already stores land albedo and ranked elevation.
vec4 readTerrain(sampler2D source, vec2 uv, vec4 detail, float garden) {
  vec4 tex = globeSample(source, uv);
  #ifdef AGRO
  float height = mix(tex.a*0.55 + detail.b*0.45, tex.a, garden);
  float originalLand = mix(smoothstep(0.37, 0.51, tex.a), 1.0, garden);
  float canopy = detail.b*0.55 + detail.a*0.30 + detail.g*0.15;
  vec3 vegetation = mix(vec3(0.025,0.11,0.018), vec3(0.12,0.25,0.035), canopy);
  vegetation *= 0.78 + detail.g*0.44;
  vec3 tint = mix(vec3(0.55,0.74,0.65), vec3(0.74), garden);
  return vec4(mix(vegetation, tex.rgb, originalLand) * tint, height);
  #else
  return tex;
  #endif
}

vec4 sampleSurface(vec2 uv, vec4 detail) {
  vec4 first = readTerrain(uSurface, uv, detail, uGardenSources.x);
  if (uSurfaceBlend == 0.0) return first;
  // The detail map contains seamless spherical noise in the seeded terrain
  // frame. Its broad blue field and finer alpha field keep regions coherent.
  float region = mix(detail.b, detail.a, 0.18);
  float spread = 4.0 * uSurfaceBlend * (1.0 - uSurfaceBlend);
  float local = clamp(uSurfaceBlend + (0.5 - region) * spread * 1.8, 0.0, 1.0);
  vec4 last = readTerrain(uSurfaceEnd, uv, detail, uGardenSources.z);
  if (uThreeSurfaces) {
    vec4 middle = readTerrain(uSurfaceMiddle, uv, detail, uGardenSources.y);
    return mix(mix(first, middle, smoothstep(0.0, 0.45, local)),
               last, smoothstep(0.55, 1.0, local));
  }
  return mix(first, last, smoothstep(0.0, 1.0, local));
}

vec4 polarIce(vec3 local, float terrainDetail) {
  if (uIce < 0.001) return vec4(0.0);
  // Project onto each pole's plane instead of sampling longitude: no seam or
  // pinching at the poles. Scale with coverage so even small caps have bays.
  float latitudeEdge = 1.0-uIce*0.63;
  float radius = sqrt(max(1.0-latitudeEdge*latitudeEdge,0.0001));
  vec2 polar = turn(local,uSeed.x*6.28).xz/radius;
  float distanceToPole = sqrt(max(0.0,1.0-abs(local.y))/(1.0-latitudeEdge));
  // Evaluate derivatives before the early-out so neighboring fragments agree.
  float feather = max(0.012,fwidth(distanceToPole));
  if (distanceToPole > 1.6) return vec4(0.0);
  vec2 seed = uSeed.yz*31.0 + (local.y<0.0 ? vec2(17.3,43.1) : vec2(0.0));
  float coast = iceNoise(polar*7.0+seed.yx);
  float fine = iceNoise(polar*21.0+seed);
  float broad = iceNoise(polar*2.4+seed+vec2(coast,fine)*0.35);
  // Broad asymmetric lobes, inlets, and a finer broken coastline. The two
  // hemispheres use distinct fields, fixed to the surface as the planet turns.
  float edge = 1.0+(broad-0.5)*0.85+(coast-0.5)*0.3+(fine-0.5)*0.1;
  edge += (terrainDetail-0.5)*0.04;
  float coverage = 1.0-smoothstep(edge-feather,edge+feather,distanceToPole);
  // Broad snowfields break up into exposed ice toward the cap margin.
  float snow = smoothstep(0.22,0.72, broad*0.53 + coast*0.32 + fine*0.15
                          - smoothstep(0.55,1.25,distanceToPole)*0.10);
  #ifdef MINERO
  vec3 exposedIce = vec3(0.32,0.17,0.065);
  vec3 freshSnow = vec3(0.70,0.59,0.46);
  #else
  vec3 exposedIce = vec3(0.14,0.24,0.30);
  vec3 freshSnow = vec3(0.62,0.68,0.71);
  #endif
  return vec4(mix(exposedIce,freshSnow,snow)*(0.92+terrainDetail*0.08),coverage);
}
void main() {
  vec3 n = normalize(vNormal), viewDir = normalize(cameraPosition - vWorld);
  vec3 p = geography(normalize(vLocal));
  vec2 uv = sphereUV(p);
  vec4 detail = globeSample(uSettlements, sphereUV(turn(p, uSeed.z*6.28)));
  float land = 1.0;
  vec3 albedo;
  if (uStudio) {
    // Studio longitude zero faces +Z. Its canvas rows run north to south.
    vec3 local = normalize(vLocal);
    vec2 studioUV = vec2(atan(local.x,local.z)/(2.0*PI)+0.5, asin(clamp(local.y,-1.0,1.0))/PI+0.5);
    albedo = globeSample(uSurface,studioUV).rgb;
  } else {
    vec4 tex = sampleSurface(uv, detail);
  #ifdef MINERO
    // Dry mineral terrain is a different material branch: no water threshold,
    // shoreline tint or vegetation fallback.
    // Apply contrast to luminance, preserving mineral hue in dark red/brown areas.
    // Per-channel subtraction clips green/blue and falsely makes rock look molten.
    float mineralLuma=max(dot(tex.rgb,vec3(0.2126,0.7152,0.0722)),0.001);
    vec3 terrain=tex.rgb*pow(mineralLuma/0.18,uMineralContrast-1.0);
    terrain = mix(terrain,terrain*vec3(1.08,1.2,1.32),uDustTint*0.65);
    albedo = hueRotate(terrain,uHue*2.0);
  #elif defined(TECHNO)
    albedo = hueRotate(tex.rgb, uHue * 3.0);
    float luminance = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
    vec3 blueTerrain = albedo * 0.22 + luminance * vec3(0.12, 0.45, 1.95);
    albedo = mix(albedo, blueTerrain, uBlueTint);
  #else
    float height = tex.a;
    land = smoothstep(uSea - 0.025, uSea + 0.025, height);
    if (uSea <= 0.0) land = 1.0;
    // Keep shallow-water tint close to the coast rather than filling entire
    // low-gradient basins: one tenth of the previous elevation interval.
    float shore = (1.0 - land) * smoothstep(uSea - 0.012, uSea, height);
    vec3 terrain = hueRotate(tex.rgb, uHue * 3.0);
    vec3 ocean = mix(vec3(0.003,0.025,0.095), vec3(0.008,0.10,0.19), shore);
    ocean *= 0.78 + detail.b * 0.45;
    albedo = mix(ocean, terrain, land);
  #endif
  }
  vec4 ice = polarIce(normalize(vLocal),detail.a);
  albedo = mix(albedo,ice.rgb,ice.a);
  albedo = mix(vec3(0.12), albedo, uSurfaceOn);
  float sun = dot(n, uSun);
  float day = daylightAmount(sun);
  float diffuse = surfaceIllumination(sun);
  float cloud = cloudDensity(normalize(vLocal));
  vec3 color = albedo * (0.012 + diffuse * 2.5) * (1.0-cloud*0.38);
  float cityVisibility = land * (1.0-ice.a) * (1.0-day) * uCitiesOn * uCityIntensity * (1.0-cloud*0.88);
  // Start with the full river network. Growth brings out faint towns and connecting streets.
  vec2 lights = globeSample(uEmission, uv).rg;
  float streetLight = lights.r + lights.g * (1.0 + uPopulation);
  float cutoff = mix(0.005, 0.001, uPopulation);
  float towns = pow(max(streetLight-cutoff, 0.0), mix(1.0, 0.7, uPopulation));
  #ifdef TECHNO
  vec3 cityColor = vec3(0.58,0.36,0.17);
  #else
  vec3 cityColor = vec3(0.46,0.255,0.105);
  #endif
  color += cityColor * towns * (cityVisibility/1.8) * 1.25;
  float rim = pow(1.0-max(dot(n,viewDir),0.0),4.0);
  color += airColor() * rim * (0.08+day*1.3) * uAtmosphere;
  gl_FragColor = vec4(color,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const cloudFragment = shared + /* glsl */`
void main() {
  float density = cloudDensity(normalize(vLocal));
  if (density < 0.005) discard;
  vec3 n = normalize(vNormal);
  float sun = dot(n,uSun);
  float daylight = daylightAmount(sun);
  float diffuse = surfaceIllumination(sun);
  vec3 color = mix(vec3(0.009,0.017,0.035), vec3(0.68,0.81,1.0)*(0.18+diffuse*2.2),daylight);
  #ifdef MINERO
  color = mix(vec3(0.02,0.009,0.005),vec3(0.5,0.24,0.1)*(0.18+diffuse*1.5),daylight);
  #endif
  float rim = pow(1.0-max(dot(n,normalize(cameraPosition-vWorld)),0.0),4.0);
  color += airColor()*rim*daylight*uAtmosphere;
  gl_FragColor = vec4(color, density * 0.94);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const atmosphereFragment = shared + /* glsl */`
void main() {
  vec3 n = normalize(vNormal), viewDir = normalize(cameraPosition-vWorld);
  float grazing = pow(1.0-abs(dot(n,viewDir)), 5.0);
  float sunlight = smoothstep(-0.38,0.5,dot(n,uSun));
  gl_FragColor = vec4(airColor()*1.5, grazing*(0.09+sunlight*0.65)*uAtmosphere);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createAgroMaterials(textures: AgroTextures, kind: PlanetKind, sunDirection: THREE.Vector3) {
  const defines = { [kind.toUpperCase()]: 1 };
  const original = textures.surfaces.get('original')![0];
  const garden = textures.surfaces.get('alderaan')?.[0];
  const uniforms = {
    uSurface: { value: original }, uSurfaceMiddle: { value: original }, uSurfaceEnd: { value: original },
    uStudio: { value:false }, uSurfaceBlend: { value: 0 }, uThreeSurfaces: { value: false }, uGardenSources: { value: new THREE.Vector3() },
    uClouds: { value: textures.clouds }, uSettlements: { value: textures.settlements },
    uEmission: { value: textures.emission.low },
    uSeed: { value: new THREE.Vector4() }, uSun: { value: sunDirection },
    uCloudCrossDrift: { value:new THREE.Vector4(1,0,1,0) },
    uStormTurn: { value:new THREE.Vector2() },
    uBlueTint: { value:0 },
    ...Object.fromEntries(['uSea','uHue','uWarp','uIce','uCloudCover','uCloudPhase','uStormStrength','uPopulation','uCityIntensity','uAtmosphere','uAtmosphereHue','uSurfaceOn','uCloudsOn','uCitiesOn','uMineralContrast','uDustTint','uTwilight'].map(k => [k, { value: 0 }])),
  };
  const surface = new THREE.ShaderMaterial({ defines, uniforms, vertexShader, fragmentShader: surfaceFragment });
  const clouds = new THREE.ShaderMaterial({ defines, uniforms, vertexShader, fragmentShader: cloudFragment, transparent: true, depthWrite: false });
  const atmosphere = new THREE.ShaderMaterial({ defines, uniforms, vertexShader, fragmentShader: atmosphereFragment, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending });
  function update(p: AgroParameters, cloudTime: number, studioTexture?: THREE.Texture) {
    const maps = textures.surfaces.get(studioTexture ? 'original' : p.surfaceId)!;
    uniforms.uStudio.value = Boolean(studioTexture);
    const blend = studioTexture ? 0 : p.surfaceBlend ?? 0;
    const first = maps[0], last = maps[maps.length - 1];
    const mixing = blend > 0 && blend < 1;
    const base = studioTexture ?? (blend === 1 ? last : first);
    uniforms.uSurface.value = base;
    uniforms.uSurfaceEnd.value = mixing ? last : base;
    uniforms.uThreeSurfaces.value = mixing && maps.length === 3;
    uniforms.uSurfaceMiddle.value = uniforms.uThreeSurfaces.value ? maps[1] : base;
    uniforms.uSurfaceBlend.value = mixing ? blend : 0;
    uniforms.uGardenSources.value.set(Number(base === garden), Number(maps[1] === garden), Number(last === garden));
    uniforms.uEmission.value = textures.emission[p.emissionDensity];
    uniforms.uSeed.value.fromArray(seedOffsets(p.seed));
    const weather=weatherMotion(p.cloudPhase,cloudTime,p.seed);
    uniforms.uCloudCrossDrift.value.set(Math.cos(weather.crossX),Math.sin(weather.crossX),Math.cos(weather.crossZ),Math.sin(weather.crossZ));
    uniforms.uStormTurn.value.set(weather.stormLarge,weather.stormSmall);
    const values: Record<string, number> = {
      uSea:kind==='agro'?Math.max(agroWaterRange.min,Math.min(agroWaterRange.max,p.seaLevel)):p.seaLevel,
      uBlueTint:p.blueTint ?? 0, uHue:p.hue, uWarp:p.terrainWarp, uIce:clampPolarIce(kind,p.ice),
      uCloudCover:p.clouds, uCloudPhase:weather.longitude,
      uStormStrength:Math.max(0,Math.min(1,p.stormStrength??1)),
      // At the first lit slider step, match the former population 1 / intensity 3.06 render.
      uPopulation:Math.max(0, (p.population - 0.01) / 0.99),
      uCityIntensity:p.population > 0 && p.cityIntensity > 0 ? 3.06 + 1.5 * Math.max(0, p.cityIntensity - 0.01) : 0,
      uAtmosphere:p.atmosphereEnabled?Math.max(atmosphereStrengthRange.min,Math.min(atmosphereStrengthRange.max,p.atmosphere)):0, uAtmosphereHue:Math.min(p.atmosphereHue,maxAtmosphereHue[kind]),
      uSurfaceOn:Number(p.surfaceEnabled), uCloudsOn:Number(p.cloudsEnabled), uCitiesOn:Number(p.citiesEnabled),
      uMineralContrast:p.mineralContrast, uDustTint:p.dustTint,
      uTwilight:Math.max(0.01,p.twilight),
    };
    for (const [key,value] of Object.entries(values)) (uniforms as Record<string,{value:unknown}>)[key].value=value;
  }
  return { surface, clouds, atmosphere, update,
    dispose: () => {surface.dispose();clouds.dispose();atmosphere.dispose();} };
}
