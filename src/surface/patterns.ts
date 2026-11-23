import { detailPatterns } from './detailPatterns.ts';

// Paths live in a periodically repeated map. The seed sets both the network
// topology and its placement, independently of the layer's spherical transform.
export type Pattern = 'rivers' | 'canyons' | 'transit' | keyof typeof detailPatterns;
export type Raster = { width: number; height: number; pixels: Uint8Array };
type ChannelPoint = Point & { nx: number; ny: number; radius: number };
type Point = { x: number; y: number };
const width = 512, height = 256;

export function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let hash = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    hash = (hash + Math.imul(hash ^ (hash >>> 7), 61 | hash)) ^ hash;
    return ((hash ^ (hash >>> 14)) >>> 0) / 4294967296;
  };
}

// Keep the main drainage layout on its own random stream so adding a small
// feeder or a rough bank doesn't move the large valleys of an existing seed.
function drainage(random: () => number, detail: () => number, canyon: boolean) {
  const bands = canyon ? [2.25, 1.55, 0.96, 0.42] : [2.7, 1.5, 0.68, 0.29];
  const paths = bands.map(() => new Path2D());
  function channel(points: ChannelPoint[]) {
    // Most channels fit inside one tile. Add only the copies that cross an
    // edge, so the small previews needn't rasterize nine complete networks.
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const p of points) {
      const reach = bands[0]*p.radius+2;
      left = Math.min(left,p.x-reach); right = Math.max(right,p.x+reach);
      top = Math.min(top,p.y-reach); bottom = Math.max(bottom,p.y+reach);
    }
    bands.forEach((scale, band) => {
      const path = new Path2D();
      for (let i = 0; i < points.length; i++) {
        const { x, y, nx, ny, radius } = points[i];
        const w = scale * radius;
        if (i === 0) path.moveTo(x+nx*w,y+ny*w);
        else path.lineTo(x+nx*w,y+ny*w);
      }
      for (let i = points.length-1; i >= 0; i--) {
        const { x, y, nx, ny, radius } = points[i];
        path.lineTo(x-nx*radius*scale,y-ny*radius*scale);
      }
      path.closePath();
      for (let x=Math.ceil(-right/width); x<=Math.floor((width-left)/width); x++) {
        for (let y=Math.ceil(-bottom/height); y<=Math.floor((height-top)/height); y++) {
          paths[band].addPath(path,{e:x*width,f:y*height});
        }
      }
    });
  }
  function grow(start: Point, heading: number, length: number, depth: number, rng = random) {
    const points: ChannelPoint[] = [];
    const knots: { point: Point; heading: number }[] = [];
    const step = length / 9;
    const subdivisions = Math.max(2, Math.ceil(step/1.6));
    const breadth = (canyon ? 1.75 : 0.85) * 1.75**depth;
    let point = start;
    for (let i = 0; i < 9; i++) {
      const oldHeading = heading;
      heading += (rng()-0.5) * (canyon ? 0.85 : 1.3);
      const startX = point.x, startY = point.y;
      const ax = Math.cos(oldHeading), ay = Math.sin(oldHeading);
      const bx = Math.cos(heading), by = Math.sin(heading);
      for (let j = 0; j <= subdivisions; j++) {
        if (i && !j) continue;
        const t = j/subdivisions, progress = (i+t)/9;
        const nx = -(ay+(by-ay)*t), ny = ax+(bx-ax)*t;
        const taper = Math.pow(1-progress,0.6);
        const radius = breadth*taper*(0.72 + detail()*(canyon ? 0.55 : 0.22));
        const shift = (detail()-0.5)*radius*(canyon ? 0.6 : 0.28);
        point = { x:startX+step*t*(ax+0.5*t*(bx-ax)), y:startY+step*t*(ay+0.5*t*(by-ay)) };
        points.push({ x:point.x+nx*shift, y:point.y+ny*shift, nx, ny, radius });
      }
      knots.push({point,heading});
    }
    channel(points);
    if (depth < 0) return;
    for (const i of depth === 0 ? [3,6] : [2,5,8]) {
      const branch = depth === 0 ? detail : rng;
      const side = (i % 2 === 0 ? 1 : -1) * (branch() < 0.25 ? -1 : 1);
      grow(knots[i].point, knots[i].heading + side*(0.42+branch()*0.65), length*(0.32+branch()*0.2), depth-1, branch);
    }
  }
  const count = canyon ? 4 : 9;
  for (let i = 0; i < count; i++) {
    const start = { x:(i+random())*width/count, y:random()*height };
    grow(start, (canyon ? 0.3 : 2*Math.PI)*random() + (i%2)*Math.PI, canyon ? 140+random()*65 : 65+random()*40, 2);
  }
  return paths;
}

function transitNetwork(random: () => number, detail: () => number) {
  const lines = new Path2D(), platforms = new Path2D(), parcels = new Path2D();
  const cols = 7, rows = 4;
  const hubs = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => ({
    x: (i+0.2+0.6*random())*width/cols, y: (j+0.2+0.6*random())*height/rows,
  })));
  function connect(a: Point, bx: number, by: number) {
    const dx = bx-a.x, dy = by-a.y;
    const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
    const ox = Math.sign(dx)*diagonal, oy = Math.sign(dy)*diagonal;
    const split = 0.15+random()*0.7;
    const x = a.x + (dx-ox)*split, y = a.y + (dy-oy)*split;
    lines.moveTo(a.x,a.y); lines.lineTo(x,y); lines.lineTo(x+ox,y+oy); lines.lineTo(bx,by);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const hub = hubs[j][i], east = hubs[j][(i+1)%cols], south = hubs[(j+1)%rows][i];
    if (random() < 0.86) connect(hub, east.x + (i===cols-1 ? width : 0), east.y);
    if (random() < 0.66) connect(hub, south.x, south.y + (j===rows-1 ? height : 0));
    // Rows of service buildings flank each interchange, separated by alleys.
    const blockCount = 3+Math.floor(detail()*4);
    for (let k = 0; k < blockCount; k++) {
      const x = hub.x+(k-blockCount/2)*2.4;
      for (const side of [-1,1]) {
        const h = 1.3+detail()*3.2;
        parcels.rect(x,hub.y+side*3.3,1.2+detail()*0.65,side*h);
      }
    }
    const length = 5+random()*8;
    platforms.rect(hub.x-length/2,hub.y-2,length,4);
    platforms.rect(hub.x+2,hub.y-5,5,2);
  }
  return { lines, platforms, parcels };
}

// Intercity roads use nearby sites in the same wrapped map as the city
// drawings. Shortest longitude distances keep neighbours connected at the seam.
function drawCityRoads(ctx: CanvasRenderingContext2D, sites: (Point & {stretch:number})[], random: () => number, scale: number) {
  const roads = new Path2D();
  const drawn = new Set<number>();
  sites.forEach((site,i) => {
    const neighbours = sites.map((other,j) => {
      const raw = other.x-site.x;
      const dx = raw-width*Math.round(raw/width), dy = other.y-site.y;
      return {j,dx,dy,distance:Math.hypot(2*dx/(site.stretch+other.stretch),dy)};
    }).filter(n => n.j!==i && n.distance<65).sort((a,b) => a.distance-b.distance);
    for (const {j,dx,dy} of neighbours.slice(0,2+Math.floor(random()*2))) {
      const key = Math.min(i,j)*sites.length+Math.max(i,j);
      if (drawn.has(key)) continue;
      drawn.add(key);
      const bend = (random()-0.5)*0.39;
      const mx = site.x+dx*0.42-dy*bend, my = site.y+dy*0.42+dx*bend/site.stretch;
      roads.moveTo(site.x,site.y);
      roads.quadraticCurveTo(site.x+dx*0.21,site.y+dy*0.16,mx,my);
      roads.lineTo(site.x+dx*0.74,site.y+dy*0.74);
      roads.lineTo(site.x+dx,site.y+dy);
    }
  });
  ctx.lineWidth = 0.64; ctx.strokeStyle = '#858585';
  for (const offset of [-width,0,width]) {
    ctx.setTransform(scale,0,0,scale,offset*scale,0);
    ctx.stroke(roads);
  }
}

function drawDetailPattern(ctx: CanvasRenderingContext2D, source: keyof typeof detailPatterns, random: () => number) {
  const { draw, count, background } = detailPatterns[source];
  ctx.fillStyle = background;
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
  const scale = ctx.canvas.width/512;
  const sites = Array.from({length:count}, () => {
    const x = random()*512;
    const latitude = Math.asin((random()-0.5)*1.88);
    const y = (0.5-latitude/Math.PI)*256;
    const stretch = 1/Math.cos(latitude);
    const angle = random()*2*Math.PI, size = 0.55+random()*0.58;
    const siteSeed = Math.floor(random()*0x100000000);
    return {x,y,stretch,angle,size,siteSeed};
  });
  if (source === 'ringWards' || source === 'domeClusters') drawCityRoads(ctx,sites,random,scale);
  for (const {x,y,stretch,angle,size,siteSeed} of sites) {
    // Replay the same vector site across the longitude seam. Stretch east-west
    // in the flat map so pivots and ring roads keep their proportions on the globe.
    const extent = 54*size*stretch;
    for (let wrap = Math.ceil((-x-extent)/512); wrap <= Math.floor((512-x+extent)/512); wrap++) {
      ctx.setTransform(scale*size*stretch,0,0,scale*size,(x+wrap*512)*scale,y*scale);
      ctx.rotate(angle);
      draw(ctx,seededRandom(siteSeed));
    }
  }
}

export function extractRaster(ctx: CanvasRenderingContext2D, y: number, w: number, h: number): Raster {
  const rgba = ctx.getImageData(0,y,w,h).data;
  const pixels = new Uint8Array(w*h);
  for (let i=0; i<pixels.length; i++) pixels[i] = rgba[i*4];
  return { width:w, height:h, pixels };
}

export function makePattern(source: Pattern, seed: number, rasterWidth: number): Raster {
  const canvas = document.createElement('canvas');
  canvas.width = rasterWidth; canvas.height = rasterWidth/2;
  const ctx = canvas.getContext('2d')!;
  const scale = rasterWidth/width;
  const random = seededRandom(seed), detail = seededRandom(seed ^ 0x62bf719);
  if (source !== 'rivers' && source !== 'canyons' && source !== 'transit') {
    drawDetailPattern(ctx,source,random);
    const raster = extractRaster(ctx,0,canvas.width,canvas.height);
    const { background, peakInk } = detailPatterns[source];
    const neutral = background === '#fff' ? 255 : 0;
    // Expand the authored marks to the full grayscale range, keeping partial
    // coverage on fine lines and antialiased edges at each resolution.
    const tones = Uint8Array.from({length:256}, (_,value) => {
      const coverage = Math.min(1,Math.abs(neutral-value)/peakInk);
      return Math.round(255*(neutral === 255 ? 1-coverage : coverage));
    });
    for (let i=0; i<raster.pixels.length; i++) raster.pixels[i] = tones[raster.pixels[i]];
    return raster;
  }
  const canyon = source === 'canyons';
  const network = source === 'transit' ? transitNetwork(random,detail) : null;
  const channels = network ? [] : drainage(random,detail,canyon);
  const shades = canyon ? ['#e0e0e0','#a8a8a8','#767676','#3b3b3b'] : ['#adadad','#808080','#474747','#242424'];
  ctx.fillStyle = network ? '#151515' : canyon ? '#e7e7e7' : '#ededed';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  // Batch all wrapped copies of each band before painting the next band.
  const tile = (draw: () => void) => {
    for (const dx of [-width,0,width]) for (const dy of [-height,0,height]) {
      ctx.setTransform(scale,0,0,scale,dx*scale,dy*scale);
      draw();
    }
  };
  if (network) {
    tile(() => {
      ctx.fillStyle = '#939393'; ctx.fill(network.parcels);
      ctx.lineJoin = 'bevel';
      ctx.strokeStyle = '#dedede'; ctx.lineWidth = 2.2; ctx.stroke(network.lines);
      ctx.strokeStyle = '#454545'; ctx.lineWidth = 0.9; ctx.stroke(network.lines);
      ctx.fillStyle = '#fff'; ctx.fill(network.platforms);
    });
  } else {
    channels.forEach((path,i) => {
      ctx.setTransform(scale,0,0,scale,0,canyon ? scale*0.2*i : 0);
      ctx.fillStyle = shades[i];
      ctx.fill(path);
    });
  }
  return extractRaster(ctx,0,canvas.width,canvas.height);
}
