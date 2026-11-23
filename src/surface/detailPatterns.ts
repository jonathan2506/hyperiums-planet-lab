// Local distances use the same 512 × 256 design space as the drainage and transit maps.
type Pen = CanvasRenderingContext2D;
type Random = () => number;
const turn = Math.PI * 2;

function gray(value: number) {
  return `rgb(${value},${value},${value})`;
}

function disc(ctx: Pen, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x,y,radius,0,turn);
  ctx.fill();
}

function arc(ctx: Pen, x: number, y: number, radius: number, start = 0, end = turn) {
  ctx.beginPath();
  ctx.arc(x,y,radius,start,end);
  ctx.stroke();
}

function stripFields(ctx: Pen, random: Random) {
  // Each hedgerow encloses several strips of different crops or harvest stages.
  const bands = 2 + Math.floor(random()*3);
  let y = -bands*1.4;
  for (let row = 0; row < bands; row++) {
    const depth = 1.5 + random()*2.5;
    const plots = 2 + Math.floor(random()*4);
    let x = -plots*2 + random()*3;
    for (let col = 0; col < plots; col++) {
      const length = 2.2 + random()*4;
      ctx.fillStyle = gray(129 + Math.floor(random()*75));
      ctx.fillRect(x,y,length,depth);
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      for (let furrow = 0.7; furrow < depth; furrow += 1) ctx.fillRect(x,y+furrow,length,0.25);
      x += length + 0.45;
    }
    y += depth + 0.65;
  }
}

function pivotFarms(ctx: Pen, random: Random) {
  const radius = 1.8 + random()*1.35;
  const pitch = 2*radius + 0.7;
  const cols = 2 + Math.floor(random()*3);
  for (let j = 0; j < 2; j++) for (let i = 0; i < cols; i++) {
    if (random() < 0.16) continue;
    const x = (i-(cols-1)/2)*pitch, y = (j-0.5)*pitch;
    const start = random()*turn, end = start + turn*(0.70+0.30*random());
    ctx.fillStyle = gray(128+Math.floor(70*random()));
    ctx.beginPath(); ctx.moveTo(x,y); ctx.arc(x,y,radius,start,end); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e2e2e2'; ctx.lineWidth = 0.4;
    arc(ctx,x,y,radius*0.63,start,end);
  }
}

type Junction = { x: number; y: number };

function sideStreet(ctx: Pen, a: Junction, b: Junction, bend: number) {
  const dx = b.x-a.x, dy = b.y-a.y;
  ctx.beginPath();
  ctx.moveTo(a.x,a.y);
  ctx.lineTo(a.x+0.38*dx-bend*dy,a.y+0.38*dy+bend*dx);
  ctx.lineTo(b.x,b.y);
  ctx.stroke();
}

function ringWards(ctx: Pen, random: Random) {
  const radius = 6+random()**1.5*12;
  const spokes = 7+Math.floor(random()*6);
  const belts = 2+Math.floor(random()*3);
  const aspect = 0.5+random()*0.48;
  const rim = Array.from({length:spokes}, (_,i) => {
    const angle = turn*(i+random()*0.76)/spokes;
    const reach = radius*(0.67+random()*0.55);
    return {x:Math.cos(angle)*reach, y:Math.sin(angle)*reach*aspect};
  });
  // Successive road belts grew around an older, off-centre district.
  const core = {x:radius*(random()-0.5)*0.7, y:radius*(random()-0.5)*0.45};
  let inner = rim.map(() => core);
  for (let belt = 0; belt < belts; belt++) {
    const outer = rim.map(p => {
      const t = (belt+0.85+random()*0.25)/belts;
      return {x:core.x+(p.x-core.x)*t+(random()-0.5)*1.5, y:core.y+(p.y-core.y)*t+(random()-0.5)*1.5};
    });
    for (let i = 0; i < spokes; i++) {
      const j = (i+1)%spokes;
      if (random() > (belt === 0 ? 0.03 : 0.14)) {
        ctx.strokeStyle = gray(104+Math.floor(random()*83));
        ctx.lineWidth = 0.48+random()*0.58;
        sideStreet(ctx,outer[i],outer[j],(random()-0.64)*0.18);
      }
      if (random() < 0.59) {
        ctx.strokeStyle = '#959595'; ctx.lineWidth = 0.52;
        sideStreet(ctx,inner[i],outer[random()<0.28 ? j : i],(random()-0.5)*0.48);
      }
      if (random() < 0.45) {
        // Blocks follow their street frontage, leaving narrow alleys between roofs.
        ctx.save();
        ctx.translate((outer[i].x+inner[i].x)/2,(outer[i].y+inner[i].y)/2);
        ctx.rotate(Math.atan2(outer[j].y-outer[i].y,outer[j].x-outer[i].x));
        ctx.fillStyle = gray(100+Math.floor(random()*68));
        ctx.fillRect(-1.2,0,1.4+random()*1.8,0.65+random()*0.75);
        ctx.restore();
      }
    }
    inner = outer;
  }
}

function domeClusters(ctx: Pen, random: Random) {
  const count = 6+Math.floor(random()*8);
  const nodes = [{x:0,y:0,r:2.4+random()*2.8}];
  for (let i = 1; i < count; i++) {
    const parent = nodes[Math.floor(random()*nodes.length)];
    const r = 1.1+random()**1.8*3.8;
    const distance = parent.r+r+1.8+random()*6;
    const angle = random()*turn;
    const node = {x:parent.x+distance*Math.cos(angle), y:parent.y+distance*Math.sin(angle),r};
    if (Math.hypot(node.x,node.y)>43 || nodes.some(p => Math.hypot(p.x-node.x,p.y-node.y)<(r+p.r)*0.9)) continue;
    ctx.strokeStyle = '#a5a5a5'; ctx.lineWidth = 0.8;
    sideStreet(ctx,parent,node,(random()-0.5)*0.42);
    // A second route joins neighbouring branches into enclosed city blocks.
    const nearest = nodes.filter(p => p!==parent).sort((a,b) =>
      Math.hypot(node.x-a.x,node.y-a.y)-Math.hypot(node.x-b.x,node.y-b.y))[0];
    if (nearest && Math.hypot(node.x-nearest.x,node.y-nearest.y)<17) {
      ctx.strokeStyle = '#717171'; ctx.lineWidth = 0.52;
      sideStreet(ctx,node,nearest,(random()-0.5)*0.56);
    }
    nodes.push(node);
  }
  for (const {x,y,r} of nodes) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(random()*turn); ctx.scale(1,0.62+random()*0.36);
    ctx.fillStyle = gray(60+Math.floor(random()*62));
    disc(ctx,0,0,r*0.77);
    ctx.lineWidth = 0.55+random()*0.5; ctx.strokeStyle = '#c7c7c7';
    arc(ctx,0,0,r,0.2+random()*0.6,turn-random()*0.6);
    ctx.fillStyle = '#999';
    ctx.fillRect(-r*0.65,-r*1.14,r*0.84,0.6+random()*0.8);
    ctx.fillRect(r*0.48,r*0.18,r*(0.65+random()),0.65);
    ctx.restore();
  }
}

export const detailPatterns = {
  stripFields: { draw:stripFields, peakInk:126, count:105, background:'#fff' },
  pivotFarms: { draw:pivotFarms, peakInk:127, count:85, background:'#fff' },
  ringWards: { draw:ringWards, peakInk:188, count:56, background:'#000' },
  domeClusters: { draw:domeClusters, peakInk:199, count:49, background:'#000' },
};

export function detailPattern(source: string) {
  return Object.hasOwn(detailPatterns,source) ? detailPatterns[source as keyof typeof detailPatterns] : undefined;
}
