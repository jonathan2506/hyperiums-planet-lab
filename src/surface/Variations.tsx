import { useEffect, useMemo, useRef, useState } from 'react';
import { layersForSeed, sources, variationCount as count, type RampSettings } from './recipe';
import { resolveRamp } from './palette';
import { drawGlobe, sphereProjection } from './globe';
import type { Artwork, Family } from './maskLibrary';
import { blendMasks, colorize, sampleMask, type Layer, type Stop } from './texture';

const diameter = 160;
const mapWidth = 256;

export function Variations({ family, seed, layers, seededPairs, onPairingChange, stops, ramps, grayscale, artwork, onSelect, colorVariation, onVariationChange }: {
  ramps?: RampSettings; seededPairs: boolean; onPairingChange: (value: boolean) => void;
  family: Family; seed: number; layers: Layer[]; stops: Stop[]; grayscale: boolean;
  colorVariation: number; onVariationChange: (strength: number) => void;
  artwork: Artwork; onSelect: (seed: number) => void;
}) {
  const first = seed - seed % count;
  const seeds = useMemo(() => Array.from({ length: count }, (_, i) => first+i), [first]);
  const pairs = useMemo(() => seeds.map(value => layersForSeed(layers,value,seededPairs,family)), [layers,seeds,seededPairs,family]);
  const palettes = useMemo(() => seeds.map(s => resolveRamp(family,s,stops,colorVariation,ramps)), [seeds,family,stops,colorVariation,ramps]);
  const sphere = useMemo(() => sphereProjection(diameter, mapWidth), []);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const [updating, setUpdating] = useState(true);
  // A ramp or channel edit can reuse all ten grayscale surfaces.
  const composites = useMemo(() => new Map<number, Uint8Array>(), [pairs, artwork, family]);

  useEffect(() => {
    let index = 0;
    let frame = 0;
    setUpdating(true);
    function renderNext() {
      const variationSeed = seeds[index];
      let composite = composites.get(variationSeed);
      if (!composite) {
        const selected = pairs[index];
        const masks = selected.map(layer => sampleMask(layer, variationSeed, artwork, mapWidth));
        composite = blendMasks(selected, masks, family, mapWidth);
        composites.set(variationSeed, composite);
      }
      const ctx = canvases.current[index]?.getContext('2d');
      if (ctx) {
        const colors = palettes[index].effectiveStops;
        drawGlobe(ctx, colorize(composite, colors, grayscale, mapWidth), sphere);
      }
      index++;
      if (index < count) frame = requestAnimationFrame(renderNext);
      else setUpdating(false);
    }
    frame = requestAnimationFrame(renderNext);
    return () => cancelAnimationFrame(frame);
  }, [artwork, palettes, composites, family, grayscale, pairs, seeds, sphere]);

  return <section className="ss-card ss-variations" aria-labelledby="ss-variations-title">
    <div className="ss-bar"><h2 id="ss-variations-title">{family} variations</h2>
      <label className="ss-pairing"><input type="checkbox" checked={seededPairs} onChange={e => onPairingChange(e.target.checked)}/>
        Seed mask pairs &amp; blend</label>
      <label className="ss-color-variation">Color variation
        <input type="range" aria-label="Color variation" min="0" max="100" value={Math.round(colorVariation*100)}
          onChange={e => onVariationChange(Number(e.target.value)/100)}/>
        <output>{Math.round(colorVariation*100)}%</output>
      </label>
      <span>{updating ? 'Updating…' : 'Select a seed to inspect'}</span></div>
    {seededPairs && <p className="ss-pair-note">Each seed blends two base masks or adds one detail overlay to a base. Spares are eligible. The second mask’s blend varies by up to 25 percentage points.</p>}
    <div className="ss-variation-row" aria-busy={updating}>{seeds.map((value, i) =>
      <button key={value} aria-label={['Inspect '+family+' seed '+value, palettes[i].name, ...(seededPairs ? pairs[i].map((l,j) => sources[l.source]+(j ? ' '+Math.round(l.amount*100)+'%' : '')) : [])].join(', ')} aria-pressed={seed === value} onClick={() => onSelect(value)}>
        <canvas ref={node => { canvases.current[i] = node; }} width={diameter} height={diameter} aria-hidden="true"/>
        <span>#{value}</span>
        <small className="ss-palette-caption">{palettes[i].name}</small>
        {seededPairs && <small className="ss-pair-caption">{pairs[i].map((l,j) =>
          <span key={l.id}>{sources[l.source]}{j === 1 && ' · '+Math.round(l.amount*100)+'%'}</span>)}</small>}
      </button>)}</div>
  </section>;
}
