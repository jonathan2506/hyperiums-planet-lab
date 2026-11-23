// Run against an isolated Chrome debugging instance (see agro-browser-check.mjs).
// node scripts/moons-browser-check.mjs
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
const pages = await (await fetch(`${process.env.CHROME_DEBUG_URL || 'http://127.0.0.1:9225'}/json`)).json();
const ws = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
let seq = 0;
const pending = new Map(), errors = [];
ws.addEventListener('message', event => {
  const msg = JSON.parse(event.data);
  if (msg.id) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(msg.error) : p.resolve(msg.result); }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(a => a.value || a.description).join(' '));
});
function call(method, params = {}) { return new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
async function js(expression) {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function slider(key,value){
  await js(`(()=>{const input=document.getElementById('param-${key}');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${value});input.dispatchEvent(new Event('input',{bubbles:true}));})()`);await wait(250);
}
async function toggle(name){await js(`document.querySelector('input[aria-label="Enable ${name}"]').click()`);await wait(300);}
async function capture(path){
  const clip=await js(`(()=>{const r=document.querySelector('[data-planet="hero"]').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:Math.min(r.height,620),scale:1};})()`);
  const shot=await call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:false});
  if(path)writeFileSync(path,Buffer.from(shot.data,'base64'));return shot.data;
}
try{
  await call('Runtime.enable');await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:1100,deviceScaleFactor:1,mobile:false});
  for(const kind of ['agro','minero','techno']){
    await call('Page.navigate',{url:`http://127.0.0.1:5317/?type=${kind}`});
    for(let i=0;i<100;i++){if(await js('Boolean(window.__agroDebug?.frames>0)'))break;await wait(150);}
    await js(`document.querySelector('.motion-button').getAttribute('aria-pressed')==='false' && document.querySelector('.motion-button').click()`);await wait(400);
    const initial=await js('({...window.__agroDebug})'),without=await capture();
    await toggle('Moons');const one=await capture(`/tmp/moons-${kind}-one.png`);
    assert.notEqual(one,without,'Moon is visible');
    await slider('moonCount',2);const two=await capture(`/tmp/moons-${kind}-two.png`);assert.notEqual(one,two,'Second moon is visible');
    assert.equal(await js('window.__agroDebug.textures'),initial.textures,'No moon textures');
    assert.equal(await js('window.__agroDebug.geometries'),initial.geometries+1,'One shared small sphere');
    await toggle('Moons');assert.ok(await capture()===without,'Removing moons restores original view');
    await toggle('Moons');assert.ok(await capture()===two,'Re-enabling preserves the recipe');
    await toggle('Rings');await capture(`/tmp/moons-${kind}-rings.png`);
    assert.equal(await js('window.__agroDebug.shaderErrors'),0);
    const frame=await js('window.__agroDebug.frames');await wait(500);assert.equal(await js('window.__agroDebug.frames'),frame,'Paused moons idle');
    await js(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Randomize moons ↻').click()`);await wait(300);
    assert.ok(await js(`document.querySelector('input[aria-label="Enable Moons"]').checked`));
    // Hide preset previews so they cannot keep the loop running, then freeze
    // ground and weather. Only the moons should request animation frames.
    await js(`document.querySelector('.variation-section').style.display='none';document.querySelector('.performance-panel').style.display='none'`);
    await wait(400);
    await slider('rotationSpeed',0);await slider('cloudSpeed',0);
    const orbitStart=await capture(`/tmp/moons-${kind}-orbit-start.png`);
    const startFrames=await js('window.__agroDebug.frames');
    await js(`document.querySelector('.motion-button').click()`);await wait(5000);
    assert.ok(await js('window.__agroDebug.frames')>startFrames+5,'Moons animate with stationary terrain and weather');
    await js(`document.querySelector('.motion-button').click()`);await wait(800);
    const orbitLater=await capture(`/tmp/moons-${kind}-orbit-later.png`);
    assert.ok(orbitStart!==orbitLater,'Moon positions change visibly within five seconds');
    await wait(500);assert.ok(await capture()===orbitLater,'Pause freezes the exact orbital phase');
    await toggle('Moons');await js(`document.querySelector('.motion-button').click()`);await wait(300);
    const idle=await js('window.__agroDebug.frames');await wait(500);
    assert.equal(await js('window.__agroDebug.frames'),idle,'No active moons or surface motion means no continuous rendering');
    await toggle('Moons');await wait(300);
    await js(`window.scrollTo(0,document.documentElement.scrollHeight)`);await wait(1400);
    assert.equal(await js('window.__agroDebug.visibleViews'),0);
    const offscreen=await js('window.__agroDebug.frames');await wait(500);
    assert.equal(await js('window.__agroDebug.frames'),offscreen,'Offscreen moon orbits do not keep rendering');
    await js(`window.scrollTo(0,0)`);await wait(300);
    assert.ok(await js('window.__agroDebug.frames')>offscreen,'Orbits resume on return');
    await js(`document.querySelector('.motion-button').click()`);await wait(200);
    console.log('PASS',kind,'moon controls, independent motion, pause/resume, offscreen idle, resources and shaders');
  }
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await wait(300);
  assert.ok(await js('document.documentElement.scrollWidth<=window.innerWidth'),'Mobile fits viewport');
  const mobile=await call('Page.captureScreenshot',{format:'png'});writeFileSync('/tmp/moons-mobile.png',Buffer.from(mobile.data,'base64'));
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await call('Page.navigate',{url:'http://127.0.0.1:5317/?type=agro'});
  for(let i=0;i<100;i++){if(await js('Boolean(window.__agroDebug?.frames>0)'))break;await wait(150);}
  await toggle('Moons');
  assert.equal(await js(`document.querySelector('.motion-button').getAttribute('aria-pressed')`),'true','Reduced motion starts paused');
  const reduced=await js('window.__agroDebug.frames');await wait(600);
  assert.equal(await js('window.__agroDebug.frames'),reduced,'Reduced-motion moons stay still until explicitly resumed');
  assert.deepEqual(errors,[]);console.log('PASS no browser errors, mobile layout and reduced motion');
}finally{ws.close();}
