import assert from 'node:assert/strict';
import test from 'node:test';

import { categories, categorize } from '../src/bench/categories.js';

const ids = new Set(categories.map((c) => c.id));

test('every category is a known tab', () => {
  assert.equal(ids.size, categories.length);
  assert.equal(categories[0].id, 'all');
});

// Paths copied from the Thorlabs catalog served by the dev middleware.
test('Thorlabs category paths pick the tab', () => {
  const parts = (...s) => ['Optomechanics', 'Optomechanical Components', ...s];
  const cases = [
    ['KM100', 'mounts', parts('Optomechanical Mounts', 'Optical Mirror Mounts')],
    ['TR30/M', 'posts', parts('Optical Post Assemblies', 'Ø1/2" Optical Post Assemblies')],
    ['BA1/M', 'posts', parts('Optical Post Assemblies', 'Bases / Table Clamps')],
    ['KCB1/M', 'cage', parts('Optical Cage Systems', '30 mm Cage Components')],
    ['SM1L10', 'cage', parts('Lens Tube Systems', 'Ø1" Lens Tubes')],
    ['ID25', 'apertures', parts('Irises / Apertures', 'Iris Diaphragms')],
    ['MS1/M', 'stages', ['Motion Control', 'Manual Stages']],
    ['B60120L', 'boards', ['Optomechanics', 'Optical Tables, Breadboards, and Supports']],
    ['PAF2-2A', 'fiber', ['Fiber', 'Fiber Optomechanics', 'FiberPort Collimators / Couplers']],
    ['10125A', 'fiber', ['Optomechanics', 'Lab Supplies', 'Fiber Lab Supplies']],
    ['SH05', 'other', ['Optomechanics', 'Optomechanical Devices', 'Beam Shutters']],
    ['BHK1', 'other', ['Optomechanics', 'Lab Supplies', 'General Tools']],
  ];
  for (const [code, id, path] of cases)
    assert.equal(categorize(code, { title: '', path }), id, code);
});

test('orphaned paths and bare titles fall back to keywords', () => {
  const orphan = ['Orphaned FP', 'Aluminum Breadboards: High Stiffness, 25 mm (0.98") Thick'];
  assert.equal(categorize('PBG11101', { title: '', path: orphan }), 'boards');
  const frame = { title: '800 mm (31.5") Rigid Support Frame', path: [] };
  assert.equal(categorize('PFL52511', frame), 'boards');
  assert.equal(categorize('XYZ1', { title: 'Kinematic Mirror Mount' }), 'mounts');
});

test('part numbers sort folder-only files', () => {
  const cases = {
    KM100: 'mounts',
    'LMR1/M': 'mounts',
    'POLARIS-K1': 'mounts',
    'TR30/M': 'posts',
    'PH40/M': 'posts',
    'BA1/M': 'posts',
    'CP33/M': 'cage',
    SM1L10: 'cage',
    SM1A6: 'mounts',
    ID25: 'apertures',
    P100K: 'apertures',
    'DTS25/M': 'stages',
    'RP01/M': 'stages',
    'MAX313D/M': 'stages',
    B60120L: 'boards',
    'PAF2-2A': 'fiber',
    UNKNOWN: 'other',
  };
  for (const [code, id] of Object.entries(cases))
    assert.equal(categorize(code, { file: {} }), id, code);
  assert.equal(categorize('LMR1/M~2'), 'mounts');
});
