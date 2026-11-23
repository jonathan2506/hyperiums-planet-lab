import { useEffect, useMemo, useRef, useState } from 'react';
import { encodePlanetSpec, type decodePlanetSpec } from '../planet/spec';
import type { PlanetKind } from '../agro/config';
import { activeLayers, isOverlay, layersForSeed, maskSizeRange, maxActiveMasks, surfaceSeedOf } from './recipe';
import { studioPlanet } from './previewRecipe';
import { basicOnlyWeights, resolveRamp } from './palette';
import { Variations } from './Variations';
import { ColorRamp } from './ColorRamp';
import { MaskThumbnail, Preview } from './Preview';
import { blendMasks, colorize, sampleMask, type Layer, type Mode, type Stop } from './texture';
import { descriptions, families, groups, loadArtwork, sources, starterRecipe, type Artwork, type Family, type Source } from './maskLibrary';
import './studio.css';

function useMaskMaps(layers: Layer[], seed: number, artwork: Artwork) {
  const cache = useRef(new Map<string, Uint8Array>());
  const maps = useMemo(() => {
    const next = new Map<string, Uint8Array>();
    const masks = layers.map(layer => {
      const { id, source, size, rotation } = layer;
      const key = [id, seed, layer.seedOffset ?? 0, source, size, rotation].join('/');
      const mask = cache.current.get(key) ?? sampleMask(layer, seed, artwork);
      next.set(key, mask);
      return mask;
    });
    return { masks, next };
  }, [layers, seed, artwork]);
  useEffect(() => { cache.current = maps.next; }, [maps]);
  return maps.masks;
}

function Slider({ label, value, min, max, step = 1, display, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; display: string; onChange: (n: number) => void;
}) {
  return <label className="ss-slider"><span>{label}<output>{display}</output></span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))}/></label>;
}

type InitialPlanet = ReturnType<typeof decodePlanetSpec>;
export function SurfaceStudio({initialPlanet}: {initialPlanet?: InitialPlanet}) {
  const [artwork, setArtwork] = useState<Artwork>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let mounted = true;
    loadArtwork().then(value => { if (mounted) setArtwork(value); }, () => { if (mounted) setFailed(true); });
    return () => { mounted=false; };
  }, [attempt]);
  if (!artwork) return <main className="surface-studio"><h1>Surface Studio</h1>
    {failed ? <p role="alert">The terrain masks could not load. <button onClick={() => { setFailed(false); setAttempt(a => a+1); }}>Retry</button></p>
      : <p role="status">Loading terrain masks…</p>}</main>;
  return <StudioEditor artwork={artwork} initialPlanet={initialPlanet}/>;
}

function StudioEditor({ artwork, initialPlanet }: { artwork: Artwork; initialPlanet?: InitialPlanet }) {
  const [family, setFamily] = useState<Family>(() => {
    const type = initialPlanet?.kind ?? new URLSearchParams(location.search).get('type');
    return families.find(f => f.toLowerCase() === type) ?? 'Agro';
  });
  const [recipes, setRecipes] = useState(() => {
    const starter = (family: Family) => ({...starterRecipe(family), seed:1842});
    const worlds = { Agro:starter('Agro'), Minero:starter('Minero'), Techno:starter('Techno') };
    if (initialPlanet) {
      const { studioRecipe } = initialPlanet.parameters;
      const recipe = studioRecipe ? { ...studioRecipe, seededPairs:studioRecipe.seededPairs ?? false } : worlds[family];
      worlds[family] = { ...recipe, seed:surfaceSeedOf(initialPlanet.parameters) };
    }
    return worlds;
  });
  const { layers, seed, stops, seededPairs, ramps, colorVariation = 0.85 } = recipes[family];
  const [manualBase, manualOverlay] = activeLayers(layers);
  // Editing a spare should leave the composited map and all ten thumbnails cached.
  const manualLayers = useMemo(() => [manualBase,manualOverlay].filter((l): l is Layer => !!l), [manualBase,manualOverlay]);
  const pool = seededPairs ? layers : manualLayers;
  const enabledLayers = useMemo(() => layersForSeed(pool,seed,seededPairs,family), [pool,seed,seededPairs,family]);
  const [base,overlay] = enabledLayers;
  const [active, setActive] = useState(() => (overlay && overlay.id > 0 ? overlay : base && base.id > 0 ? base : layers[0]).id);
  function editRecipe(change: Partial<typeof recipes.Agro>) {
    setRecipes(previous => ({ ...previous, [family]: { ...previous[family], ...change } }));
  }
  function setLayers(layers: Layer[]) { editRecipe({ layers }); }
  const rampSettings = ramps ?? { weights:basicOnlyWeights };
  function setStops(stops: Stop[]) {
    if (ramp.slot === 0) editRecipe({ stops });
    else editRecipe({ ramps:{ ...rampSettings, edits:{...ramps?.edits,[ramp.slot]:stops} } });
  }
  function restoreVariant() {
    const edits = { ...ramps?.edits };
    delete edits[ramp.slot];
    editRecipe({ ramps:{ ...rampSettings, edits } });
  }
  function setSeed(seed: number) { editRecipe({ seed }); }
  const [grayscale, setGrayscale] = useState(false);
  const nextId = useRef(1+Math.max(...Object.values(recipes).flatMap(world => world.layers.map(l => l.id))));
  const masks = useMaskMaps(enabledLayers, seed, artwork);
  const composite = useMemo(() => blendMasks(enabledLayers, masks, family), [enabledLayers, masks, family]);
  const ramp = useMemo(() => resolveRamp(family,seed,stops,colorVariation,ramps), [family,seed,stops,colorVariation,ramps]);
  const { effectiveStops } = ramp;
  const texture = useMemo(() => colorize(composite, effectiveStops, grayscale), [composite, effectiveStops, grayscale]);
  const index = layers.findIndex(layer => layer.id === active);
  const layer = layers[index];
  const editBlend = layer.id !== base?.id;
  useEffect(() => { document.title = 'Hyperiums · Surface Studio'; }, []);
  function update(change: Partial<Layer>) {
    setLayers(layers.map(l => l.id === active ? { ...l, ...change } : l));
  }
  function addLayer() {
    const id = nextId.current++;
    const choices = [...groups[family], ...groups.Shared];
    const source = choices.find(s => layers.every(l => l.source !== s)) ?? 'noise';
    setLayers([...layers, { id, source, enabled:!seededPairs && manualLayers.length < maxActiveMasks, size:1, rotation:0, mode:'Mix', amount:0.5 }]);
    setActive(id);
  }
  function removeLayer() {
    const remaining = layers.filter(l => l.id !== active);
    setLayers(remaining);
    setActive(remaining[Math.min(index, remaining.length-1)].id);
  }
  function move(direction: number) {
    const ordered = [...layers];
    [ordered[index], ordered[index+direction]] = [ordered[index+direction], ordered[index]];
    setLayers(ordered);
  }
  const kind = family.toLowerCase() as PlanetKind;
  const preview = studioPlanet(kind,seed,{layers,stops,colorVariation,seededPairs,ramps},initialPlanet?.kind === kind ? initialPlanet.parameters : undefined);
  const ancestorSeed = initialPlanet?.kind === kind ? initialPlanet.ancestorSeed : undefined;
  const previewUrl = '/?' + new URLSearchParams({spec:encodePlanetSpec(kind,preview,ancestorSeed, initialPlanet?.kind === kind ? initialPlanet.generatorVersion ?? 1 : 2)});
  return <main className="surface-studio">
    <header className="ss-header"><a className="wordmark" href="/">HYPERIUMS <span>/ PLANET LAB</span></a>
      <nav aria-label="Lab navigation"><a href={previewUrl}>Preview this planet ↗</a><a href="/?view=references">Reference archive ↗</a></nav></header>
    <div className="ss-heading"><div><h1>Surface Studio</h1><p>Blend grayscale masks and map their values to color.</p></div>
      <div className="ss-seed"><label htmlFor="ss-seed">Surface seed</label><input id="ss-seed" type="number" min={0} max={999999} value={seed}
        onChange={e => setSeed(Math.max(0, Math.min(999999, Math.trunc(Number(e.target.value)) || 0)))}/>
        <button onClick={() => setSeed((seed + 1 + Math.floor(Math.random()*999999)) % 1000000)}>Shuffle</button></div>
    </div>
    <div className="ss-families" role="group" aria-label="Planet family">{families.map(f =>
      <button key={f} aria-pressed={f === family} onClick={() => {
        if (f !== family) { setFamily(f); setActive(recipes[f].layers[0].id); }
      }}>{f}</button>)}</div>
    <Variations ramps={ramps} seededPairs={seededPairs ?? false} onPairingChange={value => editRecipe({seededPairs:value})} colorVariation={colorVariation} onVariationChange={value => editRecipe({colorVariation:value})} family={family} seed={seed} layers={pool} stops={stops} grayscale={grayscale} artwork={artwork} onSelect={setSeed}/>
    <div className="ss-workspace">
      <Preview texture={texture} grayscale={grayscale} setGrayscale={setGrayscale}/>
      <section className="ss-card ss-layers"><div className="ss-bar"><h2>Mask layers</h2><button onClick={addLayer}>＋ Add mask</button></div>
        <p className="ss-mask-count" aria-live="polite">{seededPairs ? 'Seed #'+seed+' · '+sources[base.source]+' + '+sources[overlay.source] : enabledLayers.length+' of '+maxActiveMasks+' active'}
          {seededPairs && base.id < 0 && ' · Using a family base because the stack contains only overlays.'}
          {seededPairs && overlay.id < 0 && ' · Using a family overlay for the single base mask.'}
          {!seededPairs && (enabledLayers.length === maxActiveMasks ? ' · Turn one off to use a spare.' : !base ? ' · Using the first ramp color.' : '')}</p>
        <div className="ss-list">{layers.map(l => {
          const selectedIndex = enabledLayers.findIndex(selected => selected.id === l.id);
          const enabled = selectedIndex >= 0;
          const mask = masks[selectedIndex] ?? artwork[l.source as keyof Artwork]?.pixels;
          return <div key={l.id} className={'ss-layer-row'+(seededPairs ? ' ss-seeded-row' : '')}>
            <button className="ss-layer" aria-pressed={l.id === active} onClick={() => setActive(l.id)}>
              {mask ? <MaskThumbnail mask={mask} inverted={l.inverted}/> : <span className="ss-spare-icon" aria-hidden="true">–</span>}
              <span><strong>{sources[l.source]}</strong><small>{!enabled ? (seededPairs ? (isOverlay(l.source) ? 'Overlay pool' : 'Base pool') : 'Spare') : l.id === base?.id ? 'Base mask' : l.mode+' · '+Math.round(overlay.amount*100)+'%'}{seededPairs && enabled && ' · '+enabledLayers[selectedIndex].size.toFixed(2)+'×'}</small></span>
            </button>
            {!seededPairs && <label className="ss-layer-switch"><input type="checkbox" checked={enabled}
              aria-label={'Enable '+sources[l.source]+' layer '+l.id}
              disabled={!enabled && enabledLayers.length >= maxActiveMasks}
              onChange={e => setLayers(layers.map(item => item === l ? {...item,enabled:e.target.checked} : item))}/>
              {enabled ? 'On' : 'Off'}</label>}
          </div>;
        })}</div>
        <div className="ss-edit"><div className="ss-edit-head"><h3>Mask settings</h3><div className="ss-order">
          <button disabled={index===0} aria-label="Move mask earlier" title="Move mask earlier" onClick={() => move(-1)}>↑</button>
          <button disabled={index===layers.length-1} aria-label="Move mask later" title="Move mask later" onClick={() => move(1)}>↓</button>
          <button disabled={layers.length===1} onClick={removeLayer}>Remove</button></div></div>
          <div className="ss-selects"><label>Mask source<select value={layer.source} onChange={e => update({ source: e.target.value as Source })}>
            {Object.entries(groups).map(([group,ids]) => <optgroup key={group} label={group}>{ids.map(id => <option key={id} value={id}>{sources[id]}</option>)}</optgroup>)}</select></label>
            {editBlend && <label>Blend mode<select value={layer.mode} onChange={e => update({mode:e.target.value as Mode})}>
              {['Mix','Multiply','Screen','Add'].map(mode => <option key={mode}>{mode}</option>)}</select></label>}</div>
          <p className="ss-source-note">{descriptions[layer.source]}</p>
          <label className="ss-invert"><input type="checkbox" checked={layer.inverted ?? false}
            onChange={e => update({inverted:e.target.checked})}/> Invert mask</label>
          {editBlend && <Slider label={seededPairs ? 'Starting blend amount' : 'Blend amount'} min={0} max={100} value={Math.round(layer.amount*100)} display={Math.round(layer.amount*100)+'%'} onChange={n => update({amount:n/100})}/>}
          <Slider label={seededPairs ? 'Starting mask size' : 'Mask size'} min={maskSizeRange.min} max={maskSizeRange.max} step={0.01} value={layer.size} display={layer.size.toFixed(2)+'×'} onChange={size => update({size})}/>
          <div className="ss-mask-seed"><label>Seed offset <input type="number" min={0} max={999999} value={layer.seedOffset ?? 0}
            onChange={e => update({seedOffset:Math.min(999999,Math.max(0,Math.trunc(Number(e.target.value)) || 0))})}/></label>
            <button onClick={() => update({seedOffset:((layer.seedOffset ?? 0)+1+Math.floor(Math.random()*999999))%1000000})}>Reroll mask</button></div>
          <Slider label="Rotation" min={-180} max={180} value={layer.rotation} display={layer.rotation+'°'} onChange={rotation => update({rotation})}/>
        </div>
      </section>
      <ColorRamp key={family} family={family} seed={seed} ramp={ramp} settings={rampSettings}
        onSettings={value => editRecipe({ramps:value})} onRestore={restoreVariant} onChange={setStops}/>
    </div>
  </main>;
}
