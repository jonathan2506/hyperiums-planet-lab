import * as THREE from 'three';
import { studioSurfaceId, surfaceSeedOf } from '../surface/recipe';
import type { createStudioTextureCache } from '../surface/planetTexture';
import { createRenderLoop, MAX_FPS } from '../planet/renderLoop';
import { createAgroMaterials, type AgroTextures } from './materials';
import type { AgroParameters, PlanetKind } from './config';
import { MINERO_SCALE } from '../minero/config';
import { TECHNO_SCALE } from '../techno/config';
import { emissionMaps } from '../planet/emissionLibrary';
import { surfaceLibrary, surfaceSequence } from '../planet/surfaceLibrary';
import { createRings, createRingTexture } from './rings';
import { atmosphereRadius, framePlanet } from './camera';
import { createMoons } from './moons';
import { createFrameMonitor, estimateTextureBytes } from './performance';
import { captureStill, type StillCapture } from './stillFilters';

interface PlanetScene {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  sunDirection: THREE.Vector3;
  group: THREE.Group;
  materials: ReturnType<typeof createAgroMaterials>;
  rings: ReturnType<typeof createRings>;
  moons: ReturnType<typeof createMoons>;
}
interface View extends PlanetScene {
  globeZoom: number;
  element: HTMLElement;
  getParameters: () => AgroParameters;
  motion: { spin:number; cloudTime:number; moonTime:number };
}
export interface AgroDebug {
  surfaceId:string; cachedSurfaces:number;
  kind: PlanetKind; planetScale: number;
  frames: number; visibleViews: number; textures: number; geometries: number;
  drawCalls: number; paused: boolean; contextLost: boolean; shaderErrors: number;
}
declare global { interface Window { __agroDebug?: AgroDebug } }

export async function createAgroRenderer(kind: PlanetKind = 'agro', preloadStudio = false) {
  type StudioCache = Awaited<ReturnType<typeof createStudioTextureCache>>;
  let studio: StudioCache | undefined;
  let preparing: Promise<void> | undefined;
  async function prepareStudio() {
    if (!preparing) preparing = import('../surface/planetTexture').then(async module => {
      studio = await module.createStudioTextureCache(({agro:'Agro',minero:'Minero',techno:'Techno'} as const)[kind], anisotropy);
    }).catch(error => { preparing=undefined; throw error; });
    return preparing;
  }
  let anisotropy = 1;
  if (preloadStudio) await prepareStudio();
  const ownedTextures: THREE.Texture[] = [];
  const loader = new THREE.TextureLoader();
  const surfaces = surfaceLibrary[kind];
  const assetPaths = [
    ...surfaces.map(surface => surface.url), '/planets/agro/settlements.png',
    emissionMaps.low.url,
  ];
  if (kind !== 'minero') assetPaths.push('/planets/agro/cloud-weather.png');
  const loaded = await Promise.allSettled(assetPaths.map(async (path,index) => {
    const texture = await loader.loadAsync(path);
    ownedTextures.push(texture);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = index < surfaces.length ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    return texture;
  }));
  if (loaded.some(result => result.status === 'rejected')) {
    ownedTextures.forEach(texture => texture.dispose());
    throw new Error('The shared planet textures could not be loaded. Reload to try again.');
  }
  const images = loaded.map(result => (result as PromiseFulfilledResult<THREE.Texture>).value);
  const [settlements, low, clouds] = images.slice(surfaces.length);
  const surfaceMaps = new Map(surfaces.map((option, index) => [option.id, images[index]]));
  const sequences = new Map(surfaces.map(option => [
    option.id, surfaceSequence(kind, option.id).map(layer => surfaceMaps.get(layer.id)!),
  ]));
  const textures: AgroTextures = { surfaces: sequences, settlements, clouds: clouds ?? settlements, emission: { low } };
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); }
  catch { ownedTextures.forEach(texture => texture.dispose()); throw new Error('WebGL is unavailable. Enable hardware acceleration and reload.'); }
  renderer.domElement.className = 'agro-renderer';
  renderer.domElement.setAttribute('aria-hidden','true');
  renderer.setClearColor(0x000000,0);
  renderer.autoClear = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.info.autoReset = false;
  anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
  ownedTextures.forEach(texture => { texture.anisotropy = anisotropy; });
  const geometry = new THREE.SphereGeometry(1,64,48);
  const moonGeometry=new THREE.SphereGeometry(1,24,16);
  const ringGeometry=new THREE.RingGeometry(1,2,128,1);
  const ringTexture=createRingTexture();ownedTextures.push(ringTexture);
  const views: View[] = [];
  const motions = new Map<string,{spin:number;cloudTime:number;moonTime:number}>();
  const debug: AgroDebug = { kind, surfaceId:'original',cachedSurfaces:surfaces.length, planetScale:kind==='minero'?MINERO_SCALE:kind==='techno'?TECHNO_SCALE:1, frames:0, visibleViews:0, textures:0, geometries:0, drawCalls:0, paused:false, contextLost:false, shaderErrors:0 };
  renderer.debug.onShaderError = (gl,program,vertex,fragment) => {
    debug.shaderErrors++;
    console.error(`${kind} shader:`,gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment));
  };
  let disposed = false, paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const monitor = createFrameMonitor(() => performance.now());
  let width = 0, height = 0, dpr = 0;
  const inViewport = (r: DOMRect) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  let stillScene: PlanetScene | undefined;
  function createScene(): PlanetScene {
    const sunDirection = new THREE.Vector3();
    const materials=createAgroMaterials(textures,kind,sunDirection);
    const scene=new THREE.Scene(), group=new THREE.Group();
    group.scale.setScalar(debug.planetScale);
    const body=new THREE.Mesh(geometry,materials.surface);
    const cloud=new THREE.Mesh(geometry,materials.clouds); cloud.scale.setScalar(1.008); cloud.renderOrder=1;
    const air=new THREE.Mesh(geometry,materials.atmosphere); air.scale.setScalar(atmosphereRadius); air.renderOrder=2;
    group.add(body,cloud,air);
    const rings=createRings(ringGeometry,ringTexture,debug.planetScale,sunDirection);
    scene.add(group,rings.mesh);
    const moons=createMoons(moonGeometry,debug.planetScale,sunDirection);scene.add(moons.group);
    const camera=new THREE.OrthographicCamera(-1.2,1.2,1.2,-1.2,0.01,20);
    return {scene,camera,sunDirection,group,materials,rings,moons};
  }
  function prepareView(view: PlanetScene, p: AgroParameters, aspect: number, spin: number, cloudTime: number, moonTime=0, compact=false) {
    view.group.rotation.y=p.longitude+spin;
    view.materials.update(p,cloudTime,p.surfaceId === studioSurfaceId ? studio!.get(p.studioRecipe!,surfaceSeedOf(p),compact) : undefined);
    view.rings.update(p);
    view.moons.update(p,moonTime);
    view.group.children[1].visible=p.cloudsEnabled && p.clouds>0;
    view.group.children[2].visible=p.atmosphereEnabled && p.atmosphere>0;
    framePlanet(view.camera,p,aspect,view.moons.framing(aspect));
  }
  function applyPlanetSun(view: PlanetScene, sunAngle: number) {
    const angle = THREE.MathUtils.degToRad(sunAngle);
    view.sunDirection.set(-Math.sin(angle), 0.24, Math.cos(angle)).normalize().applyQuaternion(view.camera.quaternion);
  }
  function sync() {
    if (disposed) return;
    const visible = views.filter(view => inViewport(view.element.getBoundingClientRect()));
    const moving = visible.some(view => { const p=view.getParameters(); return p.moonsEnabled || p.rotationSpeed!==0 || (p.cloudsEnabled && p.cloudSpeed!==0 && p.clouds>0); });
    debug.paused=paused;
    monitor.setActivity(debug.contextLost ? 'context lost' : document.hidden ? 'hidden' : visible.length === 0 ? 'offscreen' : paused ? 'paused' : moving ? 'animating' : 'idle');
    // An invalidated offscreen frame must clear the fixed canvas once, then idle.
    loop.update({visible:!document.hidden && !debug.contextLost && views.length>0, animated:!paused && moving});
  }
  function draw(seconds: number) {
    const started = performance.now();
    const nextDpr=Math.min(window.devicePixelRatio||1,1.5);
    if (width!==window.innerWidth || height!==window.innerHeight || nextDpr!==dpr) {
      width=window.innerWidth; height=window.innerHeight; dpr=nextDpr;
      renderer.setPixelRatio(dpr); renderer.setSize(width,height,false);
    }
    renderer.info.reset();
    renderer.setScissorTest(false); renderer.setViewport(0,0,width,height); renderer.clear(true,true,true);
    renderer.setScissorTest(true);
    let count=0;
    const advanced=new Set<View['motion']>();
    for (const view of views) {
      const rect=view.element.getBoundingClientRect();
      if (!inViewport(rect)) continue;
      const p=view.getParameters();
      if (!paused && !advanced.has(view.motion)) {
        view.motion.spin += Math.min(seconds,0.1)*p.rotationSpeed*0.12;
        view.motion.cloudTime += Math.min(seconds,0.1)*p.cloudSpeed*0.012;
        if(p.moonsEnabled)view.motion.moonTime += Math.min(seconds,0.1);
        advanced.add(view.motion);
      }
      view.camera.zoom = p.ringsEnabled || p.moonsEnabled ? 1 : view.globeZoom;
      prepareView(view,p,rect.width/rect.height,view.motion.spin,view.motion.cloudTime,view.motion.moonTime,view.element.classList.contains('variation-slot'));
      applyPlanetSun(view, p.sunAngle);
      const left=Math.max(0,rect.left), bottom=Math.max(0,height-rect.bottom);
      const right=Math.min(width,rect.right), top=Math.min(height,height-rect.top);
      renderer.setViewport(rect.left,height-rect.bottom,rect.width,rect.height);
      renderer.setScissor(left,bottom,right-left,top-bottom);
      renderer.clearDepth(); renderer.render(view.scene,view.camera); count++;
    }
    debug.frames++; debug.visibleViews=count;
    debug.textures=renderer.info.memory.textures; debug.geometries=renderer.info.memory.geometries;
    debug.drawCalls=renderer.info.render.calls;
    debug.surfaceId=views[0]?.getParameters().surfaceId??'original';
    monitor.record(started, performance.now());
  }
  const loop=createRenderLoop({ now:()=>performance.now(),requestFrame:callback=>requestAnimationFrame(callback),cancelFrame:id=>cancelAnimationFrame(id),render:draw });
  const invalidate=()=>{
    if (views.length && studio?.maps.size) {
      const keys = new Set<string>();
      for (const view of views) {
        const p = view.getParameters();
        if (p.surfaceId === studioSurfaceId && p.studioRecipe) keys.add(studio.keyFor(p.studioRecipe, surfaceSeedOf(p)));
      }
      studio.retain(keys);
    }
    sync();loop.invalidate();
  };
  const observer=new IntersectionObserver(invalidate);
  const resize=new ResizeObserver(invalidate);
  document.addEventListener('visibilitychange',invalidate);
  window.addEventListener('scroll',invalidate,{passive:true}); window.addEventListener('resize',invalidate);
  const contextLost=(event: Event)=>{event.preventDefault(); debug.contextLost=true; sync();};
  const contextRestored=()=>{debug.contextLost=false; invalidate();};
  renderer.domElement.addEventListener('webglcontextlost',contextLost);
  renderer.domElement.addEventListener('webglcontextrestored',contextRestored);
  return {
    prepareStudio,
    renderStills(p: AgroParameters, sizes: readonly {id:string;width:number;sourceWidth:number;sourceHeight:number;circular:boolean;uniform:boolean}[]) {
      if(disposed || debug.contextLost)throw new Error('The planet renderer is not ready.');
      const view=views[0] ?? (stillScene ??= createScene());
      const images:Record<string,StillCapture>={};
      const cache=new Map<string,StillCapture>();
      const zoom=view.camera.zoom;
      const liveExposure = renderer.toneMappingExposure;
      try {
        // Capture synchronously, immediately after render: no persistent drawing
        // buffer, extra WebGL contexts, animation callbacks or GPU readback target.
        renderer.setPixelRatio(1);
        renderer.setScissorTest(false);
        for(const size of sizes) {
          const {sourceWidth:w,sourceHeight:h,circular,uniform}=size;
          const usePlanetSun = size.id === 'map-panel' || size.id === 'controlled';
          const brightness = circular && [14, 28, 52].includes(size.width) ? 0.8 : 1;
          const key=`${w}:${h}:${circular}:${uniform}:${usePlanetSun}:${brightness}`;
          if(cache.has(key)){images[size.id]=cache.get(key)!;continue;}
          renderer.setSize(w,h,false);renderer.setViewport(0,0,w,h);
          view.camera.zoom=uniform?1/debug.planetScale:1;
          prepareView(view,p,w/h,0,0);
          renderer.toneMappingExposure = usePlanetSun ? liveExposure : liveExposure * 0.75;
          if (usePlanetSun) applyPlanetSun(view, p.sunAngle);
          else view.camera.getWorldDirection(view.sunDirection).negate();
          renderer.clear(true,true,true);renderer.render(view.scene,view.camera);
          const canvas = captureStill(renderer.domElement, circular, brightness);
          const capture = { canvas, url: canvas.toDataURL('image/png') };
          cache.set(key, capture);
          images[size.id] = capture;
        }
        return images;
      } finally {
        renderer.toneMappingExposure = liveExposure;
        view.camera.zoom=zoom;
        // Restore the on-screen canvas and live motion before the browser paints.
        if (views.length) { width=0;height=0;dpr=0;draw(0); }
      }
    },
    getPerformance() {
      const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
      const textureBytes = [...ownedTextures,...(studio?.maps.values() ?? [])].reduce((sum, texture) => {
        const image = texture.image as { width?: number; height?: number } | undefined;
        return sum + estimateTextureBytes(image?.width ?? 0, image?.height ?? 0, texture.generateMipmaps);
      }, 0);
      const geometryBytes = [geometry, ringGeometry, moonGeometry].reduce((sum, item) => sum +
        Object.values(item.attributes).reduce((bytes, attribute) => bytes + attribute.array.byteLength, 0) + (item.index?.array.byteLength ?? 0), 0);
      return {
        ...monitor.sample(), ...debug, targetFps: MAX_FPS,
        triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length ?? 0,
        totalViews: views.length, textureBytes, geometryBytes,
        heapBytes: memory && Number.isFinite(memory.usedJSHeapSize) ? memory.usedJSHeapSize : null,
        heapLimit: memory && Number.isFinite(memory.jsHeapSizeLimit) ? memory.jsHeapSizeLimit : null,
        bufferWidth: renderer.domElement.width, bufferHeight: renderer.domElement.height, pixelRatio: dpr,
      };
    },
    register(element: HTMLElement,getParameters:()=>AgroParameters,motionKey=String(views.length),globeZoom=1) {
      // Publish diagnostics only after React adopts this renderer. A cancelled
      // StrictMode load may finish later and must not replace the active owner.
      window.__agroDebug = debug;
      if (!views.length) document.body.appendChild(renderer.domElement);
      const motion=motions.get(motionKey)??{spin:0,cloudTime:0,moonTime:0};motions.set(motionKey,motion);
      views.push({element,getParameters,...createScene(),motion,globeZoom});
      observer.observe(element);resize.observe(element); invalidate();
    },
    invalidate,
    setPaused(value: boolean) {paused=value;invalidate();},
    resetMotion() {for(const motion of motions.values()){motion.spin=0;motion.cloudTime=0;motion.moonTime=0;} invalidate();},
    dispose() {
      disposed=true;loop.dispose();observer.disconnect();resize.disconnect();
      document.removeEventListener('visibilitychange',invalidate);
      window.removeEventListener('scroll',invalidate);window.removeEventListener('resize',invalidate);
      renderer.domElement.removeEventListener('webglcontextlost',contextLost);
      renderer.domElement.removeEventListener('webglcontextrestored',contextRestored);
      const scenes: PlanetScene[] = stillScene ? [...views, stillScene] : views;
      scenes.forEach(view=>{view.materials.dispose();view.rings.dispose();view.moons.dispose();});geometry.dispose();ringGeometry.dispose();moonGeometry.dispose();ownedTextures.forEach(texture=>texture.dispose());
      studio?.clear();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
      if(window.__agroDebug===debug) delete window.__agroDebug;
    },
  };
}
