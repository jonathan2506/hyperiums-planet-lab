// convert MINERO_MASTER.png -resize 512x256! -depth 8 rgb:/tmp/minero-surface.rgb
// node scripts/prepare-minero-assets.mjs /tmp/minero-surface.rgb [surface-mars]
import { readFileSync, mkdirSync } from 'node:fs';
import { seamless, saveTexture } from './texture-utils.mjs';
if (!process.argv[2]) throw new Error('Provide a 512×256, 8-bit RGB raw surface.');
const name=process.argv[3]??'surface';
if(!/^surface(?:-[a-z0-9]+)?$/.test(name))throw new Error('Use a surface or surface-name output name.');
const rgb=readFileSync(process.argv[2]);
if(rgb.length!==512*256*3)throw new Error('Expected exactly 512×256 RGB texels.');
const surface=Buffer.alloc(512*256*4);
for(let i=0;i<512*256;i++){
  rgb.copy(surface,i*4,i*3,i*3+3);
  surface[i*4+3]=255; // Entire globe is solid land; never infer water from color.
}
seamless(surface,4);
mkdirSync('public/planets/minero',{recursive:true});
saveTexture(`public/planets/minero/${name}.png`,surface,4);
console.log('Wrote one 512×256 dry surface; settlement/variation data is shared with Agro.');
