export type RenderActivity = 'animating' | 'paused' | 'offscreen' | 'hidden' | 'idle' | 'context lost';

export interface FrameStats {
  activity: RenderActivity;
  fps: number | null;
  frameMs: number | null;
  frameP95: number | null;
  cpuMs: number | null;
  cpuP95: number | null;
  slowFrames: number;
  samples: number;
}

const average = (values: number[]) => values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null;
const percentile95 = (values: number[]) => values.length ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1] : null;

/** One reporting window; capped storage even if no UI consumes the monitor. */
export function createFrameMonitor(now: () => number) {
  let activity: RenderActivity = 'idle';
  let since = now(), previous: number | null = null, frames = 0;
  let intervals: number[] = [], costs: number[] = [];
  function reset() { since = now(); previous = null; frames = 0; intervals = []; costs = []; }
  return {
    setActivity(next: RenderActivity) { if (activity !== next) { activity = next; reset(); } },
    record(start: number, end: number) {
      if (activity !== 'animating') return;
      frames++;
      if (previous !== null) { intervals.push(start - previous); if (intervals.length > 240) intervals.shift(); }
      previous = start;
      costs.push(Math.max(0, end - start)); if (costs.length > 240) costs.shift();
    },
    sample(): FrameStats {
      const duration = now() - since;
      const result = {
        activity, fps: activity === 'animating' && duration >= 500 ? frames * 1000 / duration : null,
        frameMs: average(intervals), frameP95: percentile95(intervals),
        cpuMs: average(costs), cpuP95: percentile95(costs),
        slowFrames: intervals.filter(ms => ms > 50).length, samples: costs.length,
      };
      // Preserve the boundary interval during continuous animation, including stalls.
      since = now(); frames = 0; intervals = []; costs = [];
      return result;
    },
  };
}

/** RGBA8 storage for our ordinary image/canvas textures, including mip levels. */
export function estimateTextureBytes(width: number, height: number, mipmaps: boolean) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 0;
  let w = Math.floor(width), h = Math.floor(height), bytes = w * h * 4;
  while (mipmaps && (w > 1 || h > 1)) {
    w = Math.max(1, Math.floor(w / 2)); h = Math.max(1, Math.floor(h / 2)); bytes += w * h * 4;
  }
  return bytes;
}
