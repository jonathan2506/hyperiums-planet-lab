// convert docs/agro/surface-alderaan-master.png -resize 512x256! -depth 8 rgb:/tmp/agro-garden.rgb
// node scripts/prepare-agro-garden.mjs /tmp/agro-garden.rgb
// Optional second argument: existing 512×256 gray elevation, to preserve
// coastlines while revising mountain/desert albedo independently.
// Pack full-land albedo and a spherical-area-ranked artistic elevation field.
import { readFileSync } from 'node:fs';
import { seamless, saveTexture } from './texture-utils.mjs';

if(!process.argv[2])throw new Error('Provide a 512×256, 8-bit RGB raw surface.');
const w=512,h=256,rgb=readFileSync(process.argv[2]);
if(rgb.length!==w*h*3)throw new Error('Expected 512×256, 8-bit RGB texels.');
const surface=Buffer.alloc(w*h*4);
for(let i=0;i<w*h;i++){rgb.copy(surface,i*4,i*3,i*3+3);surface[i*4+3]=255;}
seamless(surface,4);
const luminance=new Float64Array(w*h);
for(let i=0;i<w*h;i++)luminance[i]=surface[i*4]*0.2126+surface[i*4+1]*0.7152+surface[i*4+2]*0.0722;
const elevation=Buffer.alloc(w*h);
// Broad basins from forest/foothill color, with a little local ridge detail.
// Longitude wraps; pole rows clamp. The field is artistic, not physical DEM.
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let broad=0,weight=0;
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
    const k=Math.exp(-(dx*dx+dy*dy)/8);
    broad+=luminance[Math.max(0,Math.min(h-1,y+dy))*w+(x+dx+w)%w]*k;weight+=k;
  }
  elevation[y*w+x]=Math.round(broad/weight*0.8+luminance[y*w+x]*0.2);
}
seamless(elevation,1);
// Rank by spherical area, not rectangular pixel count. Equal heights get the
// same rank, preserving exact longitude/pole continuity and stable coastlines.
const histogram=new Float64Array(256);
for(let y=0;y<h;y++)for(let x=0;x<w;x++)histogram[elevation[y*w+x]]+=Math.sin((y+0.5)/h*Math.PI);
const total=histogram.reduce((a,b)=>a+b,0),rank=new Float64Array(256);
let cumulative=0;
for(let i=0;i<256;i++){rank[i]=(cumulative+histogram[i]*0.5)/total;cumulative+=histogram[i];}
for(let i=0;i<w*h;i++)surface[i*4+3]=Math.round(rank[elevation[i]]*255);
if(process.argv[3]){
  const preserved=readFileSync(process.argv[3]);
  if(preserved.length!==w*h)throw new Error('Expected 512×256 elevation texels.');
  for(let i=0;i<w*h;i++)surface[i*4+3]=preserved[i];
}
saveTexture('public/planets/agro/surface-alderaan.png',surface,4);
console.log('Wrote Alderaan garden surface: shared 512×256 albedo + area-ranked elevation.');
