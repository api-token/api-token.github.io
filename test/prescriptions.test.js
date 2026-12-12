import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze } from '../src/design/optics.js';
import { check, designs, example, positions, shape, shapes } from '../src/design/prescriptions.js';

test('the six lens types have usable default surfaces and correct names', () => {
  const design = example('Positive singlet');
  for (const [name, element] of Object.entries(shapes)) {
    assert.equal(shape(element), name);
    assert.equal(check({ ...design, elements: [element] }), null);
  }
});
test('all presets survive JSON export and agree on vertex positions and image plane', () => {
  for (const name of Object.keys(designs)) {
    const design = JSON.parse(JSON.stringify(example(name)));
    assert.equal(check(design), null);
    const result = analyze(design.elements, design);
    const vertices = positions(design.elements);
    const axis = result.rays[0].points;
    for (const [i, x] of vertices.entries()) {
      assert.equal(axis[2 * i + 1][0], x);
      assert.equal(axis[2 * i + 2][0], x + design.elements[i].thickness);
    }
    assert.equal(axis.at(-1)[0], result.length + result.plane);
    assert.equal(result.spotRadii.length / 1024, result.throughput);
    assert(
      Math.abs(
        Math.sqrt(result.spotRadii.reduce((s, r) => s + r * r, 0) / result.spotRadii.length) -
          result.rms,
      ) < 1e-12,
    );
  }
});
test('the editor rejects impossible or unusable imported designs', () => {
  const design = example('Air-spaced triplet');
  for (const alternative of [
    null,
    {},
    { ...design, wavelength: 810 },
    { ...design, aperture: 0 },
    { ...design, elements: [null] },
    { ...design, elements: Array(13).fill(shapes.Window) },
    { ...design, elements: [shapes['Plano-concave']], sensor: 0.5 },
  ]) {
    assert.ok(check(alternative));
  }
  design.elements[0].r1 = 1;
  assert.match(check(design), /radius/);
  assert.equal(check(example('Air-spaced triplet')), null);
});
