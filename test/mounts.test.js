import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze, sag } from '../src/design/optics.js';
import { check, designs, example, positions } from '../src/design/prescriptions.js';
import { carrierWidth, mountingPlan, pitch } from '../src/design/mounts.js';
import {
  stageMembers,
  exercise,
  adjust,
  toggle,
  installed,
  dial,
  alignmentReport,
} from '../src/design/stages.js';

const layout = (d) => mountingPlan(d.elements, analyze(d.elements, d), d);
const lenses = (plan) => plan.groups.flatMap((g) => g.parts).filter((s) => s.kind === 'lens');

test('rail bolts fall on the 25 mm pattern and carriers clear one another', () => {
  assert.equal(pitch, 25);
  for (const name of Object.keys(designs)) {
    const { left, right, height, groups } = layout(example(name));
    assert.equal(left / pitch, Math.floor(left / pitch));
    assert.equal(right / pitch, Math.ceil(right / pitch));
    assert.ok(groups[0].x - left > carrierWidth / 2 + 5);
    assert.ok(right - groups.at(-1).x > carrierWidth / 2 + 5);
    for (const [i, g] of groups.entries()) {
      assert.ok(height - g.drop > 30);
      if (i) assert.ok(g.x - groups[i - 1].x >= carrierWidth);
    }
  }
});
test('the triplet stage, laser exit and screen follow the optical prescription', () => {
  const design = example('Air-spaced triplet');
  const result = analyze(design.elements, design);
  const plan = mountingPlan(design.elements, result);
  const [a, b, c] = lenses(plan);
  assert.equal(plan.groups.length, 5);
  assert.equal(plan.beamRadius, 11);
  assert.equal(plan.source, plan.groups[0].x + 34);
  assert.equal(plan.screen, result.length + result.plane);
  assert.equal(plan.groups.at(-1).x - 2, plan.screen);
  assert.equal(a.pivot, 4);
  assert.deepEqual(a.stages, ['shiftZ', 'shiftY']);
  assert.equal(b.x, positions(design.elements)[1] + (4 + sag(-42, 13.5) + sag(49, 13.5)) / 2);
  design.elements[0].gap += 20;
  design.sensor = 75;
  const next = layout(design);
  const [a1, b1, c1] = lenses(next);
  assert.equal(a1.x, a.x);
  assert.ok(Math.abs(b1.x - b.x - 20) < 1e-10);
  assert.ok(Math.abs(c1.x - c.x - 20) < 1e-10);
  assert.equal(next.screen, 77 + 75);
  assert.equal(next.source, plan.source);
});
test('cemented lenses use one carrier and adjacent retaining cells clear each other', () => {
  const plan = layout(example('Cemented doublet'));
  const [a, b] = plan.groups[1].parts;
  assert.equal(plan.groups.length, 3);
  assert.ok(a.x + a.depth / 2 < b.x - b.depth / 2);
  assert.equal(plan.groups[1].drop, Math.max(a.r, b.r) + 8);
});
test('manual focus outside the rail keeps a virtual screen without extending the board', () => {
  const design = example('Positive singlet');
  design.sensor = 5000;
  const plan = layout(design);
  assert.equal(plan.screen, 5007);
  assert.equal(plan.groups.length, 2);
  assert.ok(plan.right < 100);
});

test('a cemented group tilts together on one four-axis stage', () => {
  const design = example('Cemented doublet');
  const pair = stageMembers(design.elements, 1);
  assert.equal(pair.length, 2);
  for (const e of pair) Object.assign(e, { tip: 1, tilt: 2, shiftY: 1.3, shiftZ: -0.5 });
  const plan = layout(design);
  assert.equal(lenses(plan).length, 1);
  assert.deepEqual(plan.centers, [6, 6]);
  assert.equal(lenses(plan)[0].shiftZ, -0.5);
  assert.deepEqual(lenses(plan)[0].stages, ['shiftZ', 'shiftY', 'tip', 'tilt']);
  assert.ok(Math.abs(plan.beamRadius - 11) < 1e-9);
  design.elements[0].gap = 30;
  assert.equal(stageMembers(design.elements, 1).length, 1);
  assert.equal(lenses(layout(design)).length, 2);
});

test('a tilted exit window must clear the screen even when its vertex is upstream', () => {
  const design = example('Positive singlet');
  design.sensor = 0.5;
  Object.assign(design.elements[0], { r2: 0 });
  assert.equal(check(design), null);
  design.elements[0].tilt = 5;
  assert.match(check(design), /image plane/);
  design.sensor = 1.5;
  assert.equal(check(design), null);
});

test('a visitor must mount, center, level and focus, even with all dials at zero', () => {
  const d = example(exercise);
  const p = d.elements[0];
  const report = () => alignmentReport(d, analyze(d.elements, d));
  assert.equal(check(d), null);
  assert.ok(report().center > 1 && report().angle > 1 && !report().done);
  const before = layout(d);
  adjust(d, 0, 'tip', 1.6);
  assert.equal(p.tip, -1.6);
  toggle(d, 0, 'tip');
  toggle(d, 0, 'tilt');
  const after = layout(d);
  assert.equal(after.groups[1].drop - before.groups[1].drop, 16);
  assert.equal(dial(p, 'shiftZ'), 0);
  for (const key of installed([p])) adjust(d, 0, key, -p.seat[key]);
  assert.equal(check(d), null);
  assert.equal(report().center, 0);
  assert.equal(report().angle, 0);
  assert.equal(report().done, false);
  d.sensor = 22.2;
  assert.equal(report().done, true);
  toggle(d, 0, 'tip');
  assert.equal(p.tip, p.seat.tip);
  assert.equal(report().done, false);
  toggle(d, 0, 'tip');
  assert.equal(dial(p, 'tip'), 0);
  assert.equal(report().done, false);
  assert.equal(check({ ...d, sensor: null }), 'Set the screen distance manually.');
});

test('independent stage stacks persist across export, removal and cemented-group edits', () => {
  const d = example('Cemented doublet');
  toggle(d, 1, 'tip');
  adjust(d, 0, 'tip', 2.4);
  for (const e of d.elements) assert.equal(e.tip, 2.4);
  toggle(d, 'emitter', 'tilt');
  adjust(d, 'emitter', 'tilt', 1.6);
  toggle(d, 'screen', 'shiftY');
  adjust(d, 'screen', 'shiftY', -1.3);
  const data = JSON.parse(JSON.stringify(d));
  assert.equal(check(data), null);
  const plan = layout(data);
  assert.deepEqual(plan.groups[0].parts[0].stages, ['tilt']);
  assert.deepEqual(plan.groups.at(-1).parts[0].stages, ['shiftY']);
  assert.equal(lenses(plan).length, 1);
  toggle(data, 0, 'tip');
  for (const e of data.elements) assert.equal(e.tip, 0);
  assert.equal(data.emitter.tilt, 1.6);
  assert.equal(data.screen.shiftY, -1.3);
  toggle(data, 'screen', 'tip');
  assert.deepEqual(data.screen.stages, ['shiftY']);
});
test('invalid terminal offsets and stacks cannot enter the workbench', () => {
  const d = example('Positive singlet');
  for (const screen of [
    null,
    [],
    { tip: 1 },
    { shiftZ: NaN },
    { stages: ['tip'] },
    { stages: ['shiftY', 'shiftY'] },
    { stages: [], shiftY: 1 },
  ]) {
    assert.ok(check({ ...d, screen }));
  }
  for (const emitter of [
    { tilt: 6 },
    { tip: null },
    { shiftY: '2' },
    { stages: ['abc'] },
    { seat: { tilt: Infinity } },
  ])
    assert.ok(check({ ...d, emitter }));
});

test('old four-axis prescriptions keep their corrections when converted to modules', () => {
  const design = example('Positive singlet');
  const p = design.elements[0];
  Object.assign(p, { stage: true, tip: 1, tilt: 2, shiftY: 3, shiftZ: 4 });
  assert.equal(check(design), null);
  assert.equal(installed([p]).length, 4);
  toggle(design, 0, 'shiftY');
  assert.equal(p.shiftY, 0);
  assert.equal(p.tilt, 2);
  assert.deepEqual(p.stages, ['shiftZ', 'tip', 'tilt']);
  assert.equal(check(design), null);
});
