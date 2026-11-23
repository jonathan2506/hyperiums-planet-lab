export interface StillCapture {
  canvas: HTMLCanvasElement;
  url: string;
}

export const defaultStillFilters = { contrast: 10, sharpness: 20 };
export type StillFilters = typeof defaultStillFilters;

function createContext(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('PNG generation is unavailable.');
  return context;
}

function clipAvatar(context: CanvasRenderingContext2D) {
  const { width, height } = context.canvas;
  context.beginPath();
  context.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, 2 * Math.PI);
  context.clip();
}

export function captureStill(source: HTMLCanvasElement, circular: boolean, brightness: number) {
  const context = createContext(source.width, source.height);
  context.save();
  if (circular) clipAvatar(context);
  context.drawImage(source, 0, 0);
  context.restore();
  if (brightness < 1) {
    // Scale the rendered RGB channels while preserving the PNG's alpha.
    context.globalCompositeOperation = 'source-atop';
    context.globalAlpha = 1 - brightness;
    context.fillStyle = '#000';
    context.fillRect(0, 0, source.width, source.height);
  }
  return context.canvas;
}

function adjustDetail(context: CanvasRenderingContext2D, contrast: number, sharpness: number) {
  const { width, height } = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  const source = sharpness ? data.slice() : data;
  const stride = width * 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * stride + x * 4;
      if (!source[i + 3]) continue;
      const left = x > 0 ? i - 4 : i;
      const right = x + 1 < width ? i + 4 : i;
      const up = y > 0 ? i - stride : i;
      const down = y + 1 < height ? i + stride : i;
      // Alpha weighting excludes transparent neighbors at the limb and rings.
      const weight = source[left + 3] + source[right + 3] + source[up + 3] + source[down + 3];
      for (let c = 0; c < 3; c++) {
        let value = source[i + c];
        if (sharpness && weight) {
          const mean = (source[left + c] * source[left + 3] + source[right + c] * source[right + 3]
            + source[up + c] * source[up + 3] + source[down + c] * source[down + 3]) / weight;
          value += sharpness * (value - mean);
        }
        const tone = Math.min(1, Math.max(0, value / 255));
        // An S-curve keeps the black and white endpoints fixed.
        data[i + c] = 255 * (tone + contrast * tone * (1 - tone) * (2 * tone - 1));
      }
    }
  }
  context.putImageData(image, 0, 0);
}

export function filterStill(capture: StillCapture, filters: StillFilters) {
  if (!filters.contrast && !filters.sharpness) return capture.url;
  const { canvas } = capture;
  const output = createContext(canvas.width, canvas.height);
  output.drawImage(canvas, 0, 0);
  adjustDetail(output, filters.contrast / 100, filters.sharpness / 100);
  return output.canvas.toDataURL('image/png');
}
