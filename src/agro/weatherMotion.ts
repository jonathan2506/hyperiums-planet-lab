import { seedOffsets } from './config.ts';

// Shader coordinates move opposite the visible texture. Subtracting elapsed
// drift therefore makes weather travel WITH the globe, plus its own relative
// motion, instead of canceling the planet's spin in the camera view.
export function weatherMotion(position:number,drift:number,seed:number) {
  const [a,b]=seedOffsets(seed);
  const time=drift*Math.PI*2;
  return {
    longitude:position-drift,
    // Bounded rotations on two additional axes preserve the texture's detail
    // and spherical continuity. Both start at zero, so reset is reproducible.
    crossX:0.06*(Math.sin(time*0.61+a*Math.PI*2)-Math.sin(a*Math.PI*2)),
    crossZ:0.04*(Math.sin(time*0.37+b*Math.PI*2)-Math.sin(b*Math.PI*2)),
    // Continuous local turns: roughly 38s / 30s per revolution at maximum
    // drift. The shader blends the rotating cores into fixed outer fronts,
    // rather than accumulating angular shear in their texture coordinates.
    stormLarge:-time*2.2,
    stormSmall:time*2.8,
  };
}
