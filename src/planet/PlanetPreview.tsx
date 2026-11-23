import { useEffect, useRef, useState } from 'react';
import { presets, rotationForElapsed, type PreviewSize } from './config';
import { createRenderLoop } from './renderLoop';
import { createPlanetScene } from './scene';
import { selectSprite, type PlanetType } from './sprites';
import { createPlanetTextureCanvas } from './texture';

export interface PlanetPreviewProps {
  type: PlanetType;
  planetId?: string;
  planetName?: string;
  level?: number;
  planetSize?: number;
  size?: PreviewSize;
  pauseWhenHidden?: boolean;
  embedded?: boolean;
  paused?: boolean;
  rotationScale?: number;
  planet3dRotationEnabled?: boolean;
  atmosphereOpacity?: number;
  atmosphereRadius?: number;
  cameraZ?: number;
  showStars?: boolean;
  onReady?: () => void;
}

export function PlanetPreview({ type, planetId, planetName, level = 1, planetSize = 4, size = 'md', pauseWhenHidden = true, embedded = false, paused = false, rotationScale = 1, planet3dRotationEnabled = true, atmosphereOpacity = 0.13, atmosphereRadius = 1.33, cameraZ = 3.35, showStars = true, onReady }: PlanetPreviewProps) {
  const host = useRef<HTMLDivElement>(null);
  const synchronize = useRef<() => void>(() => {});
  const current = useRef({ paused, rotationScale, planet3dRotationEnabled, onReady });
  current.current = { paused, rotationScale, planet3dRotationEnabled, onReady };
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const seed = planetId || planetName || type;
  const preset = presets[size];

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let cancelled = false, visible = true;
    let loop: ReturnType<typeof createRenderLoop> | undefined;
    let view: ReturnType<typeof createPlanetScene> | undefined;
    let resize: ResizeObserver | undefined, intersection: IntersectionObserver | undefined;
    const sync = () => loop?.update({
      visible: !document.hidden && (!pauseWhenHidden || visible),
      animated: !current.current.paused && current.current.planet3dRotationEnabled && current.current.rotationScale !== 0,
    });
    synchronize.current = sync;
    const cleanup = () => {
      loop?.dispose(); resize?.disconnect(); intersection?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      if (synchronize.current === sync) synchronize.current = () => {};
      if (view) { view.renderer.domElement.remove(); view.dispose(); view = undefined; }
    };
    setStatus('loading'); setError('');
    void (async () => {
      try {
        const texture = await createPlanetTextureCanvas(selectSprite(type, seed, level), seed);
        if (cancelled) return;
        view = createPlanetScene(texture, { type, width: element.clientWidth || 320, height: element.clientHeight || preset.height || 144, size, planetSize, atmosphereOpacity, atmosphereRadius, cameraZ, showStars });
        element.appendChild(view.renderer.domElement);
        loop = createRenderLoop({
          now: () => performance.now(),
          requestFrame: callback => requestAnimationFrame(callback),
          cancelFrame: id => cancelAnimationFrame(id),
          render: seconds => {
            if (!view) return;
            view.planet.rotation.y += rotationForElapsed(seconds, view.scale, current.current.rotationScale);
            view.render();
          },
        });
        const bounds = element.getBoundingClientRect();
        visible = bounds.width > 0 && bounds.height > 0 && bounds.bottom > 0 && bounds.top < window.innerHeight && bounds.right > 0 && bounds.left < window.innerWidth;
        let width = element.clientWidth, height = element.clientHeight;
        resize = new ResizeObserver(() => {
          const w = element.clientWidth, h = element.clientHeight;
          if (!w || !h || (w === width && h === height)) return;
          width = w; height = h;
          view?.resize(w, h); loop?.invalidate();
        });
        resize.observe(element);
        if (pauseWhenHidden && typeof IntersectionObserver !== 'undefined') {
          intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0.05 });
          intersection.observe(element);
        }
        document.addEventListener('visibilitychange', sync);
        sync();
        setStatus('ready'); current.current.onReady?.();
      } catch (cause) {
        cleanup();
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to initialize the 3D preview.');
          setStatus('error');
        }
      }
    })();
    return () => { cancelled = true; cleanup(); };
  }, [type, seed, level, planetSize, size, preset, pauseWhenHidden, atmosphereOpacity, atmosphereRadius, cameraZ, showStars]);

  useEffect(() => { synchronize.current(); }, [paused, planet3dRotationEnabled, rotationScale]);

  return <div className={`planet-preview${embedded ? ' planet-preview--embedded' : ''}`} style={{ width: embedded ? '100%' : preset.width ?? '100%', height: embedded ? '100%' : preset.height ?? '100%' }} role="img" aria-label={`${planetName || type} rotating planet preview`} aria-busy={status === 'loading'}>
    {status === 'loading' && <div className="preview-message" role="status"><span className="spinner" /><span className="sr-only">Loading planet…</span></div>}
    {status === 'error' && <div className="preview-message preview-error" role="alert">{error}</div>}
    <div className="planet-canvas" ref={host} />
  </div>;
}
