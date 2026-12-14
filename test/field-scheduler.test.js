import assert from 'node:assert/strict';
import test from 'node:test';

import { createFieldScheduler, detectorKey } from '../src/bench/fieldScheduler.js';
import { SHOWN, trace } from '../src/physics.js';

const limits = { x: 540, y: 255 };
const laser = { id: 1, type: 'laser', x: -400, y: 0, angle: 0, power: 10, axis: 0, width: 10 };
const meter = (extra) => ({
  id: 9,
  type: 'detector',
  x: 400,
  y: 0,
  angle: 180,
  height: 76,
  clearDiameter: 10,
  ...extra,
});
const layout = (extra) => [laser, meter(extra)];

function harness(options) {
  const dispatched = [];
  const results = [];
  let idle = 0;
  const scheduler = createFieldScheduler({
    dispatch: (job) => dispatched.push(job),
    onResult: (result, job) => results.push({ result, job }),
    onIdle: () => idle++,
    ...options,
  });
  return { scheduler, dispatched, results, idle: () => idle };
}

test('every finished frame for the same detectors is shown, then the newest edit runs', () => {
  const { scheduler, dispatched, results } = harness();
  const a = layout(),
    b = layout(),
    c = layout();
  scheduler.request(a, limits);
  scheduler.request(b, limits);
  scheduler.request(c, limits);
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].parts, a);

  scheduler.complete(dispatched[0].id, 'A');
  assert.deepEqual(
    results.map((r) => r.result),
    ['A'],
  );
  assert.equal(dispatched.length, 2);
  assert.equal(dispatched[1].parts, c, 'only the newest waiting edit runs');

  scheduler.request(layout(), limits);
  scheduler.complete(dispatched[1].id, 'C');
  assert.deepEqual(
    results.map((r) => r.result),
    ['A', 'C'],
  );
  assert.equal(dispatched.length, 3);
  scheduler.complete(dispatched[2].id, 'D');
  assert.equal(results.length, 3);
  assert.equal(scheduler.pending, false);
});

test('a frame for a moved, added or removed detector is never shown', () => {
  for (const next of [
    layout({ x: 425 }),
    layout({ angle: 170 }),
    layout({ height: 90 }),
    layout({ clearDiameter: 20 }),
    layout({ id: 10 }),
    [...layout(), meter({ id: 10, y: 50 })],
  ]) {
    const { scheduler, dispatched, results } = harness();
    scheduler.request(layout(), limits);
    scheduler.request(next, limits);
    scheduler.complete(dispatched[0].id, 'old');
    assert.equal(results.length, 0);
    assert.equal(dispatched[1].parts, next);
    scheduler.complete(dispatched[1].id, 'new');
    assert.deepEqual(
      results.map((r) => r.result),
      ['new'],
    );
  }
});

test('tilting a mirror keeps the detector key', () => {
  const mirror = { id: 3, type: 'mirror', x: 0, y: 0, angle: 45, tip: 0, tilt: 0 };
  assert.equal(
    detectorKey([...layout(), mirror]),
    detectorKey([...layout(), { ...mirror, tip: 1.5, tilt: -0.5 }]),
  );
  assert.equal(detectorKey([laser, mirror]), '[]');
});

test('no detectors stops the work and ignores the running solve', () => {
  const { scheduler, dispatched, results, idle } = harness();
  scheduler.request(layout(), limits, { interactive: true });
  scheduler.request(layout(), limits);
  scheduler.request([laser], limits);
  assert.equal(idle(), 1);
  assert.equal(scheduler.pending, false);
  scheduler.complete(dispatched[0].id, 'late');
  assert.equal(results.length, 0);
  assert.equal(dispatched.length, 1);
});

test('dragging solves drafts and settles to full resolution after a pause', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { scheduler, dispatched, results } = harness({ settleMs: 120 });
  scheduler.request(layout(), limits, { interactive: true });
  assert.equal(dispatched[0].size, 128);
  assert.equal(dispatched[0].draft, true);

  t.mock.timers.tick(100);
  const latest = layout();
  scheduler.request(latest, limits, { interactive: true });
  t.mock.timers.tick(100);
  assert.equal(dispatched.length, 1, 'a newer drag step restarts the pause');

  scheduler.complete(dispatched[0].id, 'draft');
  assert.equal(results[0].job.draft, true);
  assert.equal(dispatched[1].size, 128);
  scheduler.complete(dispatched[1].id, 'draft 2');

  t.mock.timers.tick(20);
  assert.equal(dispatched.length, 3);
  assert.equal(dispatched[2].size, 512);
  assert.equal(dispatched[2].draft, false);
  assert.equal(dispatched[2].parts, latest);
  scheduler.complete(dispatched[2].id, 'full');
  assert.deepEqual(
    results.map((r) => r.result),
    ['draft', 'draft 2', 'full'],
  );

  t.mock.timers.tick(10_000);
  assert.equal(dispatched.length, 3, 'nothing runs once settled');
});

test('release settles at once and replaces a waiting draft', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { scheduler, dispatched } = harness();
  scheduler.request(layout(), limits, { interactive: true });
  const last = layout();
  scheduler.request(last, limits, { interactive: true });
  scheduler.settle();
  scheduler.complete(dispatched[0].id, 'draft');
  assert.equal(dispatched.length, 2);
  assert.equal(dispatched[1].size, 512);
  assert.equal(dispatched[1].parts, last);
  scheduler.complete(dispatched[1].id, 'full');

  scheduler.settle();
  t.mock.timers.tick(10_000);
  assert.equal(dispatched.length, 2, 'settling twice does not solve again');
});

test('a full request cancels the pending settle', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { scheduler, dispatched } = harness();
  scheduler.request(layout(), limits, { interactive: true });
  scheduler.complete(dispatched[0].id, 'draft');
  scheduler.request(layout(), limits);
  scheduler.complete(dispatched[1].id, 'full');
  t.mock.timers.tick(10_000);
  assert.deepEqual(
    dispatched.map((job) => job.size),
    [128, 512],
  );
});

test('a faster solver can drag at full resolution', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { scheduler, dispatched } = harness();
  scheduler.setFullInteractive(true);
  scheduler.request(layout(), limits, { interactive: true });
  assert.equal(dispatched[0].size, 512);
  assert.equal(dispatched[0].draft, false);
  scheduler.complete(dispatched[0].id, 'full');
  t.mock.timers.tick(10_000);
  assert.equal(dispatched.length, 1);
});

test('a failed solve still runs the newest edit', () => {
  const { scheduler, dispatched, results } = harness();
  scheduler.request(layout(), limits);
  scheduler.request(layout(), limits);
  scheduler.fail(dispatched[0].id);
  assert.equal(dispatched.length, 2);
  scheduler.complete(dispatched[0].id, 'stale message');
  assert.equal(results.length, 0);
  scheduler.complete(dispatched[1].id, 'ok');
  assert.equal(results.length, 1);
});

test('tracing only the shown rays draws the same beam and conserves power', () => {
  const mirror = { id: 3, type: 'mirror', x: 0, y: 0, angle: 135, tip: 0, tilt: 0.2 };
  const parts = [laser, mirror, meter({ x: 0, y: 200, angle: 270 })];
  const full = trace(parts);
  assert.ok(full.readings.get(9).detected > 5);
  const quick = trace(parts, undefined, SHOWN);
  assert.deepEqual(trace(parts, undefined, 1025), full);
  assert.equal(quick.segments.length, full.segments.length);
  for (const [i, segment] of quick.segments.entries()) {
    for (const key of Object.keys(segment)) {
      assert.ok(Math.abs(segment[key] - full.segments[i][key]) < 1e-9, key);
    }
  }
  const total = ({ readings, absorbed, escaped, truncated }) =>
    [...readings.values()].reduce((sum, r) => sum + r.detected, 0) +
    absorbed +
    escaped +
    truncated;
  assert.ok(Math.abs(total(quick) - 10) < 1e-9);
  assert.ok(Math.abs(total(full) - 10) < 1e-9);
  for (const samples of [2, 17, 20]) {
    const result = trace(parts, undefined, samples);
    assert.ok(result.segments.length >= 2);
    assert.ok(Math.abs(total(result) - 10) < 1e-9);
  }
});
