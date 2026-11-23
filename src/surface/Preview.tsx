import { useEffect, useMemo, useRef, useState } from 'react';
import { studioMapWidth } from './recipe';
import { sphereProjection, drawGlobe } from './globe';

const diameter = 456;
export function Preview({ texture, grayscale, setGrayscale }: {
  texture: ImageData; grayscale: boolean; setGrayscale: (value: boolean) => void;
}) {
  const [flat, setFlat] = useState(false);
  const [actualSize, setActualSize] = useState(false);
  const [angle, setAngle] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = stage.current;
    if (box && flat && actualSize) box.scrollTo((box.scrollWidth-box.clientWidth)/2,(box.scrollHeight-box.clientHeight)/2);
  }, [flat,actualSize]);
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const sphere = useMemo(() => sphereProjection(diameter, texture.width), [texture.width]);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    if (flat) { ctx.putImageData(texture, 0, 0); return; }
    drawGlobe(ctx, texture, sphere, angle);
  }, [flat, angle, texture, sphere]);
  return <section className="ss-card ss-preview">
    <div className="ss-bar"><h2>Surface preview</h2><div className="ss-segment" aria-label="Preview geometry">
      <button aria-pressed={!flat} onClick={() => setFlat(false)}>◉ &nbsp;Globe</button>
      <button aria-pressed={flat} onClick={() => setFlat(true)}>▱ &nbsp;Flat map</button>
    </div></div>
    <div ref={stage} className={'ss-stage' + (flat ? ' ss-flat' : '') + (flat && actualSize ? ' ss-actual' : '')}>
      <canvas ref={canvas} width={flat ? texture.width : diameter} height={flat ? texture.height : diameter}
        aria-label={flat ? 'Equirectangular surface map' : 'Surface globe. Use left and right arrows to rotate.'}
        tabIndex={flat ? undefined : 0}
        onKeyDown={e => { if (!flat && ['ArrowLeft','ArrowRight'].includes(e.key)) { e.preventDefault(); setAngle(a => a + (e.key === 'ArrowLeft' ? -10 : 10)); } }}
        onPointerDown={e => { if (flat) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, angle }; }}
        onPointerMove={e => { if (drag.current) setAngle(drag.current.angle - (e.clientX - drag.current.x) * 180 / e.currentTarget.clientWidth); }}
        onLostPointerCapture={() => { drag.current = null; }} />
    </div>
    <div className="ss-preview-foot"><div className="ss-segment" aria-label="Preview channel">
      <button aria-pressed={!grayscale} onClick={() => setGrayscale(false)}>Color</button>
      <button aria-pressed={grayscale} onClick={() => setGrayscale(true)}>Grayscale</button>
    </div>{flat && <button aria-pressed={actualSize} onClick={() => setActualSize(!actualSize)}>Actual pixels</button>}
    <span>{flat ? `${texture.width} × ${texture.height} px` : '↔  Drag to rotate'}</span></div>
  </section>;
}

export function MaskThumbnail({ mask, inverted }: { mask: Uint8Array; inverted?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const side = 44, image = ctx.createImageData(side, side);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const row = Math.floor(studioMapWidth*(1/8+y/256));
      const col = Math.floor(studioMapWidth*(3/8+x/256));
      const p = 4*(y*side+x), gray = mask[row*studioMapWidth+col];
      image.data[p] = image.data[p+1] = image.data[p+2] = inverted ? 255-gray : gray;
      image.data[p+3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [mask,inverted]);
  return <canvas ref={canvas} width="44" height="44" aria-hidden="true"/>;
}
