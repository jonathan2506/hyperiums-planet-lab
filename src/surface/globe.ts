export function sphereProjection(diameter: number, width: number) {
  const pixels = diameter * diameter;
  const column = new Uint16Array(pixels), row = new Uint16Array(pixels);
  const lighting = new Float32Array(pixels), alpha = new Uint8ClampedArray(pixels);
  for (let y = 0; y < diameter; y++) {
    const ny = 1 - (y + 0.5) * 2 / diameter;
    for (let x = 0; x < diameter; x++) {
      const nx = (x + 0.5) * 2 / diameter - 1, r2 = nx*nx + ny*ny;
      if (r2 >= 1) continue;
      const nz = Math.sqrt(1 - r2), i = y * diameter + x;
      column[i] = Math.floor((Math.atan2(nx,nz) / (2*Math.PI) + 0.5) * width);
      row[i] = Math.floor((0.5 - Math.asin(ny) / Math.PI) * (width/2));
      const sunlight = Math.max(0, Math.min(1, (-0.55*nx + 0.52*ny + 0.65*nz + 0.15) / 1.15));
      lighting[i] = 0.16 + 0.92 * sunlight * (2 - sunlight);
      alpha[i] = 255 * Math.min(1, (1-Math.sqrt(r2)) * diameter / 2);
    }
  }
  return { diameter, column, row, lighting, alpha };
}

export function drawGlobe(ctx: CanvasRenderingContext2D, texture: ImageData, sphere: ReturnType<typeof sphereProjection>, angle = 0) {
  const image = ctx.createImageData(sphere.diameter, sphere.diameter);
  const offset = Math.round(angle / 360 * texture.width);
  for (let i = 0; i < sphere.alpha.length; i++) {
    if (!sphere.alpha[i]) continue;
    const col = (sphere.column[i] + offset) & (texture.width - 1);
    const p = 4 * (sphere.row[i] * texture.width + col);
    for (let ch = 0; ch < 3; ch++) image.data[4*i+ch] = texture.data[p+ch] * sphere.lighting[i];
    image.data[4*i+3] = sphere.alpha[i];
  }
  ctx.putImageData(image, 0, 0);
}
