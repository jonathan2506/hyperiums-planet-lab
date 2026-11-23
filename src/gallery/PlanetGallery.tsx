import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject, type FormEvent } from 'react';
import inventory from '../../public/game-image-inventory.json';
import { createAgroRenderer } from '../agro/renderer';
import { galleryGlobeZoom } from '../agro/camera';
import { decodePlanetSpec, encodePlanetSpec, type GeneratorVersion } from '../planet/spec';
import { codeFromGeneratedDna, generatedDna } from '../planet/dna';
import { findSurface } from '../planet/surfaceLibrary';
import { studioSurfaceId } from '../surface/recipe';
import { familyNames, generateBatch } from './generate';
import './gallery.css';

type World = ReturnType<typeof decodePlanetSpec> & { code: string; dna: string };
type GameSize = typeof inventory.items[number];
type Images = Record<string, string>;
type Capture = { images: Images } | { error: string };
const stripSizes = inventory.items.filter(item => [14, 28, 52, 80].includes(item.width));
const desktopDetail = inventory.items.find(item => item.id === 'planet-detail')!;
const mobileDetail = inventory.items.find(item => item.id === 'planet-mobile')!;
const frameSizes = inventory.items.filter(item => item.animated);
const iconSizes = inventory.items.filter(item => !item.animated);

function worldFromCode(code: string): World {
  const world = decodePlanetSpec(code);
  const dna = generatedDna(world.kind, world.ancestorSeed ?? Math.round(world.parameters.seed), world.generatorVersion ?? 1);
  return { ...world, dna, code: encodePlanetSpec(world.kind, world.parameters, world.ancestorSeed, world.generatorVersion) };
}
function newBatchSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
function batch(seed: number, version: GeneratorVersion = 2) {
  const query = new URLSearchParams({ view: 'gallery', batch: String(seed) });
  if (version === 2) query.set('gen', '2');
  return { worlds: generateBatch(seed, version).map(worldFromCode), query };
}
function restored(input: string) {
  const fullCode = input.trimStart().startsWith('[');
  const world = worldFromCode(fullCode ? input : codeFromGeneratedDna(input));
  const query = new URLSearchParams({ view: 'gallery' });
  if (fullCode) query.set('spec', world.code);
  else query.set('dna', world.dna);
  return { worlds: [world], query };
}
function initialPage() {
  const query = new URLSearchParams(location.search);
  const code = query.get('dna') ?? query.get('spec');
  if (code !== null) {
    try { return { ...restored(code), error: '' }; }
    catch (cause) { return { worlds: [], query, error: errorMessage(cause) }; }
  }
  const seed = query.get('batch');
  const page = seed && /^\d{1,10}$/.test(seed) ? batch(Number(seed), query.get('gen') === '2' ? 2 : 1) : batch(newBatchSeed());
  return { ...page, error: '' };
}
function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Unable to display this planet.';
}

type Renderer = Awaited<ReturnType<typeof createAgroRenderer>>;
function captureWorld(renderer: Renderer, world: World): Capture {
  try {
    const stills = renderer.renderStills(world.parameters, inventory.items);
    return { images: Object.fromEntries(Object.entries(stills).map(([id, still]) => [id, still.url])) };
  } catch (cause) { return { error: errorMessage(cause) }; }
}

function usePlanetPreviews(worlds: World[], attempt: number, grid: RefObject<HTMLDivElement | null>, paused: boolean) {
  const engines = useRef(new Set<Renderer>());
  const pauseRef = useRef(paused);
  useEffect(() => {
    pauseRef.current = paused;
    engines.current.forEach(renderer => renderer.setPaused(paused));
  }, [paused]);
  const [captures, setCaptures] = useState<Record<string, Capture>>({});
  useEffect(() => {
    let cancelled = false;
    const owned = engines.current;
    const slots = grid.current?.querySelectorAll<HTMLElement>('[data-live-world]');
    setCaptures({});
    async function captureBatch() {
      // Each family shares one renderer between its live planets and PNG captures.
      for (const kind of new Set(worlds.map(world => world.kind))) {
        const group = worlds.filter(world => world.kind === kind);
        try {
          const renderer = await createAgroRenderer(kind, group.some(world => world.parameters.surfaceId === studioSurfaceId));
          if (cancelled) { renderer.dispose(); return; }
          owned.add(renderer);
          renderer.setPaused(pauseRef.current);
          for (const world of group) {
            await new Promise(resolve => window.setTimeout(resolve, 0));
            if (cancelled) return;
            const index = worlds.indexOf(world);
            const result = captureWorld(renderer, world);
            const slot = slots?.[index];
            if (slot) renderer.register(slot, () => world.parameters, String(world.parameters.seed), galleryGlobeZoom);
            setCaptures(previous => ({ ...previous, [world.code]: result }));
          }
        } catch (cause) {
          if (!cancelled) {
            const error = errorMessage(cause);
            setCaptures(previous => ({ ...previous, [kind]: { error } }));
          }
        }
        if (cancelled) return;
      }
    }
    const timer = window.setTimeout(() => void captureBatch(), 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      owned.forEach(renderer => renderer.dispose());
      owned.clear();
    };
  }, [worlds, attempt, grid]);
  return captures;
}

function PlanetCard({ world, size, capture }: { world: World; size: GameSize; capture?: Capture }) {
  const { kind, parameters, code } = world;
  const family = familyNames[kind];
  const surface = parameters.surfaceId === studioSurfaceId ? 'Procedural terrain' : findSurface(kind, parameters.surfaceId).name.split(' · ')[0];
  const moons = parameters.moonsEnabled ? parameters.moonCount : 0;
  const images = capture && 'images' in capture ? capture.images : undefined;
  const [copiedCode, setCopiedCode] = useState('');
  const dna = useRef<HTMLInputElement>(null);
  const ancestor = useMemo(() => decodePlanetSpec(codeFromGeneratedDna(world.dna)), [world.dna]);
  const [manualCopy, setManualCopy] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(world.dna); setCopiedCode(world.dna); }
    catch {
      dna.current?.focus(); dna.current?.select(); setManualCopy(true);
    }
  }
  function image(item: GameSize) {
    return images && <img src={images[item.id]} width={item.width} height={item.height}
      alt={family + ' ' + parameters.seed + ' at ' + item.width + ' × ' + item.height + ' pixels'} />;
  }
  return <article className={'dna-card dna-' + kind}>
    <header><h2>{family} <span>#{parameters.seed}</span></h2><a href={'/?' + new URLSearchParams({ spec: code })}>Open in lab ↗</a></header>
    <div className="dna-live-stage">
      <div data-live-world="" className="dna-live-viewport" role="img" aria-label={`Live 3D preview of ${family} ${parameters.seed}`}>
        {!capture && <span>Preparing 3D preview…</span>}
      </div>
    </div>
    <div className="dna-caption dna-live-caption"><span>Live 3D · Planet detail</span>
      <span className="dna-desktop-size">{desktopDetail.width} × {desktopDetail.height} px</span>
      <span className="dna-mobile-size">{mobileDetail.width} × {mobileDetail.height} px</span></div>
    <div className="dna-stage" role="region" aria-label={size.label + ' at game size'} tabIndex={size.width > 320 ? 0 : undefined}>
      <div style={{ minWidth: size.width, minHeight: size.height }}>
        {images ? image(size) : <span role="status">{capture && 'error' in capture ? capture.error : 'Rendering stills…'}</span>}
      </div>
    </div>
    <div className="dna-caption"><span>Still · {size.width} × {size.height} px</span>{images &&
      <a href={images[size.id]} download={kind + '-' + parameters.seed + '-' + size.id + '.png'}>Save PNG ↓</a>}</div>
    <div className="dna-strip" aria-label="In-game icon sizes">
      {stripSizes.map(item => <figure key={item.id} title={item.label}><div>{image(item)}</div><figcaption>{item.width} px</figcaption></figure>)}
    </div>
    <p className="dna-traits">{surface} · {moons} {moons === 1 ? 'moon' : 'moons'}{parameters.ringsEnabled ? ' · Rings' : ''}</p>
    <div className="dna-actions">
      <label>Planet DNA<input ref={dna} readOnly value={world.dna} onFocus={e => e.target.select()} /></label>
      <button onClick={copy}>{copiedCode === world.dna ? 'Copied ✓' : 'Copy DNA'}</button>
      {manualCopy && <span role="status">DNA selected for copying.</span>}
      <details><summary>Decoded DNA · generated ancestor</summary><pre>{JSON.stringify({ kind, ...ancestor.parameters }, null, 2)}</pre></details>
    </div>
  </article>;
}

export default function PlanetGallery() {
  const [page, setPage] = useState(initialPage);
  const [code, setCode] = useState(() => page.error ? page.query.get('dna') ?? page.query.get('spec') ?? '' : '');
  const [error, setError] = useState(page.error);
  const [sizeId, setSizeId] = useState('map-panel');
  const [attempt, setAttempt] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const worlds = page.worlds;
  const captures = usePlanetPreviews(worlds, attempt, grid, paused);
  const size = inventory.items.find(item => item.id === sizeId)!;
  useEffect(() => {
    document.title = 'Planet gallery · Hyperiums';
    window.history.replaceState(null, '', '?' + page.query);
  }, [page]);
  function generate() {
    const next = batch(newBatchSeed());
    setPage({ ...next, error: '' }); setCode(''); setError('');
  }
  function load(event: FormEvent) {
    event.preventDefault();
    try { setPage({ ...restored(code.trim()), error: '' }); setError(''); setCode(''); }
    catch (cause) { setError(errorMessage(cause)); }
  }
  return <main className="agro-app dna-gallery">
    <header className="lab-header"><a className="wordmark" href="/">HYPERIUMS <span>/ PLANET LAB</span></a><nav><a href="/?type=agro">Planet Lab ↗</a><a href="/?view=surfaces">Surface Studio ↗</a></nav></header>
    <section className="dna-intro"><div><h1>Planet gallery</h1><p>Explore randomized worlds at game scale. Save a planet’s DNA to recreate it.</p></div>
      <button className="dna-generate" onClick={generate}>Generate eight planets <span aria-hidden="true">↻</span></button></section>
    <div className="dna-toolbar"><label className="dna-picker">Still image size<select value={sizeId} onChange={e => setSizeId(e.target.value)}>
      {([{ label: 'Game views', items: frameSizes }, { label: 'Game icons', items: iconSizes }]).map(({ label, items }) =>
        <optgroup key={label} label={label}>{items.map(item =>
          <option key={item.id} value={item.id}>{item.label} · {item.width} × {item.height}</option>)}</optgroup>)}
    </select></label>
    <button className="dna-motion" aria-pressed={paused} onClick={() => setPaused(value => !value)}>
      {paused ? 'Resume animation' : 'Pause animation'}</button>
    <form onSubmit={load}><label htmlFor="load-dna">Recreate from DNA</label><div>
      <input id="load-dna" value={code} onChange={e => setCode(e.target.value)} placeholder="G2-A-01F6" required spellCheck={false} autoComplete="off" aria-invalid={!!error} aria-describedby={error ? 'dna-error' : undefined}/>
      <button type="submit">Load planet</button></div></form>
    </div>
    {error && <p role="alert" id="dna-error">{error}</p>}
    {Object.values(captures).some(result => 'error' in result) && <button onClick={() => setAttempt(value => value + 1)}>Retry previews</button>}
    <div ref={grid} className="dna-grid" style={{
      '--desktop-width': desktopDetail.width + 'px', '--desktop-height': desktopDetail.height + 'px',
      '--mobile-width': mobileDetail.width + 'px', '--mobile-height': mobileDetail.height + 'px',
    } as CSSProperties}>
      {worlds.map(world => <PlanetCard key={world.kind + world.parameters.seed} world={world} size={size} capture={captures[world.code] ?? captures[world.kind]} />)}
    </div>
  </main>;
}
