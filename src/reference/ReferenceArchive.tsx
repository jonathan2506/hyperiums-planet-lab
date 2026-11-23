import { useEffect, useId, useRef, useState } from 'react';
import catalogue from './catalogue.json';
import './reference.css';

type Planet = typeof catalogue.planets[number];
const planets = catalogue.planets;
const families = [...new Set(planets.map(p => p.family))];
function fromHash() { return planets.find(p => p.id === window.location.hash.slice(1)); }
function Tile({planet}: {planet: Planet}) {
  const clip = useId();
  return <svg className="ref-tile" viewBox={planet.rect.join(' ')} role="img" aria-label={`${planet.name}: ${planet.observation}`}>
    <defs><clipPath id={clip}><rect x={planet.rect[0]} y={planet.rect[1]} width={planet.rect[2]} height={planet.rect[3]}/></clipPath></defs>
    <image clipPath={`url(#${clip})`} href={catalogue.source.image} width="1498" height="1696" preserveAspectRatio="none" />
  </svg>;
}
function Palette({planet}: {planet: Planet}) {
  return <div className="ref-palette" aria-label="Approximate art-direction palette">{planet.palette.map(color => <span key={color} title={color}><i style={{background:color}}/>{color}</span>)}</div>;
}
function brief(p: Planet) { return `${p.id} · ${p.name}\nVisual reference: ${p.observation}\nBorrow: ${p.borrow}\nApproximate palette: ${p.palette.join(', ')}\nReference: ${location.origin}/?view=references#${p.id}`; }

export function ReferenceArchive() {
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState('All');
  const [use, setUse] = useState('All');
  const [selected, setSelected] = useState<Planet | undefined>(fromHash);
  const [comparison, setComparison] = useState<string[]>([]);
  const [compareView, setCompareView] = useState(false);
  const [sourceView, setSourceView] = useState(false);
  const [status, setStatus] = useState('');
  const [fallback, setFallback] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const compared = planets.filter(p => comparison.includes(p.id));
  const shown = planets.filter(p => (family === 'All' || p.family === family) && (use === 'All' || p.suggestedUse === use) && `${p.id} ${p.name} ${p.tags.join(' ')} ${p.observation} ${p.borrow}`.toLowerCase().includes(query.toLowerCase().trim()));
  useEffect(() => { const change = () => {setSelected(fromHash()); setFallback('');}; window.addEventListener('hashchange', change); return () => window.removeEventListener('hashchange', change); }, []);
  useEffect(() => { if (selected || compareView || sourceView) { if(!dialog.current?.open) dialog.current?.showModal(); } else dialog.current?.close(); }, [selected, compareView, sourceView]);
  function open(p: Planet) { setCompareView(false); setSourceView(false); setSelected(p); setFallback(''); window.location.hash = p.id; }
  function close() { setSelected(undefined); setCompareView(false); setSourceView(false); setFallback(''); history.replaceState(null, '', location.pathname + location.search); }
  function toggle(p: Planet) { if(comparison.includes(p.id)) setComparison(comparison.filter(id => id !== p.id)); else if(comparison.length < 3) setComparison([...comparison, p.id]); else setStatus('Three references selected. Remove one to add another.'); }
  async function copy(text: string) { try {await navigator.clipboard.writeText(text); setStatus('Design brief copied. Paste it into our next planet request.'); setFallback('');} catch {setFallback(text); setStatus('Select and copy the brief below.');} }
  return <main className="reference-app">
    <header className="ref-header"><a href="/">HYPERIUMS <span>/ PLANET LAB</span></a><nav aria-label="Lab navigation"><a href="/?type=agro">Agro</a><a href="/?type=minero">Minero</a><a href="/?view=references" aria-current="page">Reference archive</a></nav></header>
    <section className="ref-intro"><div><p className="ref-kicker">VISUAL RESEARCH / COLLECTION 001</p><h1>A universe of possibilities.</h1><p>33 worlds. One image. A shared vocabulary for the planets we’ll make next.</p></div><button onClick={() => {setSourceView(true);setSelected(undefined);}}>Explore original image ↗</button></section>
    <div className="ref-guide"><span>HOW TO REFER</span><p>“Use <strong>REF-04 Bespin</strong>’s warm bands with <strong>REF-17 Jedha</strong>’s mineral contrast.”</p><span>Open a world to copy its design brief.</span></div>
    <section className="ref-tools" aria-label="Find references"><label className="ref-search">Search the archive<input type="search" placeholder="Name, ID, color or trait…" value={query} onChange={e => setQuery(e.target.value)}/></label><label>Visual family<select value={family} onChange={e => setFamily(e.target.value)}><option>All</option>{families.map(f => <option key={f}>{f}</option>)}</select></label><label>Design direction<select value={use} onChange={e => setUse(e.target.value)}><option>All</option><option>Agro</option><option>Minero</option><option>Techno</option></select></label><button className="ref-reset" onClick={() => {setQuery('');setFamily('All');setUse('All');}}>Reset filters</button></section>
    <div className="ref-results"><p aria-live="polite">{shown.length} / 33 references</p><span>Original labels · Visual observations · Approximate palettes</span></div>
    <section className="ref-grid" aria-label="Planet references">{shown.map(p => <article className="ref-card" key={p.id}>
      <button className="ref-open" onClick={() => open(p)} aria-label={`Open ${p.id} ${p.name}`}><Tile planet={p}/><span className="ref-card-title"><span><small>{p.id}</small><strong>{p.name}</strong></span><span className="ref-arrow">↗</span></span></button>
      <div className="ref-card-bottom"><p>{p.family} <span> / {p.suggestedUse}</span></p><div className="ref-tags">{p.tags.map(t => <span key={t}>{t}</span>)}</div><label className="ref-check"><input type="checkbox" checked={comparison.includes(p.id)} onChange={() => toggle(p)} disabled={comparison.length >= 3 && !comparison.includes(p.id)}/>Compare reference</label></div>
    </article>)}</section>
    {shown.length === 0 && <p className="ref-empty">No matching worlds. Try a color such as “blue” or reset the filters.</p>}
    <footer className="ref-footer"><p>Archived from your supplied image. Names retain the image’s spelling. Notes and palettes are visual interpretations; design directions are suggestions, not automatic presets. Original creator and license were not supplied.</p><div><a href={catalogue.source.image} target="_blank" rel="noreferrer">Original image</a><a href="/references/planet-atlas/catalogue.json" download>Download catalogue JSON ↓</a></div></footer>
    <p className="ref-status" role="status">{status}</p>
    {comparison.length > 0 && <aside className="ref-tray" aria-label="Comparison selection"><div><strong>{comparison.length} / 3 selected</strong><span>{compared.map(p => p.name).join(' · ')}</span></div><button onClick={() => {setCompareView(true);setSelected(undefined);setSourceView(false);setFallback('');}}>Compare worlds →</button><button aria-label="Clear comparison" onClick={() => setComparison([])}>Clear</button></aside>}
    <dialog ref={dialog} aria-label={sourceView ? "Original planet collection" : compareView ? "Compare planet references" : `${selected?.id ?? ""} ${selected?.name ?? "Planet reference"}`} className={`ref-dialog ${sourceView?'ref-dialog-source':''}`} onCancel={e => {e.preventDefault();close();}} onClick={e => {if(e.target === dialog.current)close();}}>
      <div className="ref-dialog-bar"><span>{sourceView?'COLLECTION 001 / ORIGINAL':compareView?'SIDE BY SIDE / DESIGN REFERENCES':selected?.id}</span><button aria-label="Close reference viewer" onClick={close}>Close ×</button></div>
      {selected && <div className="ref-detail"><div><Tile planet={selected}/><Palette planet={selected}/><p className="ref-caption">Unmodified source excerpt · approximate palette</p></div><div><p className="ref-kicker">{selected.family} / {selected.suggestedUse} direction</p><h2>{selected.name}</h2><h3>What makes it distinct</h3><p>{selected.observation}</p><h3>Borrow for our planets</h3><p>{selected.borrow}</p><div className="ref-tags">{selected.tags.map(t => <span key={t}>{t}</span>)}</div><div className="ref-actions"><button onClick={() => void copy(brief(selected))}>Copy design brief</button><button onClick={() => toggle(selected)}>{comparison.includes(selected.id)?'Remove from comparison':'Add to comparison'}</button><a href={`/?view=references#${selected.id}`}>Permanent reference link ↗</a></div><p className="ref-caption">Say “{selected.id} {selected.name}” in future requests. This is a visual reference, not a texture map.</p></div></div>}
      {compareView && <><h2>Find the combination.</h2><p>Choose what to borrow from each world: color, surface, clouds or lighting.</p><div className="ref-compare">{compared.map(p => <article key={p.id}><Tile planet={p}/><p className="ref-kicker">{p.id} / {p.family}</p><h3>{p.name}</h3><Palette planet={p}/><p>{p.observation}</p><h4>Borrow</h4><p>{p.borrow}</p><button onClick={() => toggle(p)}>Remove {p.name}</button></article>)}</div>{compared.length > 0 ? <button onClick={() => void copy(`Design references for an original Hyperiums planet:\n\n${compared.map(brief).join('\n\n')}\n\nCombine selected visual traits into a new world; retain readability at 144 px.`)}>Copy combined design brief</button> : <p>No references selected. Close this panel to choose worlds.</p>}</>}
      {sourceView && <><h2>The original collection.</h2><p>Select a planet in the image to open its reference.</p><div className="ref-source-map"><img src={catalogue.source.image} alt="Original collage of 33 named planets" width="1810" height="2048"/>{planets.map(p => <button key={p.id} title={`${p.id} ${p.name}`} aria-label={`Open ${p.id} ${p.name}`} onClick={() => open(p)} style={{left:`${p.rect[0]/1498*100}%`,top:`${p.rect[1]/1696*100}%`,width:`${p.rect[2]/1498*100}%`,height:`${p.rect[3]/1696*100}%`}}><span>{p.id}</span></button>)}</div></>}
      {fallback && <label className="ref-copy-fallback">Copy this brief<textarea readOnly value={fallback} onFocus={e => e.target.select()} rows={8}/></label>}
      <p role="status" className="ref-dialog-status">{status}</p>
    </dialog>
  </main>;
}
