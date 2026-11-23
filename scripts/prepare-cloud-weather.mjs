// Resize both inputs to 512x256, 8-bit gray: raw files with ImageMagick first.
// Usage: node scripts/prepare-cloud-weather.mjs original.gray calm.gray
import { readFileSync } from 'node:fs';
import { seamless, saveTexture } from './texture-utils.mjs';
const [stormPath,calmPath]=process.argv.slice(2);
if(!stormPath||!calmPath)throw new Error('Provide original and calm 512x256 grayscale raw maps.');
const storm=readFileSync(stormPath),calm=readFileSync(calmPath);
if(storm.length!==512*256||calm.length!==storm.length)throw new Error('Expected two 512x256 grayscale maps.');
seamless(calm,1);
// Match opacity distributions so the calm endpoint has comparable cloud
// coverage, while retaining its detailed fronts and true black clear sky.
const histogram=data=>{const bins=new Uint32Array(256);for(const v of data)bins[v]++;return bins;};
const target=histogram(storm),source=histogram(calm),lookup=new Uint8Array(256);
let before=0,targetCount=target[0],j=0;
for(let i=0;i<256;i++){
  const rank=before+source[i]*0.5;
  while(j<255&&targetCount<rank){j++;targetCount+=target[j];}
  lookup[i]=i===0?0:j;before+=source[i];
}
const packed=Buffer.alloc(storm.length*4);
for(let i=0;i<storm.length;i++)packed.set([storm[i],lookup[calm[i]],0,255],i*4);
saveTexture('public/planets/agro/cloud-weather.png',packed,4);
console.log('Packed unchanged original storms in R and calm weather in G; 512x256 RGBA.');
