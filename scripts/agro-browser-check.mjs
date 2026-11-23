// Uses an isolated Chrome debugging instance, never the user's browser profile.
import { writeFileSync, mkdirSync } from 'node:fs';
const mode = process.argv[2] || 'capture';
const minero = process.argv[3] === 'minero';
const techno = process.argv[3] === 'techno';
const kind = minero ? 'minero' : techno ? 'techno' : 'agro';
const surfaceMaps = { agro:4, minero:3, techno:4 };
const expectedTextures = surfaceMaps[kind];
let expectedResidentTextures=expectedTextures;
const pages = await (await fetch('http://127.0.0.1:9225/json')).json();
const page = pages.find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener('open',resolve,{once:true}));
let seq = 0; const pending = new Map(); const errors = [];
ws.addEventListener('message',event => {
  const msg=JSON.parse(event.data);
  if(msg.id) { const p=pending.get(msg.id);pending.delete(msg.id);if(msg.error)p.reject(msg.error);else p.resolve(msg.result); }
  if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text);
  if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error') errors.push(msg.params.args.map(a=>a.value||a.description).join(' '));
});
function call(method,params={}) { return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));}); }
async function js(expression) {
  const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
  return r.result.value;
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
if(mode==='close'){await call('Browser.close');ws.close();process.exit(0);}
async function screenshot(name) {const r=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(`docs/${kind}/${name}.png`,Buffer.from(r.data,'base64'));}
await call('Runtime.enable');await call('Page.enable');
await call('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
await call('Page.navigate',{url:'about:blank'});await wait(200);
await call('Page.navigate',{url:`http://127.0.0.1:5317/?type=${kind}`});
for(let i=0;i<100;i++){if(await js(`Boolean(window.__agroDebug?.frames > 0 && document.querySelector('[data-planet="hero"]')?.getAttribute('aria-busy')==='false')`))break;await wait(150);}
if(!await js('Boolean(window.__agroDebug)'))throw new Error('Renderer did not initialize: '+errors.join('; '));
await js(`document.querySelector('.motion-button').getAttribute('aria-pressed') === 'false' && document.querySelector('.motion-button').click()`);
await wait(500);
mkdirSync(`docs/${kind}`,{recursive:true});
await screenshot('desktop');
console.log('Initial',await js('JSON.stringify(window.__agroDebug)'));
if(mode==='capture') { console.log('Errors',errors); ws.close();process.exit(0); }
function assert(value,message){if(!value)throw new Error(message);console.log('PASS',message);}
async function slider(key,value) {
  await js(`(()=>{const e=document.getElementById('param-${key}');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${value});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(180);
}
const initial=await js('window.__agroDebug');
assert(initial.shaderErrors===0,'Shaders compile without errors');
assert(initial.textures===expectedTextures,`Views share exactly ${expectedTextures} GPU textures`);
assert(initial.kind===kind,'Correct production type is active');
assert(Math.abs(initial.planetScale-(minero?0.9:techno?0.8:1))<1e-8,'Documented relative planet size is applied');
assert(await js(`Array.from(document.querySelectorAll('img')).every(i=>i.complete && i.naturalWidth>0)`),'Preview images load');
if(techno){
  assert(Number(await js(`document.getElementById('param-population').value`))===0.88,'Techno defaults to dense settlement');
  assert(await js(`!document.getElementById('param-seaLevel')`),'Dry Techno has no water control');
  assert(await js(`document.querySelector('.type-tabs a[aria-current="page"]').textContent.includes('Techno')`),'Techno navigation is active');
}
if(minero){assert(await js(`!document.getElementById('param-seaLevel')`),'Dry worlds have no water control');assert(await js(`document.querySelector('input[aria-label="Enable Dust haze"]').checked`),'Minero enables dust haze by default');}
assert(initial.geometries===1,'Views share one sphere');
const frame=initial.frames;await wait(600);assert(await js('window.__agroDebug.frames')===frame,'Paused scene schedules no continuous renders');
async function heroPixels() {
  const clip=await js(`(()=>{const r=document.querySelector('[data-planet="hero"]').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:1};})()`);
  return (await call('Page.captureScreenshot',{format:'png',clip})).data;
}
const before=await heroPixels();
if(kind==='agro'){
  const waterLevel=Number(await js(`document.getElementById('param-seaLevel').value`));
  assert(waterLevel===0.2,'Agro defaults to land-rich forested terrain');
  assert(await js(`document.getElementById('param-seaLevel').min==='0' && document.getElementById('param-seaLevel').max==='0.71'`),'Water slider spans dry land to the calibrated Earth-like maximum');
  const cloudToggle=await js(`document.querySelector('input[aria-label="Enable Clouds"]').checked`);
  if(cloudToggle)await js(`document.querySelector('input[aria-label="Enable Clouds"]').click()`);
  const waterViews=[];
  for(const [label,value] of [['dry',0],['default',waterLevel],['maximum',0.71]]){
    await slider('seaLevel',value);waterViews.push(await heroPixels());
    await screenshot(`water-${label}`);
  }
  assert(new Set(waterViews).size===3,'Dry, default and maximum water produce distinct surfaces');
  await slider('seaLevel',waterLevel);
  if(cloudToggle)await js(`document.querySelector('input[aria-label="Enable Clouds"]').click()`);
}
if(!minero){
  const coverage=Number(await js(`document.getElementById('param-clouds').value`));
  const strength=Number(await js(`document.getElementById('param-stormStrength').value`));
  await slider('clouds',0.65);
  const weather=[];
  for(const value of [0,0.5,1]){
    await slider('stormStrength',value);weather.push(await heroPixels());
    await screenshot(`cloud-storm-${value}`);
  }
  assert(new Set(weather).size===3,'Calm, blended and stormy clouds produce distinct rendered weather');
  assert(await js('window.__agroDebug.textures')===expectedResidentTextures,'Weather blending adds no GPU textures');
  await slider('clouds',0);const clear=await heroPixels();
  await slider('stormStrength',0);
  assert(await heroPixels()===clear,'Zero coverage removes clouds and their shading at any storm strength');
  await slider('clouds',coverage);await slider('stormStrength',strength);
}else{
  assert(await js(`!document.getElementById('param-stormStrength')`),'Minero dust is independent of the cloud storm control');
}
await slider('twilight',0.03);const hard=await heroPixels();
await slider('twilight',0.6);const soft=await heroPixels();
assert(hard!==soft,'Day/night softness changes the rendered transition');
await screenshot('soft-twilight');await slider('twilight',0.32);
if(minero){
  async function surface(id){
    await js(`(()=>{const e=document.getElementById('surface-texture');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'${id}');e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    for(let i=0;i<70;i++){if(await js(`window.__agroDebug.surfaceId==='${id}'`))return;await wait(100);}
    throw new Error('Surface did not load: '+id);
  }
  const seed=await js(`document.getElementById('planet-seed').value`);
  await surface('mars');const mars=await heroPixels();
  assert(mars!==before,'Mars-like map changes the rendered terrain');
  assert(await js(`document.getElementById('planet-seed').value`)===seed,'Changing surface preserves planet parameters');
  expectedResidentTextures++;
  assert(await js('window.__agroDebug.textures')===expectedResidentTextures,'Alternative adds one shared GPU texture');
  await screenshot('mars-surface');
  await surface('original');await surface('mars');
  assert(await js('window.__agroDebug.textures')===expectedResidentTextures,'Switching cached surfaces does not allocate duplicates');
}
const populated=await heroPixels();
await slider('population',0);
assert(await js(`document.getElementById('param-population').value`)==='0','Population slider updates React state');
await screenshot('population-zero');
const dark=await heroPixels();
await slider('population',1);await screenshot('population-high');
assert(populated!==dark,'Population update changes rendered pixels');
const toggles=['Surface & ice',minero?'Dust haze':'Clouds','City lights','Atmosphere'];
for(const label of toggles){
  const previous=await js(`document.querySelector('input[aria-label="Enable ${label}"]').checked`);
  await js(`document.querySelector('input[aria-label="Enable ${label}"]').click()`);await wait(120);
  assert(await js(`document.querySelector('input[aria-label="Enable ${label}"]').checked`)!==previous,`${label} layer toggles`);
  await js(`document.querySelector('input[aria-label="Enable ${label}"]').click()`);
}
const iceMax = {agro:0.41,minero:0.35,techno:0.55}[kind];
assert(Number(await js("document.getElementById('param-ice').max"))===iceMax,'Polar ice slider uses the planet type maximum');
for(const [key,value] of [...(minero?[['mineralContrast',1.6],['dustTint',0.8]]:techno?[]:[['seaLevel',0.68]]),['ice',iceMax],['clouds',0.85],['cloudPhase',0.4],['sunAngle',100],['hue',minero?0.05:0.15],['terrainWarp',0.75]]) {
  await slider(key,value);assert(Number(await js(`document.getElementById('param-${key}').value`))===value,`${key} control updates`);
}
await js(`document.querySelector('button[aria-label="Edit ${minero?'Cinder':techno?'Vesper':'Pelagic'}"]').click()`);await wait(180);
assert(await js(`document.getElementById('planet-seed').value`)===(minero?'83':techno?'113':'43'),'Preset loads seed and parameters');
await slider('ice',iceMax);await js(`document.querySelector('.text-button').click()`);await wait(180);
assert(await js(`document.getElementById('param-ice').value`)===(minero?'0.03':'0.08'),'Reset restores selected preset');
await js(`document.querySelector('button[aria-label="Edit ${minero?'Ferrum':techno?'Nexus':'Verdant'}"]').click()`);await wait(200);
await js('window.scrollTo(0,550)');await wait(300);await screenshot('variations');
assert(await js('window.__agroDebug.textures')===expectedResidentTextures,'Scrolling does not allocate per-planet textures');
await js('window.scrollTo(0,0)');
await js(`document.querySelector('.motion-button').click()`);await wait(120);
const moving=await js('window.__agroDebug.frames');await wait(1100);const elapsed=await js('window.__agroDebug.frames')-moving;
assert(elapsed>0&&elapsed<=36,`Animation runs at capped rate (${elapsed} frames / 1.1s)`);
await js(`document.querySelector('.motion-button').click()`);await wait(150);
if(!minero){
  await slider('rotationSpeed',0);await slider('cloudSpeed',0.4);
  const stationaryGlobe=await heroPixels();
  await js(`document.querySelector('.motion-button').click()`);await wait(1200);
  await js(`document.querySelector('.motion-button').click()`);await wait(150);
  assert(await heroPixels()!==stationaryGlobe,'Cloud drift 0.40 moves weather independently of a stationary globe');
  await slider('cloudSpeed',0);
  await js(`document.querySelector('.motion-button').click()`);await wait(150);
  // Other visible preset thumbnails keep the shared renderer active. Check
  // this planet's pixels, rather than the whole renderer's frame count.
  const stillPlanet=await heroPixels();await wait(450);
  assert(await heroPixels()===stillPlanet,'Zero spin and zero drift hold the active planet still');
  await js(`document.querySelector('.motion-button').click()`);await wait(100);
  await slider('rotationSpeed',0.3);await slider('cloudSpeed',0.4);
}
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await wait(300);await screenshot('mobile');
assert(await js('document.documentElement.scrollWidth <= window.innerWidth'),'Mobile layout has no horizontal overflow');
await js(`document.querySelector('.controls').scrollIntoView()`);await wait(300);await screenshot('mobile-controls');
assert(await js('window.__agroDebug.visibleViews')===0,'Offscreen planets are culled');
await call('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});await js('window.scrollTo(0,0)');await wait(300);
await js(`document.querySelector('input[aria-label="Enable Rings"]').click()`);await wait(200);
assert(await js('window.__agroDebug.textures')===expectedResidentTextures+1,'Ringed previews share one additional radial texture');
assert(await js('window.__agroDebug.geometries')===3,'Ringed previews share one annulus geometry');
const ringed=await heroPixels();
assert(await js(`document.getElementById('param-ringWidth').min`)==='0.62','Ring width starts at 0.62 planet radii');
assert(await js(`!document.getElementById('param-ringOpacity')`),'Ring opacity is fixed');
await slider('ringWidth',1.2);
assert(await heroPixels()!==ringed,'Ring width updates the rendered annulus');
await screenshot('rings');
assert(await js(`!document.querySelector('#param-ringTilt, #param-ringAngle')`),'Ring settings omit system orientation controls');
await slider('sunAngle',115);await screenshot('rings-shadow');
await js(`document.querySelector('input[aria-label="Enable Rings"]').click()`);await wait(200);
const unringed=await heroPixels();
await js(`document.querySelector('input[aria-label="Enable Rings"]').click()`);await wait(200);
assert(await heroPixels()!==unringed,'Ring toggle changes rendered pixels');
assert(await js('window.__agroDebug.textures')===expectedResidentTextures+1,'Repeated ring toggles reuse the same texture');
await js(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Randomize rings')).click()`);await wait(200);
assert(await js(`document.querySelector('input[aria-label="Enable Rings"]').checked`),'Randomize rings enables the generated recipe');
assert(await js('window.__agroDebug.shaderErrors')===0,'Ring and planet shaders compile without errors');
assert(errors.length===0,`No browser errors: ${errors.join('; ')}`);
console.log('Final',await js('JSON.stringify(window.__agroDebug)'));ws.close();
