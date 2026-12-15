import assert from 'node:assert/strict';
import test from 'node:test';

import { makePart } from '../src/bench/layout.js';
import { attach, attachDroppingSupport } from '../src/bench/mounts.js';
import { benchCatalog } from '../src/bench/models.js';
import { partEntries } from '../src/bench/partCatalog.js';

const assemblies = partEntries(benchCatalog()).filter((e) => e.kind !== 'hardware');
const part = (id, code) => makePart(id, 'hardware', 0, 0, { cad: { codes: [code] } });
function build(x, y, ...codes) {
  const [first, ...rest] = codes;
  const base = rest.reduce((p, code) => attach(p, part(9, code)), part(7, first));
  return { ...base, x, y };
}

test('every mounted optic and empty kit goes onto an existing post', () => {
  assert.equal(assemblies.length, 14);
  const post = build(100, -50, 'PH40/M', 'TR30/M');
  for (const { id, part: placed } of assemblies) {
    const next = attachDroppingSupport(post, placed);
    assert.ok(next, id);
    const held = placed.cad.codes.slice(2);
    assert.deepEqual(next.cad.codes, ['PH40/M', 'TR30/M', ...held], id);
    assert.deepEqual([next.id, next.x, next.y, next.type], [7, 100, -50, placed.type], id);
  }
});

test('an empty holder keeps the post that comes with the optic', () => {
  const holder = build(0, 0, 'PH40/M');
  const laser = assemblies.find((e) => e.id === 'optic:laser').part;
  assert.deepEqual(attachDroppingSupport(holder, laser).cad.codes, [
    'PH40/M',
    'TR30/M',
    'LMR1/M',
    'AD11F',
    'CPS635R',
  ]);
});

test('a host that takes the whole assembly keeps its holder and post', () => {
  const stage = build(0, 0, 'DTS25/M', 'RP01/M');
  const laser = assemblies.find((e) => e.id === 'optic:laser').part;
  assert.deepEqual(attachDroppingSupport(stage, laser).cad.codes, [
    'DTS25/M',
    'RP01/M',
    ...laser.cad.codes,
  ]);
});

test('a metric laser still refuses an imperial 8-32 post', () => {
  const post = build(0, 0, 'PH2', 'TR2');
  const laser = assemblies.find((e) => e.id === 'optic:laser').part;
  assert.equal(attachDroppingSupport(post, laser), null);
});
