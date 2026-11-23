import { useEffect, useRef, useState } from 'react';
import { defaultAgro, ringOpacity, ringWidthRange, presets as agroPresets, maxPolarIce, mineroDustOpacityRange, maxAtmosphereHue, clampPolarIce, atmosphereStrengthRange, agroWaterRange, ringParametersForSeed, moonParametersForSeed, type AgroParameters, type PlanetKind } from './config';
import { atmosphereHueForSeed, dustMotionForSeed, defaultWorldOdds, setMoonShare, worldFeatures, type WorldOdds } from './worldGeneration';
import { defaultMinero, mineroPresets } from '../minero/config';
import { defaultTechno, technoPresets } from '../techno/config';
import { createAgroRenderer } from './renderer';
import { studioMapWidth, studioSurfaceId, surfaceSeedOf } from '../surface/recipe';
import { starterRecipe } from '../surface/maskLibrary';
import { studioPlanet } from '../surface/previewRecipe';
import { PerformancePanel } from './PerformancePanel';
import { GameSizePreview } from './GameSizePreview';
import { emissionMaps, isEmissionDensity } from '../planet/emissionLibrary';
import { surfaceLibrary, surfaceSequence } from '../planet/surfaceLibrary';
import { decodePlanetSpec, encodePlanetSpec, type GeneratorVersion } from '../planet/spec';
import { generatedDna } from '../planet/dna';
import './agro.css';

type NumericKey = { [K in keyof AgroParameters]-?: AgroParameters[K] extends number ? K : never }[keyof AgroParameters];
type ToggleKey = 'surfaceEnabled'|'cloudsEnabled'|'citiesEnabled'|'atmosphereEnabled'|'ringsEnabled'|'moonsEnabled';
interface SliderSpec { key: NumericKey; label:string; min:number; max:number; step?:number; suffix?:string }
const groupsForKind = (kind: PlanetKind): {title:string; toggle?:ToggleKey; sliders:SliderSpec[]}[] => [
  {title:'Surface & ice',toggle:'surfaceEnabled',sliders:[
    {key:'seaLevel',label:'Water level',...agroWaterRange},
    {key:'hue',label:'Land hue',min:-0.2,max:0.2},
    {key:'terrainWarp',label:'Geography distortion',min:0,max:1},
    {key:'ice',label:'Polar ice',min:0,max:maxPolarIce[kind]},
  ]},
  {title:'Clouds',toggle:'cloudsEnabled',sliders:[
    {key:'clouds',label:'Coverage',min:0,max:1},
    {key:'stormStrength',label:'Storm strength',min:0,max:1},
    {key:'cloudPhase',label:'Weather position',min:0,max:1},
    {key:'cloudSpeed',label:'Cloud drift',min:0,max:1},
  ]},
  {title:'City lights',toggle:'citiesEnabled',sliders:[
    {key:'population',label:'Population',min:0,max:1},
    {key:'cityIntensity',label:'Light intensity',min:0,max:4},
  ]},
  {title:'Atmosphere',toggle:'atmosphereEnabled',sliders:[
    {key:'atmosphere',label:'Atmosphere strength',...atmosphereStrengthRange},
    {key:'atmosphereHue',label:'Blue → green',min:0,max:maxAtmosphereHue[kind]},
  ]},
  {title:'Rings',toggle:'ringsEnabled',sliders:[
    {key:'ringInner',label:'Inner radius',min:1.1,max:1.7},
    {key:'ringWidth',label:'Ring width',...ringWidthRange},
    {key:'ringTint',label:'Sand → ice blue',min:0,max:1},
    {key:'ringVariation',label:'Band variation',min:0,max:1},
  ]},
  {title:'Moons',toggle:'moonsEnabled',sliders:[
    {key:'moonCount',label:'Number of moons',min:1,max:2,step:1},
  ]},
];

const lightMotionSliders: SliderSpec[] = [
    {key:'sunAngle',label:'Sun angle',min:0,max:120,step:1,suffix:'°'},
    {key:'twilight',label:'Day/night softness',min:0.03,max:0.6},
    {key:'longitude',label:'Planet orientation',min:0,max:6.28,step:0.01},
    {key:'rotationSpeed',label:'Rotation speed',min:0,max:1},
];

function nextSurfaceSeed(current: number) {
  return (Math.trunc(current) + 1 + Math.floor(Math.random()*999999)) % 1000000;
}

function ChanceInput({label, chance, onChange}: {label:string; chance:number; onChange:(chance:number)=>void}) {
  return <label className="chance-input">{label}<span><input type="number" min={0} max={100} step="any"
    value={Number((chance*100).toFixed(2))}
    onChange={e => onChange(Math.min(100,Math.max(0,Number(e.target.value)||0))/100)}/> %</span></label>;
}

function featureSummary(p:AgroParameters, kind:PlanetKind) {
  const moons = p.moonsEnabled ? p.moonCount : 0;
  const features = [moons+' moon'+(moons===1?'':'s'), p.ringsEnabled?'Rings':'No rings'];
  if (kind !== 'minero') features.push(p.stormStrength>0?'Storm':'Calm');
  return features.join(' · ');
}

export function AgroLab({kind='agro', initialParameters, initialAncestorSeed, initialGeneratorVersion = 2}: {kind?:PlanetKind; initialParameters?:AgroParameters; initialAncestorSeed?:number; initialGeneratorVersion?:GeneratorVersion}) {
  const minero=kind==='minero';
  const techno=kind==='techno';
  const defaults=minero?defaultMinero:techno?defaultTechno:defaultAgro;
  const presets=minero?mineroPresets:techno?technoPresets:agroPresets;
  const typeLabel=minero?'Minero':techno?'Techno':'Agro';
  useEffect(() => { document.title = typeLabel + ' · Planet Lab'; }, [typeLabel]);
  const groups = groupsForKind(kind);
  const labGroups=minero?groups.map(group=>{
    if(group.title==='Surface & ice')return {...group,sliders:[
      {key:'mineralContrast' as const,label:'Mineral contrast',min:0.5,max:1.8},
      {key:'dustTint' as const,label:'Pale mineral tint',min:0,max:1},
      ...group.sliders.filter(s=>s.key!=='seaLevel').map(s=>s.key==='hue'?{...s,label:'Mineral hue',min:-0.08,max:0.08}:s),
    ]};
    if(group.title==='Clouds')return {...group,title:'Dust haze',sliders:group.sliders.filter(s=>s.key!=='stormStrength').map(s=>s.key==='clouds'
      ? {...s,label:'Dust opacity',...mineroDustOpacityRange}
      : {...s,label:s.key==='cloudPhase'?'Dust position':'Dust drift'})};
    if(group.title==='Atmosphere')return {...group,sliders:group.sliders.map(s=>s.key==='atmosphereHue'?{...s,label:'Warm red → copper'}:s)};
    return group;
  }):techno?groups.map(group=>{
    if(group.title==='Surface & ice')return {...group,sliders:[
      {key:'blueTint' as const,label:'Blue terrain tint',min:0,max:1},
      ...group.sliders.filter(s=>s.key!=='seaLevel').map(s=>s.key==='hue'?{...s,label:'Terrain hue'}:s),
    ]};
    if(group.title==='Atmosphere')return {...group,sliders:group.sliders.map(s=>s.key==='atmosphereHue'?{...s,label:'Blue → violet'}:s)};
    return group;
  }):groups;
  const [odds,setOdds]=useState(defaultWorldOdds);
  const [batchSeed,setBatchSeed]=useState(0);
  function generatedFeatures(base:AgroParameters, batch=batchSeed) {
    const seed = batch + base.seed;
    const {moons,rings,storms,dust} = worldFeatures(seed,odds,kind);
    return {...moons,...rings,...storms,...dust,atmosphereHue:atmosphereHueForSeed(seed,kind,base.atmosphereHue)};
  }
  function generatedWorld(base:AgroParameters) {
    return {...base,...generatedFeatures(base)};
  }
  const [parameters,setParameters]=useState<AgroParameters>(() => initialParameters ?? {
    ...generatedWorld(defaults), surfaceId:studioSurfaceId, studioRecipe:starterRecipe(typeLabel),
  });
  const procedural = parameters.surfaceId === studioSurfaceId;
  const sequence = procedural ? [] : surfaceSequence(kind, parameters.surfaceId);
  const [preparingSurface,setPreparingSurface] = useState(false);
  const [ancestorSeed,setAncestorSeed]=useState(initialAncestorSeed ?? Math.round(parameters.seed));
  const [generatorVersion,setGeneratorVersion]=useState(initialGeneratorVersion);
  const planetDna=generatedDna(kind,ancestorSeed,generatorVersion);
  const planetCode=encodePlanetSpec(kind,parameters,ancestorSeed,generatorVersion);
  const [selected,setSelected]=useState(() => initialParameters
    ? presets.findIndex(preset => encodePlanetSpec(kind, generatedWorld(preset.values), preset.values.seed, generatorVersion) === planetCode)
    : 0);
  const selectedPreset=presets[selected];
  const [presetSeeds,setPresetSeeds]=useState<(number | undefined)[]>(() => presets.map(() => undefined));
  const cards = presets.map((preset,index) => {
    let surfaceSeed = presetSeeds[index];
    if (procedural && index === selected) {
      surfaceSeed = parameters.surfaceSeed ?? (parameters.seed !== preset.values.seed ? parameters.seed : undefined);
    }
    return { ...generatedWorld(preset.values), surfaceSeed, surfaceId:parameters.surfaceId, studioRecipe:parameters.studioRecipe,
      surfaceBlend:parameters.surfaceBlend, emissionDensity:parameters.emissionDensity };
  });
  const currentCards=useRef(cards);currentCards.current=cards;
  const [modified,setModified]=useState(false);
  const [paused,setPaused]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
  const [error,setError]=useState('');
  const [copied,setCopied]=useState(false);
  const [copyFallback,setCopyFallback]=useState('');
  const root=useRef<HTMLElement>(null);
  const current=useRef(parameters);current.current=parameters;
  const pausedRef=useRef(paused);pausedRef.current=paused;
  const engine=useRef<Awaited<ReturnType<typeof createAgroRenderer>>|null>(null);
  useEffect(()=>{
    // Normalize an existing editor state retained by Fast Refresh as well.
    setParameters(p=>{
      const atmosphere=Math.max(atmosphereStrengthRange.min,Math.min(atmosphereStrengthRange.max,p.atmosphere));
      const seaLevel=kind==='agro'?Math.max(agroWaterRange.min,Math.min(agroWaterRange.max,p.seaLevel)):p.seaLevel;
      const atmosphereHue = Math.min(p.atmosphereHue, maxAtmosphereHue[kind]);
      const clouds = minero ? Math.max(mineroDustOpacityRange.min,p.clouds) : p.clouds;
      const ringWidth=Math.max(ringWidthRange.min,p.ringWidth);
      return {...defaults,...p,ringOpacity,ringWidth,clouds,atmosphere,atmosphereHue,seaLevel,ice:clampPolarIce(kind,p.ice)};
    });
  },[]);
  useEffect(()=>{
    let cancelled=false;
    setStatus('loading');
    void createAgroRenderer(kind,current.current.surfaceId === studioSurfaceId).then(view=>{
      if(cancelled){view.dispose();return;}
      engine.current=view;
      root.current?.querySelectorAll<HTMLElement>('[data-planet]').forEach(element=>{
        const id=element.dataset.planet!;
        const active=id==='hero'||id==='small';
        view.register(element,()=>active?current.current:currentCards.current[Number(id)],active?'active':id);
      });
      view.setPaused(pausedRef.current);setStatus('ready');
    }).catch(cause=>{if(!cancelled){setError(String(cause.message||cause));setStatus('error');}});
    return ()=>{cancelled=true;engine.current?.dispose();engine.current=null;};
  },[]);
  useEffect(()=>{engine.current?.invalidate();},[parameters,presetSeeds,odds,batchSeed]);
  useEffect(()=>{engine.current?.setPaused(paused);},[paused]);
  function change<K extends keyof AgroParameters>(key:K,value:AgroParameters[K]) {
    setParameters(p=>{
      if (key !== 'seed') return {...p,[key]:value};
      const seed = Math.trunc(Number(value));
      const atmosphereHue = minero ? p.atmosphereHue : atmosphereHueForSeed(batchSeed+seed,kind,defaults.atmosphereHue);
      const dust = minero ? dustMotionForSeed(batchSeed+seed) : {};
      return {...p,...dust,seed,...moonParametersForSeed(seed,1),moonsEnabled:p.moonsEnabled,atmosphereHue};
    });
    setModified(true);setCopied(false);
  }
  function select(index:number,reset=false) {
    const card = cards[index];
    if (procedural) {
      setPresetSeeds(cards.map((world,i) => reset && i === index ? undefined : world.surfaceSeed));
    }
    setSelected(index);
    setAncestorSeed(card.seed);
    setGeneratorVersion(2);
    setParameters({...card, surfaceSeed:reset ? undefined : card.surfaceSeed,
      surfaceBlend:reset ? 0 : card.surfaceBlend});
    setModified(false);setCopied(false);
    engine.current?.resetMotion();
  }
  function randomizeSurface() {
    change('surfaceSeed',nextSurfaceSeed(surfaceSeedOf(parameters)));
  }
  function updateOdds<K extends keyof WorldOdds>(key:K,value:WorldOdds[K]) {
    const next = {...odds,[key]:value};
    setOdds(next);
    if (selected >= 0) {
      const features = worldFeatures(batchSeed+presets[selected].values.seed,next,kind);
      setParameters(p => ({...p,...features[key]}));
      setCopied(false);
    }
  }
  function randomizeCards() {
    const nextBatch = nextSurfaceSeed(batchSeed);
    setBatchSeed(nextBatch);
    let seeds = presetSeeds;
    if (procedural) {
      const used = new Set(cards.map(surfaceSeedOf));
      seeds = cards.map(card => {
        let seed = nextSurfaceSeed(surfaceSeedOf(card));
        while (used.has(seed)) seed = (seed+1) % 1000000;
        used.add(seed);
        return seed;
      });
      setPresetSeeds(seeds);
    }
    if (selected >= 0) {
      const features = generatedFeatures(presets[selected].values,nextBatch);
      setParameters(p => ({...p,...features,
        ...(procedural ? {surfaceSeed:seeds[selected]} : {})}));
      setModified(true); setCopied(false);
    }
  }
  async function chooseSurface(id: string) {
    if (id !== studioSurfaceId) { change('surfaceId',id); return; }
    const view = engine.current;
    if (!view) return;
    setPreparingSurface(true); setError('');
    try {
      await view.prepareStudio();
      if (engine.current !== view) return;
      setParameters(p => {
        return studioPlanet(kind,surfaceSeedOf(p),p.studioRecipe ?? starterRecipe(typeLabel),p);
      });
      setModified(true); setCopied(false);
    } catch { if (engine.current === view) setError('Could not load the Surface Studio masks. Select the surface again to retry.'); }
    finally { if (engine.current === view) setPreparingSurface(false); }
  }
  function renderSlider(s: SliderSpec) {
    const value = parameters[s.key] ?? defaultAgro[s.key];
    const display = s.suffix ? `${value}${s.suffix}` : s.key === 'moonCount' ? value : value.toFixed(2);
    return <label className="slider-label" key={s.key} htmlFor={`param-${s.key}`}>
      <span>{s.label}<output>{display}</output></span>
      <input id={`param-${s.key}`} type="range" min={s.min} max={s.max} step={s.step ?? 0.01}
        value={value} onChange={e=>change(s.key,Number(e.target.value))}/>
    </label>;
  }
  async function copyRecipe() {
    const {seaLevel,...dryParameters}=parameters;
    const text=JSON.stringify(minero?{type:'minero',planetSize:3.5,...dryParameters}:techno?{type:'techno',planetSize:3,...dryParameters}:parameters,null,2);
    try {await navigator.clipboard.writeText(text);setCopied(true);setCopyFallback('');}
    catch {setCopyFallback(text);}
  }
  return <main className={`agro-app ${minero?'minero-app':techno?'techno-app':''}`} ref={root}>
    <header className="lab-header">
      <a className="wordmark" href="/">HYPERIUMS <span>/ PLANET LAB</span></a>
      <nav><a href="/?view=references">Reference archive ↗</a><span className="live-tag"><i/> {typeLabel.toUpperCase()} PROTOTYPE</span><a href="/?view=baseline">Original baseline ↗</a></nav>
    </header>
    <nav className="type-tabs" aria-label="Planet production type">
      <a href="/?type=agro" aria-current={kind==='agro'?'page':undefined}>01 <span>Agro</span></a>
      <a href="/?type=minero" aria-current={minero?'page':undefined}>02 <span>Minero</span></a>
      <a href="/?type=techno" aria-current={techno?'page':undefined}>03 <span>Techno</span></a>
      <a href="/?view=gallery"><span>Planet gallery</span></a>
      <a className="studio-tab" href={'/?'+new URLSearchParams({view:'surfaces',type:kind,spec:planetCode})}><span>Surface Studio ↗</span></a>
    </nav>
    <section className="intro">
      <div><p className="eyebrow">WORLD BUILDING / {minero?'02':techno?'03':'01'}</p><h1>{minero?'Forged in iron and dust.':techno?'A world that never sleeps.':'A world with a life of its own.'}</h1><p>{minero?'Bare mineral worlds. Polar frost. Cities on the night side.':techno?'Engineered terrain. Cities stretching into the night.':'Shape the land. Move the weather. Watch a civilization grow.'}</p></div>
      <button className="motion-button" onClick={()=>setPaused(v=>!v)} aria-pressed={paused}>{paused?'▶ Resume animation':'Ⅱ Pause animation'}</button>
    </section>
    {error&&<div className="error-banner" role="alert">{error}</div>}
    <PerformancePanel engine={engine} />
    <div className="workspace live-workspace">
        <section className="hero-panel panel">
          <div className="panel-heading"><span className="eyebrow">LIVE PLANET</span>{kind!=='agro'&&<span className="dimension">288 PX VIEW</span>}</div>
          <div className={kind==='agro'?'planet-slot hero-slot hero-slot-agro':'planet-slot hero-slot'} data-planet="hero" role="img" aria-label={`Interactive ${typeLabel} planet ${selectedPreset?.name ?? 'from saved code'}`} aria-busy={status==='loading'}>
            {status==='loading'&&<span className="loading">Preparing shared textures…</span>}
          </div>
          <div className="world-caption"><div><h2>{selectedPreset?.name ?? (procedural ? typeLabel+' studio planet' : 'Saved planet')}{modified&&<span className="modified">modified</span>}</h2><p>{modified || !selectedPreset ? `Your custom ${typeLabel} world` : featureSummary(parameters,kind)}</p></div><span className="seed-label">{minero&&<>SIZE 3.5 · 90% OF AGRO<br/></>}{techno&&<>SIZE 3 · 80% OF AGRO<br/></>}SEED {parameters.seed}</span></div>
        </section>
        <div className="controls panel live-controls">
          <fieldset>
            <legend>Light &amp; motion</legend>
            {lightMotionSliders.map(renderSlider)}
          </fieldset>
        </div>
    </div>
    <div className="workspace">
      <div className="visual-column">
        <section className="panel small-panel">
          <div className="panel-heading"><span className="eyebrow">SMALL VIEW</span><span className="dimension">144 PX</span></div>
          <div className="planet-slot small-slot" data-planet="small" role="img" aria-label="Same planet at 144 pixels"/>
        </section>
        <GameSizePreview engine={engine} parameters={parameters} kind={kind} ready={status==='ready'} />
        <section className="variation-section">
          <div className="section-heading"><div><p className="eyebrow">{procedural?'SURFACE STUDIO':'ONE TEXTURE SET'}</p><h2>Six different worlds.</h2></div>
            <button className="motion-button" type="button" onClick={randomizeCards}>Generate six worlds</button></div>
          <div className="variation-grid">
            {presets.map((preset,index)=><button key={preset.name} className={`variation-card ${selected===index?'selected':''}`} onClick={()=>select(index)} aria-pressed={selected===index} aria-label={`Edit ${preset.name}`}>
              <span className="planet-slot variation-slot" data-planet={index} aria-hidden="true"/>
              <span className="variant-name">{preset.name}<span>{String(index+1).padStart(2,'0')}</span></span><span className="variant-note">{featureSummary(cards[index],kind)}</span>
              {procedural && <span className="variant-note">Surface seed {surfaceSeedOf(cards[index])}</span>}
            </button>)}
          </div>
        </section>
      </div>
      <aside className="controls panel" aria-label="Planet parameters">
        <div className="controls-heading"><div><p className="eyebrow">MAKE IT YOURS</p><h2>Planet controls</h2></div><button className="text-button" onClick={()=>select(Math.max(0,selected),true)}>Reset</button></div>
        <div className="surface-picker">
          <label htmlFor="surface-texture">Surface texture</label>
          <select id="surface-texture" value={parameters.surfaceId} disabled={status!=='ready' || preparingSurface} onChange={e=>void chooseSurface(e.target.value)}>
            {surfaceLibrary[kind].map(surface=><option value={surface.id} key={surface.id}>{surface.name}</option>)}
            <option value={studioSurfaceId}>Procedural · Surface Studio</option>
          </select>
          {preparingSurface && <p role="status">Preparing Surface Studio masks…</p>}
          {procedural ? <>
            <div className="studio-seed-control">
              <label htmlFor="studio-surface-seed">Surface seed</label>
              <input id="studio-surface-seed" type="number" min="0" max="999999" step="1" value={surfaceSeedOf(parameters)}
                onChange={e=>change('surfaceSeed',Math.min(999999,Math.max(0,Math.trunc(Number(e.target.value)) || 0)))}/>
              <button type="button" onClick={randomizeSurface}>Randomize surface</button>
            </div>
            <p><a href={'/?'+new URLSearchParams({view:'surfaces',spec:planetCode})}>Edit in Surface Studio ↗</a></p>
          </> : <>
          <p>{sequence[0].description}</p>
          <label className="slider-label" htmlFor="param-surfaceBlend">
            <span>Surface blend<output>{Math.round((parameters.surfaceBlend ?? 0)*100)}%</output></span>
            <input id="param-surfaceBlend" type="range" min="0" max="1" step="0.01"
              value={parameters.surfaceBlend ?? 0} disabled={status!=='ready'} aria-describedby="blend-route"
              onChange={e=>change('surfaceBlend',Number(e.target.value))}/>
          </label>
          <p id="blend-route">{sequence.map(surface=>surface.name.split(' · ')[0]).join(' → ')}</p></>}
        </div>
        <div className="surface-picker">
          <label htmlFor="emission-texture">Emission map</label>
          <select id="emission-texture" value={parameters.emissionDensity} disabled={status!=='ready'} onChange={event=>{
            const density=event.currentTarget.value;
            if(isEmissionDensity(density)) change('emissionDensity',density);
          }}>
            {Object.entries(emissionMaps).map(([id, map])=><option key={id} value={id}>{map.name}</option>)}
          </select>
        </div>
        <div className="seed-control"><label htmlFor="planet-seed">World seed</label><div><input id="planet-seed" type="number" min="0" max="999999" value={parameters.seed} onChange={e=>change('seed',Math.max(0,Math.min(999999,Number(e.target.value)||0)))}/><button onClick={()=>change('seed',(parameters.seed+137)%1000000)} aria-label="Try another seed">↻</button></div></div>
        {labGroups.map(group=><fieldset key={group.title}>
          <legend>{group.title}{group.toggle&&<label className="layer-toggle"><input type="checkbox" aria-label={`Enable ${group.title}`} checked={parameters[group.toggle]} onChange={e=>change(group.toggle!,e.target.checked)}/><span/></label>}</legend>
          {group.sliders.filter(s=>!procedural || group.title!=='Surface & ice' || s.key==='ice').map(renderSlider)}
          {['Clouds','Moons','Rings'].includes(group.title) && <div className="generation-odds">
            <h3>Six-world generation odds</h3>
            {group.title==='Moons' ? <>
              {odds.moons.map((chance,count) => <ChanceInput key={count} label={['Zero moons','One moon','Two moons'][count]}
                chance={chance} onChange={value => updateOdds('moons',setMoonShare(odds.moons,count,value))}/>)}
              <p className="control-note">Changing one chance shares the remainder between the other two.</p>
            </> : group.title==='Rings'
              ? <ChanceInput label="Ring chance" chance={odds.rings} onChange={value => updateOdds('rings',value)}/>
              : <ChanceInput label="Storm chance" chance={odds.storms} onChange={value => updateOdds('storms',value)}/>}
          </div>}
          {group.title==='Surface & ice'&&!procedural&&kind==='agro'&&<p className="control-note">From dry forested land to broad oceans. Maximum: roughly 71% water / 29% land, like Earth. Coverage varies with geography and polar ice.</p>}
          {group.title==='City lights'&&<p className="control-note">Population expands the same settlements. Lights appear on the night side.</p>}
          {group.title==='Clouds'&&<p className="control-note">Storm strength: 0 uses clouds without cyclones; 1 restores the original storms. Drift moves clouds relative to the ground, with gentle motion across latitudes. Set drift to 0 to freeze weather relative to the surface.</p>}
          {group.title==='Moons'&&<>
            <button className="text-button" onClick={()=>{
              setParameters(p=>({...p,...moonParametersForSeed(Math.floor(Math.random()*1000000),1)}));
              setModified(true);setCopied(false);
            }}>Randomize moons ↻</button>
            <p className="control-note">One or two gray moons, from Bespin’s moon size up to twice as large. Slow, inclined orbits with one face toward the planet. Outer moons travel more slowly. Time is sped up for the preview; orbits sit outside the rings.</p>
          </>}
          {group.title==='Rings'&&<>
            <button className="text-button" onClick={()=>{
              const recipe=ringParametersForSeed(Math.floor(Math.random()*1000000),1);
              setParameters(p=>({...p,...recipe}));
              setModified(true);setCopied(false);
            }}>Randomize rings ↻</button>
            <p className="control-note">Radius and width are in planet radii.</p>
          </>}
        </fieldset>)}
        <form className="spec-control" method="get" onSubmit={event=>{
          const input=event.currentTarget.elements.namedItem('spec') as HTMLInputElement;
          try { decodePlanetSpec(input.value); }
          catch (error) {
            event.preventDefault();
            input.setCustomValidity(error instanceof Error ? error.message : 'Invalid planet code.');
            input.reportValidity();
          }
        }}>
          <label htmlFor="planet-spec">Planet code</label>
          <input key={planetCode} id="planet-spec" name="spec" required aria-describedby="planet-code-help"
            defaultValue={planetCode} spellCheck={false} autoComplete="off"
            onFocus={event=>event.target.select()} onChange={event=>event.target.setCustomValidity('')} />
          <button className="text-button" type="submit">Load code</button>
          <p className="control-note" id="planet-code-help">Copy this code to save your settings, or paste a saved code to load a planet.</p>
        </form>
        <div className="spec-control">
          <label htmlFor="planet-dna">Planet DNA</label>
          <input id="planet-dna" value={planetDna} readOnly onFocus={event=>event.target.select()} aria-describedby="planet-dna-help" />
          <a className="text-button" href={'/?view=gallery&dna='+planetDna}>View ancestor ↗</a>
          <p className="control-note" id="planet-dna-help">DNA recreates the generated ancestor. Save the planet code to keep your edits.</p>
        </div>
        <button className="copy-button" onClick={copyRecipe}>{copied?'Recipe copied ✓':'Copy planet recipe'}</button>
        {copyFallback&&<label className="copy-fallback">Select and copy your recipe<textarea readOnly value={copyFallback} onFocus={e=>e.target.select()}/></label>}
      </aside>
    </div>
    <footer className="lab-footer"><span>Shared assets. Individual worlds.</span><span>{procedural?'Seeded Studio surface':sequence.length+' shared surface maps'} · {procedural ? `${studioMapWidth} × ${studioMapWidth/2}` : '512 × 256'} · optional shared rings: 256 × 1 · procedural moons · up to 30 FPS</span></footer>
  </main>;
}
