import { starterLayers, type Family, type RampSettings, type StudioRecipe } from './recipe.ts';
import { seededRandom } from './patterns.ts';
import { rampColor, type Stop } from './texture.ts';

const positions = [0, 0.18, 0.32, 0.45, 0.67, 1];
function ramp(colors: string[]): Stop[] {
  return colors.map((color,i) => ({ id:i+1, position:positions[i], color }));
}

// Each pair of endpoints grades the same terrain values as the editable base.
const palettes = {
  Agro: {
    base: ramp(['#102f3e','#294d43','#547343','#7f9655','#3c704a','#204f3b']),
    low:  ramp(['#0d282f','#164341','#28634e','#438064','#205f48','#153f37']),
    high: ramp(['#203736','#4d5840','#809645','#acb95c','#739240','#4c702f']),
  },
  Minero: {
    base: ramp(['#351f25','#683a32','#9e5140','#ba7654','#cf9768','#f0c994']),
    low:  ramp(['#281c19','#4c3028','#774232','#985c40','#b77d54','#deb086']),
    high: ramp(['#3d301d','#756030','#ad843b','#d5aa57','#e4c37d','#f4dfa7']),
  },
  Techno: {
    base: ramp(['#131c30','#253452','#414e75','#5e6490','#7797b6','#c7e1e7']),
    low:  ramp(['#0e2138','#194263','#296890','#3e85ab','#82b9d3','#d0edf3']),
    high: ramp(['#1d1833','#332d58','#544882','#74649f','#9d98c8','#dddaf0']),
  },
};

export function baseRamp(family: Family) {
  return palettes[family].base.map(stop => ({ ...stop }));
}

export function seedRamp(family: Family, seed: number, stops: Stop[], strength: number): Stop[] {
  if (strength === 0) return stops;
  // Give each of the ten adjacent seeds a different part of the family's range.
  // The group seed permutes the order and the planet seed varies the tone within it.
  const group = seededRandom(Math.floor(seed/10) ^ 0x30e97);
  const stride = [1,3,7,9][Math.floor(group()*4)];
  const band = (seed%10 * stride + Math.floor(group()*10)) % 10;
  const random = seededRandom(seed ^ 0x51a7e);
  const tone = (band + 0.15 + 0.7*random()) / 5 - 1;
  const weight = Math.abs(tone) * strength;
  const gain = 1 + (random()-0.5)*0.20*strength;
  const { base, low, high } = palettes[family];
  const target = tone < 0 ? low : high;
  return stops.map(stop => {
    const reference = rampColor(base, stop.position);
    const graded = rampColor(target, stop.position);
    const color = reference.map((channel,i) => {
      const value = parseInt(stop.color.slice(1+2*i,3+2*i),16);
      const shift = (graded[i]-channel)*weight;
      return Math.round(Math.max(0, Math.min(255, (value+shift)*gain))).toString(16).padStart(2,'0');
    }).join('');
    return { ...stop, color:'#'+color };
  });
}

const variants = {
  Agro: [
    { name:'Kelp coast', colors:['#082b59','#117981','#145b3e','#28955c','#68ad78','#bcdca2'] },
    { name:'Dry savanna', colors:['#153e64','#387a91','#7d9238','#bdd04e','#d4b65d','#7e8039'] },
    { name:'Cloud forest', colors:['#141b48','#345083','#073c37','#15694a','#3c9960','#98ce96'] },
  ],
  Minero: [
    { name:'Oxidized copper', colors:['#301f2a','#93482f','#df8253','#38675c','#5fb29e','#bdd8bb'] },
    { name:'Sulfur basalt', colors:['#222431','#383a43','#625849','#ab852f','#e0bf46','#f0e7ad'] },
    { name:'Amethyst seam', colors:['#302435','#654060','#9e699c','#d2a4ce','#6e6088','#e4dbea'] },
  ],
  Techno: [
    { name:'Ion cyan', colors:['#101832','#273456','#365575','#36dadf','#6598bd','#d7fcff'] },
    { name:'Signal amber', colors:['#141b25','#354351','#5c6870','#feac31','#986132','#e9d1a0'] },
    { name:'Magenta alloy', colors:['#211930','#483552','#754767','#f868aa','#827092','#edcfec'] },
  ],
};
const familySalt = { Agro:7241, Minero:3827, Techno:9133 };
export const defaultWeights = [80,12,6,2];
export const basicOnlyWeights = [100,0,0,0];

export function rampNames(family: Family) {
  return ['Basic', ...variants[family].map(v => v.name)];
}

function chooseRamp(seed: number, settings?: RampSettings) {
  if (!settings) return 0; // Legacy recipes always use their authored basic ramp.
  if (settings.pinned !== undefined) return settings.pinned;
  const total = settings.weights.reduce((sum,weight) => sum+weight,0);
  let draw = seededRandom(seed ^ 0x1e95b)()*total;
  for (const [slot,weight] of settings.weights.entries()) {
    if (draw < weight) return slot;
    draw -= weight;
  }
  return 0; // All weights are zero.
}

function variantStops(family: Family, seed: number, colors: string[]): Stop[] {
  const random = seededRandom(Math.imul(seed,65537) ^ familySalt[family]);
  const agro = family === 'Agro';
  const roles = agro ? [0,1,2,5] : [0,1,3,5];
  const extras = agro ? [3,4] : [2,4];
  if (random() < 0.5) extras.reverse();
  roles.push(...extras.slice(0,Math.floor(random()*3)));
  roles.sort((a,b) => a-b);

  // Keep the shoreline or accent transition narrow, then space the
  // remaining stops on either side of it in whole editor increments.
  const edge = agro ? 1 : roles.indexOf(3)-1;
  const start = Math.round(agro ? 17+random()*29 : 31+random()*31);
  const end = start+3+Math.floor(random()*5);
  const positions = [0];
  function partition(from: number, to: number, count: number) {
    const weights = Array.from({length:count},() => 0.5+random());
    const total = weights.reduce((sum,w) => sum+w,0);
    let sum = 0;
    for (const weight of weights) {
      sum += weight;
      positions.push(Math.round(from+(to-from)*sum/total)/100);
    }
  }
  partition(0,start,edge);
  positions.push(end/100);
  partition(end,100,roles.length-edge-2);
  return roles.map((role,i) => ({id:role+1,position:positions[i],color:colors[role]}));
}

function tint(hex: string, angle: number, lightness: number) {
  const rgb = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255);
  const [r,g,b] = rgb;
  const high = Math.max(...rgb), low = Math.min(...rgb), delta = high-low;
  const l = (high+low)/2;
  const saturation = delta ? delta/(1-Math.abs(2*l-1)) : 0;
  let hue = 0;
  if (delta) {
    if (high === r) hue = (g-b)/delta;
    else if (high === g) hue = (b-r)/delta+2;
    else hue = (r-g)/delta+4;
  }
  const shiftedHue = (hue*60+angle+360)%360;
  const shiftedLight = Math.min(1,Math.max(0,l+lightness));
  function channel(n: number) {
    const k = (n+shiftedHue/30)%12;
    const value = shiftedLight-saturation*Math.min(shiftedLight,1-shiftedLight)*Math.max(-1,Math.min(k-3,9-k,1));
    return Math.round(255*value).toString(16).padStart(2,'0');
  }
  return '#'+[0,8,4].map(channel).join('');
}

export function resolveRamp(family: Family, seed: number, basic: Stop[], strength: number, settings?: RampSettings) {
  const salted = seed ^ familySalt[family];
  const slot = chooseRamp(salted,settings);
  if (slot === 0) return {slot,name:'Basic',stops:basic,effectiveStops:seedRamp(family,seed,basic,strength)};
  const {name,colors} = variants[family][slot-1];
  const stops = settings?.edits?.[slot] ?? variantStops(family,seed,colors);
  const random = seededRandom(salted ^ 0x37cdf);
  const hue = (random()-0.5)*16*strength;
  const light = (random()-0.5)*0.065*strength;
  const effectiveStops = strength === 0 ? stops : stops.map(stop => ({...stop,color:tint(stop.color,hue,light)}));
  return {slot,name,stops,effectiveStops};
}

export function starterRecipe(family: Family): StudioRecipe {
  return { layers:starterLayers(family), stops:baseRamp(family), colorVariation:0.85, seededPairs:true, ramps:{weights:[...defaultWeights]} };
}
