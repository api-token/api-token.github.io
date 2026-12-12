import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze, sag } from '../src/design/optics.js';
import { check, designs, example, positions } from '../src/design/prescriptions.js';
import { carrierWidth, mountingPlan, pitch, stageMembers } from '../src/design/mounts.js';

const layout = (d) => mountingPlan(d.elements, analyze(d.elements, d));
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
  assert.equal(a.stage, true);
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
  assert.equal(plan.groups[1].drop, Math.max(a.r, b.r) + 4);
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
  assert.equal(lenses(plan)[0].stage, true);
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
