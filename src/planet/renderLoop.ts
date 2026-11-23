export const MAX_FPS = 30;
const INTERVAL = 1000 / MAX_FPS;

interface RenderLoopOptions {
  render: (elapsedSeconds: number) => void;
  now: () => number;
  requestFrame: (callback: (time: number) => void) => number;
  cancelFrame: (id: number) => void;
}

/** Render only when visible and moving, or once after an explicit invalidation. */
export function createRenderLoop({ render, now, requestFrame, cancelFrame }: RenderLoopOptions) {
  let frame: number | null = null;
  let visible = false, animated = false, disposed = false, dirty = true;
  let previousTime = now(), nextFrameTime = previousTime + INTERVAL;

  const cancel = () => {
    if (frame !== null) cancelFrame(frame);
    frame = null;
  };
  const resetClock = () => {
    previousTime = now();
    nextFrameTime = previousTime + INTERVAL;
  };
  const schedule = () => {
    if (!disposed && visible && (animated || dirty) && frame === null) frame = requestFrame(tick);
  };
  const tick = (time: number) => {
    frame = null;
    if (disposed || !visible) return;
    if (dirty || (animated && time >= nextFrameTime - 0.1)) {
      const elapsed = animated ? Math.max(0, time - previousTime) / 1000 : 0;
      previousTime = time;
      if (dirty) nextFrameTime = time + INTERVAL;
      else nextFrameTime += Math.max(1, Math.floor((time - nextFrameTime + 0.1) / INTERVAL) + 1) * INTERVAL;
      dirty = false;
      render(elapsed);
    }
    schedule();
  };

  return {
    update(state: { visible: boolean; animated: boolean }) {
      if (disposed) return;
      if (state.visible !== visible || state.animated !== animated) {
        cancel(); resetClock();
      }
      visible = state.visible;
      animated = state.animated;
      schedule();
    },
    invalidate() {
      if (disposed) return;
      dirty = true; schedule();
    },
    dispose() { disposed = true; cancel(); },
  };
}
