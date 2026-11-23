import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRenderLoop } from '../src/planet/renderLoop.ts';
import { rotationForElapsed } from '../src/planet/config.ts';

function harness() {
  let time = 0, id = 0;
  const pending = new Map(), renders = [];
  const loop = createRenderLoop({
    now: () => time,
    requestFrame: callback => { pending.set(++id, callback); return id; },
    cancelFrame: id => pending.delete(id),
    render: elapsed => renders.push({ time, elapsed }),
  });
  return { loop, pending, renders, frame(at) { time = at; const work = [...pending.values()]; pending.clear(); work.forEach(callback => callback(at)); }, setTime(at) { time = at; } };
}

test('30 FPS average cap preserves rotation at 60, 120, and 144 Hz', () => {
  for (const hz of [60, 120, 144]) {
    const h = harness(); h.loop.update({ visible: true, animated: true }); h.frame(0);
    for (let frame = 1; frame <= hz * 2; frame++) h.frame(frame * 1000 / hz);
    assert.equal(h.renders.length, 61, `${hz}Hz: initial image plus 60 frames over two seconds`);
    const rotation = h.renders.reduce((angle, frame) => angle + rotationForElapsed(frame.elapsed, 1), 0);
    assert.ok(Math.abs(rotation - 0.24) < 1e-10);
    assert.equal(h.pending.size, 1);
    h.loop.dispose(); assert.equal(h.pending.size, 0);
  }
});

test('paused previews render once, then have no scheduled callbacks; resize invalidates once', () => {
  const h = harness(); h.loop.update({ visible: true, animated: false }); h.frame(0);
  assert.equal(h.renders.length, 1); assert.equal(h.pending.size, 0);
  h.frame(1000); assert.equal(h.renders.length, 1);
  h.loop.invalidate(); h.loop.invalidate(); assert.equal(h.pending.size, 1);
  h.frame(1016); assert.equal(h.renders.length, 2); assert.equal(h.pending.size, 0);
  assert.equal(h.renders[1].elapsed, 0);
});

test('hidden previews do no work and resuming excludes time spent hidden or paused', () => {
  const h = harness(); h.loop.update({ visible: true, animated: true }); h.frame(0); h.frame(40);
  h.loop.update({ visible: false, animated: true });
  assert.equal(h.pending.size, 0);
  h.loop.invalidate(); h.frame(10000);
  assert.equal(h.renders.length, 2); assert.equal(h.pending.size, 0);
  h.loop.update({ visible: true, animated: true }); h.frame(10016);
  assert.equal(h.renders.length, 3); assert.equal(h.renders[2].elapsed, 0.016);
  h.loop.update({ visible: true, animated: false }); assert.equal(h.pending.size, 0);
  h.setTime(20000); h.loop.update({ visible: true, animated: true }); h.frame(20034);
  assert.ok(Math.abs(h.renders.at(-1).elapsed - 0.034) < 1e-10);
});

test('slow frames never cause catch-up render bursts; disposal prevents restart', () => {
  const h = harness(); h.loop.update({ visible: true, animated: true }); h.frame(0); h.frame(1000);
  assert.equal(h.renders.length, 2); assert.equal(h.renders[1].elapsed, 1);
  h.loop.dispose(); h.loop.invalidate(); h.loop.update({ visible: true, animated: true }); h.frame(2000);
  assert.equal(h.renders.length, 2); assert.equal(h.pending.size, 0);
});
