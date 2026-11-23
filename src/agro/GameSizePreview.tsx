import { useEffect, useState, type RefObject } from 'react';
import { defaultStillFilters, filterStill, type StillCapture, type StillFilters } from './stillFilters';
import type { createAgroRenderer } from './renderer';
import type { AgroParameters, PlanetKind } from './config';
import inventory from '../../public/game-image-inventory.json';

type Engine = Awaited<ReturnType<typeof createAgroRenderer>>;
const icons=inventory.items.filter(item=>!item.animated);
const frames=inventory.items.filter(item=>item.animated);

type Captures = Record<string, StillCapture>;
type FilterResult = {
  captures: Captures;
  settings: StillFilters;
  frameId: string;
  urls: Record<string, string>;
  error?: string;
};
const filterControls = [
  { key: 'contrast', label: 'Contrast', min: -100 },
  { key: 'sharpness', label: 'Sharpness', min: 0 },
] as const;

export function GameSizePreview({engine,parameters,kind,ready}: {
  engine:RefObject<Engine|null>;parameters:AgroParameters;kind:PlanetKind;ready:boolean;
}) {
  const [captures, setCaptures] = useState<Captures | null>(null);
  const [capturePending, setCapturePending] = useState(true);
  const [captureError, setCaptureError] = useState('');
  const [version, setVersion] = useState<'original' | 'filtered'>('original');
  const [settings, setSettings] = useState(defaultStillFilters);
  const [result, setResult] = useState<FilterResult | null>(null);
  const [revision,setRevision]=useState(0);
  const [frameId,setFrameId]=useState(frames[0].id);
  const frame=frames.find(item=>item.id===frameId)!;
  useEffect(()=>{
    setCapturePending(true);setCaptureError('');
    if(!ready)return;
    // Coalesce slider changes; PNGs never subscribe to the animation clock.
    const timer=window.setTimeout(()=>{
      try {
        if(!engine.current)throw new Error('The planet renderer is not ready.');
        setCaptures(engine.current.renderStills(parameters,inventory.items));
        setResult(null);
        setCapturePending(false);
      } catch(cause) {
        setCaptures(null);setResult(null);setCapturePending(false);
        setCaptureError(cause instanceof Error?cause.message:'Could not generate planet stills.');
      }
    },180);
    return ()=>window.clearTimeout(timer);
  },[engine,parameters,ready,revision]);
  const currentResult = result?.captures === captures && result.settings === settings && result.frameId === frameId;
  useEffect(() => {
    if (version === 'original' || !captures || capturePending || currentResult) return;
    const timer = window.setTimeout(() => {
      const urls: Record<string, string> = {};
      try {
        const cache = new Map<StillCapture, string>();
        for (const item of [...icons, frame]) {
          const capture = captures[item.id];
          const url = cache.get(capture) ?? filterStill(capture, settings);
          cache.set(capture, url);
          urls[item.id] = url;
        }
        setResult({ captures, settings, frameId, urls });
      } catch (cause) {
        setResult({ captures, settings, frameId, urls: {},
          error: cause instanceof Error ? cause.message : 'Could not filter planet stills.' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [version, captures, capturePending, currentResult, settings, frame, frameId]);

  const filtered = version === 'filtered';
  const error = captureError || (filtered && currentResult ? result?.error : '');
  const pending = capturePending || (filtered && !currentResult && !error);
  function changeFilter(key: keyof StillFilters, value: number) {
    setSettings(previous => ({ ...previous, [key]: value }));
    setVersion('filtered');
  }
  function imageUrl(id: string) {
    if (!captures || captureError) return undefined;
    return filtered ? result?.urls[id] : captures[id]?.url;
  }
  const download = (id: string) => `${kind}-${parameters.seed}-${id}${filtered ? '-filtered' : ''}.png`;
  function picture(item:typeof inventory.items[number]) {
    const src = imageUrl(item.id);
    return src
      ? <img src={src} width={item.width} height={item.height}
          alt={`${kind} planet at ${item.width} by ${item.height} CSS pixels for ${item.label}`}
          className={item.circular?'game-still circular':'game-still'} />
      : <span className="still-placeholder" style={{width:item.width,height:item.height}} aria-hidden="true"/>;
  }
  return <section className="game-size-panel panel" id="game-sizes" aria-labelledby="game-size-heading" aria-busy={pending}>
    <div className="game-size-heading">
      <div><p className="eyebrow">IN-GAME SIZES · STILL IMAGES</p><h2 id="game-size-heading">Every pixel counts.</h2></div>
      <a href="/game-image-inventory.json" download="hyperiums-planet-image-inventory.json">Download inventory ↓</a>
    </div>
    <p className="game-size-note">The 350 × 143 map view and 80 px icon use the live planet’s sunlight. Other stills are front-lit. PNG downloads use the selected version.</p>
    <div className="still-filter-panel">
      <div className="still-version" role="group" aria-label="Still image version">
        <button type="button" aria-pressed={!filtered} onClick={() => setVersion('original')}>Original</button>
        <button type="button" aria-pressed={filtered} onClick={() => setVersion('filtered')}>Filtered</button>
      </div>
      <div className="still-filter-sliders">
        {filterControls.map(({ key, label, min }) => (
          <label className="slider-label" htmlFor={`still-${key}`} key={key}>
            <span>{label}<output htmlFor={`still-${key}`}>{settings[key] > 0 && min < 0 ? '+' : ''}{settings[key]}%</output></span>
            <input id={`still-${key}`} type="range" min={min} max={100} value={settings[key]}
              aria-label={`Still ${label.toLowerCase()}`} aria-valuetext={`${settings[key]} percent`}
              onChange={event => changeFilter(key, Number(event.target.value))} />
          </label>
        ))}
      </div>
    </div>
    <p className="still-status" role="status">{error ? 'Stills unavailable.' : pending ? 'Updating stills…' : filtered ? 'Showing filtered stills' : 'Showing original stills'}</p>
    {error && <p role="alert">{error} <button className="text-button" onClick={() => captureError ? setRevision(v => v + 1) : setResult(null)}>Retry</button></p>}
    <div className={`game-icon-grid ${pending?'stills-pending':''}`}>
      {icons.map(item=><figure key={item.id} className="game-icon-card" data-game-size={item.id}>
        <div className="game-icon-stage">{picture(item)}</div>
        <figcaption><strong>{item.width} × {item.height} px</strong><span>{item.label}</span><small>Static in game · {item.evidence==='measured'?'Measured':'Source-verified'}</small></figcaption>
        <p className="still-source-size">PNG {item.sourceWidth} × {item.sourceHeight}{item.uniform?' · uniform size':''}</p>
        {imageUrl(item.id)&&!pending&&<a href={imageUrl(item.id)} download={download(item.id)} aria-label={`Download ${item.label} PNG`}>PNG ↓</a>}
      </figure>)}
    </div>
    <div className="game-frame-controls">
      <label htmlFor="game-frame">Larger game view</label>
      <select id="game-frame" value={frameId} onChange={e=>setFrameId(e.target.value)}>
        {frames.map(item=><option value={item.id} key={item.id}>{item.label} · {item.width} × {item.height}</option>)}
      </select>
    </div>
    <figure className={`game-frame-card ${pending?'stills-pending':''}`} data-game-size={frame.id}>
      <div className="game-frame-scroll" tabIndex={0} role="region" aria-label="Actual-size planet still; scroll horizontally on narrow screens">
        <div className="game-frame-stage">{picture(frame)}</div>
      </div>
      <figcaption><strong>{frame.width} × {frame.height} px</strong><span>Animated in game · still snapshot here</span></figcaption>
      <p className="game-size-note">{frame.note}</p>
      {imageUrl(frame.id)&&!pending&&<a href={imageUrl(frame.id)} download={download(frame.id)}>Download {frame.sourceWidth} × {frame.sourceHeight} PNG ↓</a>}
    </figure>
    <details className="game-inventory-details">
      <summary>Full page inventory & measurement notes</summary>
      <p className="game-size-note">Planet orientation and Weather position set the still pose.</p>
      <p className="game-size-note">Measurements are in CSS pixels, independent of screen density. Small PNGs use the game’s max(2 × size, 80) sampling and circular crop. The My planets menu uses a uniform globe size. Larger widths vary with layout; narrow screens scroll this preview instead of shrinking it.</p>
      <p className="game-size-note">These are the lab’s new materials and fitted camera. They preview the proposed artwork at game sizes; the live game still uses its original renderer. Rings can be clipped by the game’s circular avatar mask.</p>
      <ul>{inventory.items.map(item=><li key={item.id}><strong>{item.label} · {item.width} × {item.height} · {item.animated?'Animated':'Static'}</strong><span>{item.note}</span><a href={inventory.sources[item.source as keyof typeof inventory.sources].url} target="_blank" rel="noreferrer">Renderer source ↗</a></li>)}</ul>
      <p className="game-size-note">The inspected Military, Management and Development companion menus added no planet artwork. Galaxy/fleet map nodes are diagram circles. Known coordinates, foreign stations and active fleet movement states were empty; their sizes were checked in public source. Production, race and unit icons are separate artwork. “Static planets” disables WebGL rotation.</p>
    </details>
  </section>;
}
