import assert from 'node:assert/strict';
import { test } from 'node:test';
import { learnTaps } from '../src/bench/catalog.js';

const hole = { index: 0, axis: 1, side: -1, point: [5, 0, 5], type: 'M4' };
const model = (title) => ({
  info: { title, min: [0, 0, 0], max: [10, 10, 10] },
  taps: [hole, { ...hole, index: 1, side: 1, point: [5, 10, 5], type: 'M6' }],
});
const part = (code, tap) => ({ cad: { codes: [code], taps: [tap] } });

test('a stale saved tap does not stop other parts from being learned', () => {
  const models = new Map([
    ['STALE', model('Plain block')],
    ['SAVED', model('Plain block')],
    ['INFERRED', model('Adapter with M4 tap')],
  ]);
  const stale = { point: [50, 0, 0], axis: 1, side: -1, type: 'M4' };
  const saved = { point: [5, 10, 5], axis: 1, side: 1, type: 'M4' };
  const { learned, mismatch } = learnTaps(
    [part('STALE', stale), part('SAVED', saved), part('INFERRED', null)],
    models,
    new Map(),
  );
  assert.equal(mismatch, 'STALE');
  assert.deepEqual(learned.get('SAVED'), saved);
  assert.equal(learned.get('INFERRED').index, 0);
  assert.equal(learned.has('STALE'), false);
});

test('a saved override does not replace the catalog default', () => {
  const models = new Map([['INFERRED', model('Adapter with M4 tap')]]);
  const override = { index: 1, axis: 1, side: 1, point: [5, 10, 5], type: 'M6' };
  const { learned } = learnTaps([part('INFERRED', override)], models, new Map());
  assert.equal(learned.get('INFERRED').index, 0);
});
