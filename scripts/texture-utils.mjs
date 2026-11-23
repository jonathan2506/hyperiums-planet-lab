import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

export function seamless(data, channels, w = 512, h = 256) {
  const original = Buffer.from(data);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < channels; c++) {
    const edge = Math.min(x, w - 1 - x), i = (y * w + x) * channels + c;
    if (edge < 12) {
      const center = (original[(y * w) * channels + c] + original[(y * w + w - 1) * channels + c]) / 2;
      const t = edge / 12;
      data[i] = Math.round(center * (1 - t) + original[i] * t);
    }
  }
  for (const top of [true, false]) for (let row = 0; row < 5; row++) for (let c = 0; c < channels; c++) {
    const y = top ? row : h - 1 - row;
    let mean = 0;
    for (let x = 0; x < w; x++) mean += data[(y * w + x) * channels + c] / w;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * channels + c;
      data[i] = Math.round(mean * (1 - row / 5) + data[i] * row / 5);
    }
  }
}
export function saveTexture(path, data, channels, w = 512, h = 256) {
  function crc(bytes) { let c = 0xffffffff; for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; }
  function chunk(type, bytes) { const tag = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4); len.writeUInt32BE(bytes.length); sum.writeUInt32BE(crc(Buffer.concat([tag, bytes]))); return Buffer.concat([len, tag, bytes, sum]); }
  const header = Buffer.alloc(13); header.writeUInt32BE(w, 0); header.writeUInt32BE(h, 4); header[8] = 8; header[9] = channels === 4 ? 6 : 0;
  const scan = Buffer.alloc(h * (1 + w * channels));
  for (let y = 0; y < h; y++) data.copy(scan, y * (1 + w * channels) + 1, y * w * channels, (y + 1) * w * channels);
  writeFileSync(path, Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]));
}
