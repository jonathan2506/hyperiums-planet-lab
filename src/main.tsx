import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { PlanetPreview } from './planet/PlanetPreview';
import { samples } from './samples';
import './style.css';
import { AgroLab } from './agro/AgroLab';
import { ReferenceArchive } from './reference/ReferenceArchive';
import { decodePlanetSpec } from './planet/spec';

const PlanetGallery = lazy(() => import('./gallery/PlanetGallery'));
const SurfaceStudio = lazy(() => import('./surface/SurfaceStudio').then(module => ({ default: module.SurfaceStudio })));

function App() {
  return <main className="page">
    <header className="page-header"><p className="eyebrow">Hyperiums Reborn</p><h1>Planet baseline</h1><p>The original three planet types, reproduced locally.</p></header>
    <div className="previews">
      {samples.map(sample => <section className="planet-row" key={sample.type} aria-labelledby={`${sample.type}-title`}>
        <div className="preview-column"><div className="preview-slot">
          <PlanetPreview type={sample.type} planetId={sample.seed} planetName={sample.name} level={sample.level} planetSize={sample.planetSize} size="lg" />
        </div></div>
        <h2 id={`${sample.type}-title`} className={`planet-label planet-label--${sample.type}`}>{sample.name}</h2>
      </section>)}
    </div>
  </main>;
}

function openPage(query: URLSearchParams) {
  const view = query.get('view');
  if (view === 'gallery' || (view === null && !query.has('spec') && !query.has('type'))) return <Suspense fallback={<main className="page">Loading planet gallery…</main>}><PlanetGallery /></Suspense>;
  if (view === 'references') return <ReferenceArchive />;
  if (view === 'baseline') return <App />;
  const code = query.get('spec');
  if (code !== null) {
    try {
      const world = decodePlanetSpec(code);
      if (view === 'surfaces') return <Suspense fallback={<main className="page">Loading Surface Studio…</main>}><SurfaceStudio initialPlanet={world} /></Suspense>;
      return <AgroLab kind={world.kind} initialParameters={world.parameters} initialAncestorSeed={world.ancestorSeed} initialGeneratorVersion={world.generatorVersion ?? 1} />;
    } catch (error) {
      return <main className="page"><h1>Unable to load planet code</h1><p role="alert">{String(error instanceof Error ? error.message : error)}</p><a href="/?type=agro">Open planet lab</a></main>;
    }
  }
  if (view === 'surfaces') return <Suspense fallback={<main className="page">Loading Surface Studio…</main>}><SurfaceStudio /></Suspense>;
  const type = query.get('type');
  return <AgroLab kind={type === 'minero' || type === 'techno' ? type : 'agro'} />;
}

createRoot(document.getElementById('root')!).render(<StrictMode>{openPage(new URLSearchParams(window.location.search))}</StrictMode>);
