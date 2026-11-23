import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrameMonitor, estimateTextureBytes } from '../src/agro/performance.ts';

function harness() {
  let time = 0;
  const monitor = createFrameMonitor(() => time);
  return { monitor, at(value) { time = value; } };
}
test('counts rendered frames, separates CPU cost from cadence, reports tail latency', () => {
  const h = harness(); h.monitor.setActivity('animating');
  for (let i = 0; i < 30; i++) h.monitor.record(i * 1000 / 30, i * 1000 / 30 + 2);
  h.at(1000); const stats = h.monitor.sample();
  assert.equal(stats.fps, 30); assert.equal(stats.samples, 30);
  assert.ok(Math.abs(stats.frameP95 - 1000 / 30) < 1e-8);
  assert.equal(stats.cpuP95, 2); assert.equal(stats.slowFrames, 0);
  h.at(2000); const stall = h.monitor.sample();
  assert.equal(stall.fps, 0); assert.equal(stall.cpuMs, null);
  h.monitor.record(2010, 2014); h.at(3000);
  assert.equal(h.monitor.sample().slowFrames, 1, 'a stall across sampling windows is retained');
});
test('pause, hidden, offscreen and resume exclude idle time instead of showing low FPS', () => {
  for (const state of ['paused', 'hidden', 'offscreen', 'idle', 'context lost']) {
    const h = harness(); h.monitor.setActivity('animating'); h.monitor.record(10, 12);
    h.at(20); h.monitor.setActivity(state); h.monitor.record(30, 32);
    h.at(10000); const idle = h.monitor.sample();
    assert.equal(idle.activity, state); assert.equal(idle.fps, null); assert.equal(idle.cpuMs, null);
    h.monitor.setActivity('animating'); h.monitor.record(10020, 10022); h.monitor.record(10053, 10055);
    h.at(11000); const resumed = h.monitor.sample();
    assert.equal(resumed.frameP95, 33); assert.equal(resumed.slowFrames, 0);
  }
});
test('sampling storage stays bounded and short initial windows do not claim FPS', () => {
  const h = harness(); h.monitor.setActivity('animating');
  h.at(100); assert.equal(h.monitor.sample().fps, null);
  for (let i = 0; i < 10000; i++) h.monitor.record(100 + i * 33, 102 + i * 33);
  h.at(330100); const stats = h.monitor.sample();
  assert.equal(stats.samples, 240); assert.equal(stats.cpuP95, 2);
  assert.ok(stats.fps > 30 && stats.fps < 31);
});
test('RGBA texture estimates include exact mip chains, tiny rings and invalid dimensions', () => {
  assert.equal(estimateTextureBytes(512, 256, false), 524288);
  assert.equal(estimateTextureBytes(512, 256, true), 699052);
  assert.equal(estimateTextureBytes(256, 1, true), 2044);
  assert.equal(estimateTextureBytes(1, 1, true), 4);
  assert.equal(estimateTextureBytes(0, 2, true), 0);
  assert.equal(estimateTextureBytes(NaN, 2, true), 0);
});
