import { useEffect, useState, type RefObject } from 'react';
import type { createAgroRenderer } from './renderer';

type Engine = Awaited<ReturnType<typeof createAgroRenderer>>;
type Snapshot = ReturnType<Engine['getPerformance']>;
const mib = (bytes: number) => `${(bytes / 1048576).toFixed(2)} MiB`;
const ms = (value: number | null) => value === null ? '—' : `${value.toFixed(1)} ms`;
const signed = (value: number, digits = 0) => `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;

export function PerformancePanel({ engine }: { engine: RefObject<Engine | null> }) {
  const [stats, setStats] = useState<Snapshot | null>(null);
  const [baseline, setBaseline] = useState<Snapshot | null>(null);
  useEffect(() => {
    // One React update per second, isolated from the editor. Never request a render.
    const sample = () => { if (!document.hidden) setStats(engine.current?.getPerformance() ?? null); };
    const timer = window.setInterval(sample, 1000);
    document.addEventListener('visibilitychange', sample);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', sample); };
  }, [engine]);
  const active = stats?.activity === 'animating';
  const warnings: string[] = [];
  if (stats) {
    if (active && stats.fps !== null && stats.fps < 27) warnings.push('Below the 27 FPS guardrail');
    if (active && stats.frameP95 !== null && stats.frameP95 > 50) warnings.push('Uneven frame pacing');
    if (active && stats.cpuP95 !== null && stats.cpuP95 > 16.7) warnings.push('High CPU render cost');
    if (stats.drawCalls > 64) warnings.push('More than 64 draw calls');
    if (stats.triangles > 300000) warnings.push('More than 300k triangles');
    if (stats.textureBytes > 32 * 1048576) warnings.push('Texture estimate exceeds 32 MiB');
    if (stats.contextLost || stats.shaderErrors) warnings.push('Renderer error detected');
  }
  const state = !stats ? 'Waiting for renderer' : !active ? stats.activity : stats.fps === null ? 'Sampling' : warnings.length ? 'Review load' : 'Within guardrails';
  function exportSnapshot() {
    if (!stats) return;
    const report = {
      capturedAt: new Date().toISOString(), current: stats, baseline,
      viewport: { width: window.innerWidth, height: window.innerHeight, devicePixelRatio: window.devicePixelRatio },
      userAgent: navigator.userAgent,
      notes: 'Timing covers the latest ~1 second. CPU time is JS update + WebGL submission, not GPU execution. Texture/geometry bytes estimate owned assets, not total VRAM. Heap is optional, approximate, page-wide. Draw counts describe the last rendered frame.',
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `planet-performance-${stats.kind}.json`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="performance-panel panel" aria-label="3D performance">
    <div className="performance-heading"><h2>3D performance</h2><span className={`performance-state${warnings.length ? ' performance-warning' : ''}`}>{state}</span><span className="performance-refresh">1 s refresh · all previews</span></div>
    <dl className="performance-summary">
      <div><dt>Rendered FPS</dt><dd>{stats?.fps == null ? '—' : stats.fps.toFixed(1)} <small>/ 30</small></dd></div>
      <div><dt>Frame interval · p95</dt><dd>{ms(stats?.frameP95 ?? null)}</dd></div>
      <div><dt>CPU render · p95</dt><dd>{ms(stats?.cpuP95 ?? null)}</dd></div>
      <div><dt>Texture estimate</dt><dd>{stats ? mib(stats.textureBytes) : '—'}</dd></div>
    </dl>
    {warnings.length > 0 && <p className="performance-warning performance-notice">{warnings.join(' · ')}</p>}
    <details className="performance-details">
      <summary>Resources, memory & comparison</summary>
      <dl className="performance-resources">
        <div><dt>Views visible / total</dt><dd>{stats ? `${stats.visibleViews} / ${stats.totalViews}` : '—'}</dd></div>
        <div><dt>Draw calls / frame</dt><dd>{stats?.drawCalls ?? '—'}</dd></div>
        <div><dt>Triangles / frame</dt><dd>{stats?.triangles.toLocaleString() ?? '—'}</dd></div>
        <div><dt>GPU textures / geometries</dt><dd>{stats ? `${stats.textures} / ${stats.geometries}` : '—'}</dd></div>
        <div><dt>Shader programs</dt><dd>{stats?.programs ?? '—'}</dd></div>
        <div><dt>Cached surfaces</dt><dd>{stats?.cachedSurfaces ?? '—'}</dd></div>
        <div><dt>Geometry estimate</dt><dd>{stats ? mib(stats.geometryBytes) : '—'}</dd></div>
        <div><dt>JS heap · page estimate</dt><dd>{!stats ? '—' : stats.heapBytes === null ? 'Unavailable' : mib(stats.heapBytes)}</dd></div>
        <div><dt>Drawing buffer / DPR</dt><dd>{stats ? `${stats.bufferWidth} × ${stats.bufferHeight} / ${stats.pixelRatio}` : '—'}</dd></div>
        <div><dt>Mean frame / CPU</dt><dd>{ms(stats?.frameMs ?? null)} / {ms(stats?.cpuMs ?? null)}</dd></div>
        <div><dt>Intervals &gt; 50 ms / sample</dt><dd>{stats ? `${stats.slowFrames} / ${stats.samples}` : '—'}</dd></div>
        <div><dt>Shader errors / context</dt><dd>{stats ? `${stats.shaderErrors} / ${stats.contextLost ? 'lost' : 'ready'}` : '—'}</dd></div>
      </dl>
      <div className="performance-actions">
        <button disabled={!stats} onClick={() => setBaseline(stats)}>{baseline ? 'Replace baseline' : 'Save baseline'}</button>
        <button disabled={!stats} onClick={exportSnapshot}>Export report</button>
        {baseline && <button onClick={() => setBaseline(null)}>Clear baseline</button>}
      </div>
      {baseline && stats && <p className="performance-comparison">Since saved baseline: {stats.fps !== null && baseline.fps !== null ? `${signed(stats.fps - baseline.fps, 1)} FPS · ` : ''}{signed(stats.drawCalls - baseline.drawCalls)} calls · {signed(stats.triangles - baseline.triangles)} triangles · {signed((stats.textureBytes - baseline.textureBytes) / 1048576, 2)} MiB textures · {signed(stats.textures - baseline.textures)} GPU textures. Compare with the same visible views, viewport and motion settings. Baseline lasts until this page closes.</p>}
      <p className="performance-note">30 FPS target = 33.3 ms between frames. p95 is the value 95% of samples stay at or below. Timings cover the latest ~1 second; paused, static and offscreen scenes intentionally idle. Counts describe the last rendered frame.</p>
      <p className="performance-note">CPU render measures scene updates and WebGL submission, not GPU time. Texture storage estimates all loaded RGBA maps with mipmaps, including cached surfaces; geometry storage counts shared buffers once. Neither is total VRAM: framebuffer, antialiasing and driver storage are excluded. JS heap is browser-dependent, approximate and page-wide.</p>
      <p className="performance-note">Project guardrails: ≥27 FPS, p95 interval ≤50 ms, p95 CPU ≤16.7 ms, ≤64 calls, ≤300k triangles and ≤32 MiB textures. These are early warning thresholds, not device guarantees. Test on your target hardware after changes.</p>
    </details>
  </section>;
}
