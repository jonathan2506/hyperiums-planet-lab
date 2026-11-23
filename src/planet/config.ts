export const presets = {
  xs: { height: 64, width: 64, segments: 24, maxPixelRatio: 1.25 },
  sm: { height: 96, width: null, segments: 32, maxPixelRatio: 1.5 },
  md: { height: 144, width: null, segments: 48, maxPixelRatio: 2 },
  lg: { height: 288, width: null, segments: 48, maxPixelRatio: 2 },
  vertical: { height: 112, width: 120, segments: 32, maxPixelRatio: 1.5 },
  fill: { height: null, width: null, segments: 32, maxPixelRatio: 2 },
} as const;

export type PreviewSize = keyof typeof presets;
export function planetScale(size: number) {
  return 0.4 + (Math.min(4, Math.max(1, Number(size) || 4)) - 1) * 0.6 / 3;
}
export function rotationStep(scale: number, rotationScale = 1) {
  return 0.002 * rotationScale / scale;
}

// Preserve the reference renderer's speed at 60 Hz, independently of render FPS.
export function rotationForElapsed(seconds: number, scale: number, rotationScale = 1) {
  return rotationStep(scale, rotationScale) * 60 * seconds;
}
