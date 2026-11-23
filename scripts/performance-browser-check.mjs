// Run against an isolated Chrome debugging instance (see agro-browser-check.mjs).
// APP_URL=http://127.0.0.1:5317 node scripts/performance-browser-check.mjs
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
async function until(expression) {
  for (let n = 0; n < 100; n++) { if (await js(expression)) return; await wait(100); }
  throw new Error(`Timed out: ${expression}`);
}
const metric = label => js(`(()=>{const d=Array.from(document.querySelectorAll('.performance-panel dt')).find(e=>e.textContent===${JSON.stringify(label)});return d?.nextElementSibling?.textContent;})()`);
async function click(label) { await js(`Array.from(document.querySelectorAll('.performance-panel button')).find(e=>e.textContent===${JSON.stringify(label)}).click()`); }
try {
  await call('Runtime.enable'); await call('Page.enable');
  for (const kind of ['agro', 'minero', 'techno']) {
    await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1100, deviceScaleFactor: 1, mobile: false });
    await call('Page.navigate', { url: `${process.env.APP_URL || 'http://127.0.0.1:5317'}/?type=${kind}` });
    await until(`window.__agroDebug?.kind==='${kind}' && window.__agroDebug.frames > 5 && document.querySelector('.performance-state').textContent!=='Waiting for renderer'`);
    await wait(1600);
    assert.notEqual(await metric('Rendered FPS'), '— / 30');
    assert.notEqual(await metric('CPU render · p95'), '—');
    assert.equal(await js('window.__agroDebug.shaderErrors'), 0);
    await js(`document.querySelector('.motion-button').click()`);
    await wait(1300);
    const frames = await js('window.__agroDebug.frames'); await wait(1200);
    assert.equal(await js('window.__agroDebug.frames'), frames, 'monitoring does not render paused scenes');
    assert.equal(await js(`document.querySelector('.performance-state').textContent`), 'paused');
    assert.equal(await metric('Rendered FPS'), '— / 30');
    await js(`document.querySelector('.performance-details').open=true`); await wait(1200);
    await click('Save baseline');
    assert.match(await js(`document.querySelector('.performance-comparison').textContent`), /0 calls/);
    // Exercise the actual download handler while capturing its Blob, without writing downloads.
    await js(`window.__reportPromise=null;window.__createURL=URL.createObjectURL;URL.createObjectURL=(blob)=>{window.__reportPromise=blob.text();return window.__createURL(blob)};window.__anchorClick=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){};`);
    await click('Export report');
    const report = JSON.parse(await js('window.__reportPromise'));
    assert.equal(report.current.kind, kind); assert.equal(report.current.targetFps, 30); assert.ok(report.baseline);
    assert.ok(report.current.textureBytes > 0); assert.ok(report.current.geometryBytes > 0);
    await js('URL.createObjectURL=window.__createURL;HTMLAnchorElement.prototype.click=window.__anchorClick');
    await click('Clear baseline'); assert.equal(await js(`!!document.querySelector('.performance-comparison')`), false);
    console.log('PASS', kind, { textureBytes: report.current.textureBytes, drawCalls: report.current.drawCalls, triangles: report.current.triangles, programs: report.current.programs });
    if (kind === 'agro') {
      const capture = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync('/tmp/planet-performance-desktop.png', Buffer.from(capture.data, 'base64'));
      await js(`document.querySelector('.performance-details').open=false;document.querySelector('.motion-button').click()`);
      await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await js(`document.querySelector('.controls').scrollIntoView()`);
      await wait(1500);
      assert.equal(await js(`document.querySelector('.performance-state').textContent`), 'offscreen');
      const idleFrames = await js('window.__agroDebug.frames'); await wait(1100);
      assert.equal(await js('window.__agroDebug.frames'), idleFrames);
      await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await js(`window.scrollTo(0,0)`); await wait(1600);
      assert.equal(await js('document.documentElement.scrollWidth <= window.innerWidth'), true, 'no mobile horizontal overflow');
      assert.match(await metric('Drawing buffer / DPR'), /585 × 1266 \/ 1.5/);
      const mobile = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync('/tmp/planet-performance-mobile.png', Buffer.from(mobile.data, 'base64'));
    }
  }
  assert.deepEqual(errors, []); console.log('PASS no browser exceptions or console errors');
} finally { ws.close(); }
