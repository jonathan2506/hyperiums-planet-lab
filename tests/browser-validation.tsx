// Development-only verification page; not part of the production build entry.
import React, { useEffect, useRef, useState } from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import spritesSource from '../docs/reference/sprites.txt?raw';
import textureSource from '../docs/reference/texture.txt?raw';
import viewerSource from '../docs/reference/viewer.txt?raw';
import scaleSource from '../docs/reference/scale.txt?raw';
import { createPlanetTextureCanvas } from '../src/planet/texture';
import { createPlanetScene } from '../src/planet/scene';
import { PlanetPreview, type PlanetPreviewProps } from '../src/planet/PlanetPreview';
import { selectSprite } from '../src/planet/sprites';
import { samples } from '../src/samples';
import '../src/style.css';
import './validation.css';

type Captured = { renderer: THREE.WebGLRenderer; pixels: Uint8Array };
const captured: Captured[] = [];
function pixels(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext();
  const data = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
  gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
  return data;
}
class ReferenceRenderer extends THREE.WebGLRenderer {
  constructor(options?: THREE.WebGLRendererParameters) {
    super(options);
    const render = this.render.bind(this);
    let recorded = false;
    this.render = (scene, camera) => {
      render(scene, camera);
      if (!recorded) { captured.push({ renderer: this, pixels: pixels(this) }); recorded = true; }
    };
  }
}
// Minimal adapter for the captured modules' webpack export/import conventions.
const modules = new Map<number, Record<string, any>>([
  [95155, jsxRuntime], [12115, React], [33786, { fY: {} }], [77949, {}],
  [56374, { WI: 0.002, K_: () => true }],
  [92001, { PD: new Function(`return (${scaleSource})`)() }],
  [87548, { ...THREE, WebGLRenderer: ReferenceRenderer }],
]);
const requireReference = Object.assign((id: number) => modules.get(id), {
  r: () => {},
  d: (exports: object, definitions: Record<string, () => unknown>) => {
    for (const [key, get] of Object.entries(definitions)) Object.defineProperty(exports, key, { get });
  },
  e: () => Promise.resolve(),
});
for (const [id, source] of [[18652, spritesSource], [23320, textureSource], [86518, viewerSource]] as const) {
  const exports = {};
  new Function('module', 'exports', 'require', `return (${source})(module, exports, require);`)({}, exports, requireReference);
  modules.set(id, exports);
}
const ReferenceViewer = modules.get(86518)!.default as React.ComponentType<PlanetPreviewProps>;
const originalTextures = modules.get(23320)!;

function same(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function Comparison({ sample }: { sample: typeof samples[number] }) {
  const host = useRef<HTMLDivElement>(null);
  const localHost = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState('Waiting for reference…');
  const dispose = useRef<() => void>(() => {});
  useEffect(() => () => dispose.current(), []);
  async function compare() {
    try {
      const referenceCanvas = host.current!.querySelector('canvas');
      const reference = captured.find(entry => entry.renderer.domElement === referenceCanvas)!;
      const url = selectSprite(sample.type, sample.seed, sample.level);
      const [original, adapted] = await Promise.all([
        originalTextures.createPlanetTextureCanvas(url, sample.seed) as Promise<HTMLCanvasElement>,
        createPlanetTextureCanvas(url, sample.seed),
      ]);
      const expected = original.getContext('2d')!.getImageData(0, 0, 512, 256).data;
      const actual = adapted.getContext('2d')!.getImageData(0, 0, 512, 256).data;
      const size = reference.renderer.getSize(new THREE.Vector2());
      const local = createPlanetScene(adapted, { type: sample.type, width: size.x, height: size.y, size: 'lg', planetSize: sample.planetSize, atmosphereOpacity: 0.13, atmosphereRadius: 1.33, cameraZ: 3.35, showStars: false });
      localHost.current!.appendChild(local.renderer.domElement);
      dispose.current = () => { local.renderer.domElement.remove(); local.dispose(); };
      // Compare surface rendering at the original camera pose. Production
      // framing deliberately differs now so that the full planet fits.
      local.camera.position.set(0, 0.12, 3.35);
      local.render();
      const rendered = pixels(local.renderer);
      const textureMatch = same(expected, actual), renderMatch = same(reference.pixels, rendered);
      setResult(`${textureMatch && renderMatch ? 'PASS' : 'FAIL'} · ${sample.name}: texture bytes ${textureMatch ? 'identical' : 'DIFFER'}; rendered pixels ${renderMatch ? 'identical' : 'DIFFER'} (${reference.renderer.domElement.width} × ${reference.renderer.domElement.height})`);
    } catch (error) { setResult(`FAIL · ${sample.name}: ${String(error)}`); }
  }
  return <section><h2>{sample.name}</h2><p className="result">{result}</p><div className="comparison">
    <div><p>Original module</p><div className="reference-view" ref={host}><ReferenceViewer type={sample.type} planetId={sample.seed} level={sample.level} planetSize={sample.planetSize} size="lg" paused showStars={false} onReady={() => { void compare(); }} /></div></div>
    <div><p>Adapted scene (original camera for comparison)</p><div className="adapted-view planet-preview"><div className="planet-canvas" ref={localHost} /></div></div>
  </div></section>;
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const nextFrames = (count: number): Promise<void> => new Promise(resolve => {
  const tick = () => { if (--count <= 0) resolve(); else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
// Instrument scheduling/observer ownership only on this dedicated QA page.
const activeFrames = new Set<number>();
const observed = new Set<Element>();
const nativeRAF = window.requestAnimationFrame.bind(window), nativeCancel = window.cancelAnimationFrame.bind(window);
window.requestAnimationFrame = callback => {
  const id = nativeRAF(time => { activeFrames.delete(id); callback(time); }); activeFrames.add(id); return id;
};
window.cancelAnimationFrame = id => { activeFrames.delete(id); nativeCancel(id); };
const NativeResizeObserver = window.ResizeObserver;
window.ResizeObserver = class extends NativeResizeObserver {
  private elements = new Set<Element>();
  override observe(element: Element, options?: ResizeObserverOptions) { this.elements.add(element); observed.add(element); super.observe(element, options); }
  override disconnect() { this.elements.forEach(element => observed.delete(element)); this.elements.clear(); super.disconnect(); }
};
let referenceRenderCalls = 0;
let lifecyclePixels: Uint8Array | undefined;
// Separate lifecycle tests below use native WebGL draw calls to measure visible rendering.
const nativeDrawElements = WebGL2RenderingContext.prototype.drawElements;
WebGL2RenderingContext.prototype.drawElements = function (...args: Parameters<typeof nativeDrawElements>) {
  const result = nativeDrawElements.apply(this, args);
  if ((this.canvas as HTMLCanvasElement).closest?.('.lifecycle-host')) {
    referenceRenderCalls++;
    lifecyclePixels = new Uint8Array(this.drawingBufferWidth * this.drawingBufferHeight * 4);
    this.readPixels(0, 0, this.drawingBufferWidth, this.drawingBufferHeight, this.RGBA, this.UNSIGNED_BYTE, lifecyclePixels);
  }
  return result;
};

function LifecycleChecks() {
  const [mounted, setMounted] = useState(false);
  const [paused, setPaused] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [width, setWidth] = useState(478.4);
  const [message, setMessage] = useState('Not run');
  const [running, setRunning] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const ready = useRef(false);
  async function run() {
    setRunning(true); setMessage('Running…');
    const checks: string[] = [];
    try {
      const baselineRAF = activeFrames.size, baselineObservers = observed.size;
      ready.current = false; setPaused(true); setMounted(true);
      for (let i = 0; !ready.current && i < 100; i++) await wait(50);
      if (!ready.current) throw new Error('Initialization timed out');
      await wait(100);
      const a = lifecyclePixels!, pausedDraws = referenceRenderCalls;
      await wait(200);
      if (!a?.some(value => value !== 0) || referenceRenderCalls !== pausedDraws || activeFrames.size !== baselineRAF) throw new Error('Paused renderer is blank or still doing work');
      checks.push('paused: zero draws/callbacks');
      setPaused(false); await wait(150);
      const start = performance.now(), drawStart = referenceRenderCalls;
      await wait(1500);
      const fps = ((referenceRenderCalls - drawStart) / 2) / ((performance.now() - start) / 1000);
      if (fps > 31 || fps < 1) throw new Error(`Unexpected rendering rate: ${fps.toFixed(1)} FPS`);
      if (same(a, lifecyclePixels!)) throw new Error('Rotation did not resume');
      checks.push(`resume: ${fps.toFixed(1)} FPS`);
      setPaused(true); await wait(100);
      const beforeResize = referenceRenderCalls;
      setWidth(320); await wait(150);
      const resizedCanvas = host.current!.querySelector('canvas')!;
      if (resizedCanvas.style.width !== `${resizedCanvas.parentElement!.clientWidth}px` || host.current!.clientWidth !== 320) throw new Error('Resize did not update canvas');
      if (referenceRenderCalls !== beforeResize + 2 || activeFrames.size !== baselineRAF) throw new Error('Paused resize must render once only');
      checks.push('paused resize: one frame');
      setPaused(false); await wait(100);
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      const documentHiddenDraws = referenceRenderCalls;
      await wait(200);
      if (referenceRenderCalls !== documentHiddenDraws || activeFrames.size !== baselineRAF) throw new Error('Hidden document still doing work');
      Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      await wait(100);
      checks.push('document visibility handler');
      setHidden(true); await wait(200); const draws = referenceRenderCalls; await nextFrames(8);
      if (referenceRenderCalls !== draws || activeFrames.size !== baselineRAF) throw new Error('Offscreen rendering/scheduling continued');
      checks.push('offscreen suppression');
      setHidden(false); await wait(150); const resumed = referenceRenderCalls; await nextFrames(8);
      if (referenceRenderCalls === resumed) throw new Error('Rendering did not resume on visibility');
      checks.push('visibility resume');
      setMounted(false); await wait(100);
      if (host.current!.querySelector('canvas') || observed.size !== baselineObservers || activeFrames.size !== baselineRAF) throw new Error(`Cleanup mismatch: RAF ${activeFrames.size}/${baselineRAF}, observers ${observed.size}/${baselineObservers}`);
      checks.push('unmount cleanup');
      ready.current = false; setMounted(true);
      for (let i = 0; !ready.current && i < 100; i++) await wait(50);
      if (!ready.current || host.current!.querySelectorAll('canvas').length !== 1) throw new Error('Remount failed');
      checks.push('remount');
      setMounted(false); await wait(100);
      setMessage(`PASS · ${checks.join(', ')}`);
    } catch (error) { setMessage(`FAIL · ${String(error)}; passed: ${checks.join(', ')}`); }
    finally { Reflect.deleteProperty(document, 'hidden'); document.dispatchEvent(new Event('visibilitychange')); setMounted(false); setHidden(false); setWidth(478.4); setRunning(false); }
  }
  return <section><h2>Component lifecycle</h2><button disabled={running} onClick={() => { void run(); }}>Run lifecycle checks</button><p className="result">{message}</p><div className="lifecycle-host" ref={host} style={{ width, position: hidden ? 'fixed' : 'relative', left: hidden ? '-10000px' : undefined }}>
    {mounted && <PlanetPreview type="agro" planetId="baseline-agro" size="lg" showStars={false} paused={paused} onReady={() => { ready.current = true; }} />}
  </div></section>;
}
function Validation() {
  return <main className="qa"><h1>Original / adapted validation</h1><p>Fixed angle, identical samples, no stars. This page is development-only.</p><LifecycleChecks />{samples.map(sample => <Comparison sample={sample} key={sample.type} />)}</main>;
}
createRoot(document.getElementById('root')!).render(<Validation />);
