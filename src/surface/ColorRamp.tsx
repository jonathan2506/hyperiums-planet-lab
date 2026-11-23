import { useRef, useState } from 'react';
import { rampNames, type resolveRamp } from './palette';
import type { Family, RampSettings } from './recipe';
import { rampColor, type Stop } from './texture';

export function ColorRamp({ family, seed, ramp, settings, onSettings, onChange, onRestore }: {
  family: Family; seed: number; ramp: ReturnType<typeof resolveRamp>; settings: RampSettings;
  onSettings: (settings: RampSettings) => void; onChange: (stops: Stop[]) => void; onRestore: () => void;
}) {
  const {stops,effectiveStops,slot,name} = ramp;
  const names = rampNames(family);
  const total = settings.weights.reduce((sum,w) => sum+w,0);
  const [active, setActive] = useState(() => (stops.find(s => s.id === 4) ?? stops[0]).id);
  const track = useRef<HTMLDivElement>(null);
  const selected = stops.find(stop => stop.id === active) ?? stops[0];
  const update = (change: Partial<Stop>) => onChange(stops.map(s => s.id === selected.id ? { ...s, ...change } : s));
  // Leave one percent between neighboring handles so each stop remains reachable.
  const index = stops.indexOf(selected);
  const min = index === 0 ? 0 : Math.round(stops[index-1].position*100)+1;
  const max = index === stops.length-1 ? 100 : Math.round(stops[index+1].position*100)-1;
  const gaps = [0, ...stops.map(s => s.position), 1];
  let gap = 0;
  for (let i = 1; i < gaps.length-1; i++) if (gaps[i+1]-gaps[i] > gaps[gap+1]-gaps[gap]) gap = i;
  function add() {
    const position = Math.round((gaps[gap]+gaps[gap+1])*50)/100;
    const color = '#' + rampColor(stops, position).map(n => n.toString(16).padStart(2, '0')).join('');
    const id = Math.max(...stops.map(s => s.id))+1;
    onChange([...stops, { id, position, color }].sort((a,b) => a.position-b.position));
    setActive(id);
  }
  function remove() {
    const remaining = stops.filter(s => s.id !== selected.id);
    onChange(remaining);
    setActive(remaining[Math.min(index, remaining.length-1)].id);
  }
  return <section className="ss-card ss-ramp"><div className="ss-bar"><h2>Base color ramp</h2>
    <button onClick={add} disabled={gaps[gap+1]-gaps[gap] < 0.019}>＋ Add stop</button></div>
    <div className="ss-ramp-body">
      <div className="ss-palette-choice">
        <label>Ramp selection <select value={settings.pinned ?? 'auto'} onChange={e => onSettings({
          ...settings,pinned:e.target.value === 'auto' ? undefined : Number(e.target.value),
        })}>
          <option value="auto">Weighted by seed</option>
          {names.map((label,i) => <option key={label} value={i}>{label}</option>)}
        </select></label>
        <span aria-live="polite">Seed #{seed} · <strong>{name}</strong></span>
      </div>
      <details className="ss-ramp-odds"><summary>Ramp probabilities</summary>
        <p>Weights set the chance of each ramp in weighted mode.</p>
        <div className="ss-weight-grid">{names.map((label,i) => {
          const weight = settings.weights[i];
          const percent = total ? 100*weight/total : i === 0 ? 100 : 0;
          return <label key={label}><span>{label}</span>
            <input type="number" min="0" max="100" step="1" value={weight} aria-label={label+' weight'}
              onChange={e => {
                const weights = [...settings.weights];
                weights[i] = Math.max(0,Math.min(100,Math.trunc(Number(e.target.value)) || 0));
                onSettings({...settings,weights});
              }}/>
            <output>{Number(percent.toFixed(1))}%</output></label>;
        })}</div>
      </details>
      {slot !== 0 && <div className="ss-variant-note">
        <span>{settings.edits?.[slot] ? 'Using your stops for every '+name+' seed.' : 'Editing these stops sets the layout for every '+name+' seed.'}</span>
        {settings.edits?.[slot] && <button onClick={onRestore}>Restore generated stops</button>}
      </div>}
      <div className="ss-ramp-track" ref={track} style={{ background: 'linear-gradient(to right, ' + stops.map(s => s.color+' '+s.position*100+'%').join(', ') + ')' }}>
      {stops.map(s => <button key={s.id} className="ss-pin" style={{ left: s.position*100+'%', backgroundColor: s.color }} aria-label={'Select color stop at '+Math.round(s.position*100)+'%'} aria-pressed={s.id === selected.id} onClick={() => setActive(s.id)}
        onPointerDown={e => { setActive(s.id); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={e => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId) || !track.current || selected.id !== s.id) return;
          const rect = track.current.getBoundingClientRect();
          const percent = Math.round(100 * (e.clientX-rect.left) / rect.width);
          update({ position: Math.max(min, Math.min(max, percent))/100 });
        }}/>)}
    </div><div className="ss-scale"><span>0 · Black</span><span>1 · White</span></div>
    <div className="ss-ramp-controls"><label>Stop color <span className="ss-swatch"><input type="color" value={selected.color} onChange={e => update({ color: e.target.value })}/><code>{selected.color.toUpperCase()}</code></span></label>
      <label>Position <span className="ss-position"><input type="range" min={min} max={max} value={Math.round(selected.position*100)} onChange={e => update({ position: Number(e.target.value)/100 })}/><output>{selected.position.toFixed(2)}</output></span></label>
      <button onClick={remove} disabled={stops.length <= 2}>Remove stop</button>
    </div>
    <div className="ss-seed-ramp"><span>Seed #{seed} ramp</span><div role="img" aria-label={'Effective color ramp for seed '+seed} style={{ background: 'linear-gradient(to right, ' + effectiveStops.map(s => s.color+' '+s.position*100+'%').join(', ') + ')' }}/></div>
    </div>
  </section>;
}
