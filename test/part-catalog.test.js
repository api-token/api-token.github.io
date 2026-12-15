import assert from 'node:assert/strict';
import test from 'node:test';

import { benchCatalog } from '../src/bench/models.js';
import { categories } from '../src/bench/categories.js';
import { parts } from '../src/bench/layout.js';
import { findParts, partEntries } from '../src/bench/partCatalog.js';

const catalog = benchCatalog();
const entries = partEntries(catalog);
const ids = (query, category) => findParts(entries, query, category).results.map((e) => e.id);
const byId = new Map(entries.map((e) => [e.id, e]));

test('every hardware part, both empty kits and all twelve optics are listed once', () => {
  assert.equal(byId.size, entries.length);
  const hardware = entries.filter((e) => e.kind === 'hardware').map((e) => e.code);
  assert.deepEqual(hardware.toSorted(), [...catalog.keys()].toSorted());
  const optics = entries.filter((e) => e.kind === 'optic').map((e) => e.type);
  assert.deepEqual(optics.toSorted(), Object.keys(parts).toSorted());
  assert.deepEqual(
    entries.filter((e) => e.kind === 'kit').map((e) => e.code),
    ['KM100', 'LMR1/M'],
  );
  const known = new Set(categories.map((c) => c.id));
  for (const e of entries) {
    assert.ok(e.name && e.sku && e.description && e.keywords.length, e.id);
    assert.ok(known.has(e.category), e.id + ' · ' + e.category);
  }
});

test('hardware keeps its catalog category and a plain functional name', () => {
  for (const [code, info] of catalog) assert.equal(byId.get(code).category, info.category, code);
  assert.equal(byId.get('TR30/M').name, '30 mm post');
  assert.equal(byId.get('KM100').name, 'Kinematic mirror mount');
  assert.equal(byId.get('LX20/M').description, 'Moves a platform along two axes.');
  assert.equal(byId.get('PH40/M').description, 'Secures a post to the board.');
});

test('a bare mount, an empty kit and a mounted optic read differently', () => {
  const [bare, empty, mirror] = ['KM100', 'kit:KM100', 'optic:mirror'].map((id) => byId.get(id));
  assert.equal(new Set([bare.name, empty.name, mirror.name]).size, 3);
  assert.equal(bare.sku, 'KM100');
  assert.match(empty.sku, /^KM100 · TR30\/M · PH40\/M$/);
  assert.match(empty.description, /^Empty mount/);
  assert.equal(mirror.sku, 'BB1-E02 · KM100');
  assert.match(mirror.description, /Includes a mount, post and holder/);
  assert.equal(byId.get('optic:laser').sku, 'CPS635R · AD11F · LMR1/M');
  assert.equal(byId.get('optic:splitter').sku, 'BS013 · BSH1/M');
  assert.equal(byId.get('optic:pbs').sku, 'PBS251 · BSH1/M');
  assert.equal(byId.get('optic:detector').sku, 'DET36A2');
  assert.equal(byId.get('optic:stop').sku, 'BT610/M');
  assert.equal(byId.get('optic:iris').sku, 'SM1D25 · SM1T2 · LMR1/M');
  assert.equal(byId.get('optic:phase').sku, 'EO-PM-NR-C1 · AS4M25E');
  for (const type of ['detector', 'stop', 'phase'])
    assert.match(byId.get('optic:' + type).description, /Includes a post and holder/, type);
  assert.match(byId.get('optic:iris').description, /Includes a mount, post and holder/);
  for (const code of ['CPS635R', 'AD11F', 'SM1D25', 'DET36A2', 'BT610/M', 'EO-PM-NR-C1', 'BS013'])
    assert.equal(byId.get(code).kind, 'hardware', code);
});

test('featured parts lead All and their categories', () => {
  const top = ids('').slice(0, 15);
  for (const code of ['PH40/M', 'TR30/M', 'LMR1/M', 'DTS25/M', 'RP01/M', 'MS1/M'])
    assert.ok(top.includes(code), code);
  assert.deepEqual(ids('', 'posts').slice(0, 2), ['TR30/M', 'PH40/M']);
  assert.equal(ids('', 'mounts')[0], 'KM100');
  assert.deepEqual(ids('', 'stages').slice(0, 2), ['LX20/M', 'DTS25/M']);
});

test('search finds parts by purpose', () => {
  assert.equal(ids('post')[0], 'TR30/M');
  assert.equal(ids('mirror mount')[0], 'KM100');
  assert.equal(ids('xy stage')[0], 'LX20/M');
  for (const query of ['1 inch lens', '1" lens', 'Ø1 in lens']) {
    const top = ids(query).slice(0, 3);
    assert.ok(top.includes('LMR1/M') && top.includes('optic:lens'), query);
  }
  assert.equal(ids('light sources')[0], 'optic:laser');
  assert.equal(ids('detectors')[0], 'optic:detector');
  assert.equal(ids('beam stop')[0], 'optic:stop');
  assert.deepEqual(ids('waveplate').slice(0, 2), ['optic:quarter', 'optic:half']);
  assert.equal(ids('photodiode')[0], 'optic:detector');
  assert.deepEqual(ids('no such part zz'), []);
});

test('search finds the beamsplitter platform and its cubes by name', () => {
  assert.equal(byId.get('BSH1/M').name, 'Beamsplitter platform, 1″ cube');
  assert.equal(byId.get('BS013').name, 'Beamsplitter cube, 1″');
  assert.equal(byId.get('PBS251').name, 'Polarizing beamsplitter cube, 1″');
  assert.equal(ids('beamsplitter platform')[0], 'BSH1/M');
  assert.equal(ids('beamsplitter cube')[0], 'BS013');
  assert.deepEqual(ids('cube').slice(0, 2), ['BS013', 'BSH1/M']);
  assert.deepEqual(ids('splitter').slice(0, 2), ['optic:splitter', 'optic:pbs']);
  assert.deepEqual(ids('pbs').slice(0, 2), ['optic:pbs', 'PBS251']);
  const all = ids('');
  assert.equal(all.indexOf('BSH1/M'), all.indexOf('BS013') + 1);
  for (const [type, code] of [
    ['splitter', 'BS013'],
    ['pbs', 'PBS251'],
  ]) {
    const { part } = byId.get('optic:' + type);
    assert.equal(part.type, type);
    assert.deepEqual(part.cad.codes, ['PH40/M', 'TR30/M', 'BSH1/M', code]);
  }
});

test('search matches part numbers exactly, by prefix and by token', () => {
  assert.equal(ids('KM100')[0], 'KM100');
  assert.equal(ids('km100')[0], 'KM100');
  assert.equal(ids('tr30')[0], 'TR30/M');
  assert.equal(ids('LX20/M')[0], 'LX20/M');
  assert.equal(ids('BB1-E02')[0], 'optic:mirror');
  assert.equal(ids('KM100 post')[0], 'kit:KM100');
});

test('category filtering keeps counts for every category', () => {
  const { results, counts } = findParts(entries, '', 'optics');
  const loose = results.filter((e) => e.kind === 'hardware').map((e) => e.code);
  assert.deepEqual(loose.sort(), [
    'BS013',
    'BT610/M',
    'CPS635R',
    'DET36A2',
    'EO-PM-NR-C1',
    'PBS251',
    'SM1D25',
  ]);
  assert.equal(results.length, Object.keys(parts).length + 2 + loose.length);
  assert.ok(results.every((e) => e.category === 'optics'));
  assert.equal(counts.all, entries.length);
  const sum = Object.entries(counts).reduce((n, [id, c]) => (id === 'all' ? n : n + c), 0);
  assert.equal(sum, entries.length);
  const lens = findParts(entries, 'lens', 'stages');
  assert.deepEqual(lens.results, []);
  assert.ok(lens.counts.all > 0 && lens.counts.optics > 0);
});

test('imported titles and bare files still get names, descriptions and search terms', () => {
  const imported = new Map([
    ['KM100', { title: 'Kinematic Mirror Mount for &Oslash;1" Optics', category: 'mounts' }],
    ['XYZ9/M', { title: 'Self-Contained XY 25 mm Stage, M6 x 1.0 Taps', category: 'stages' }],
    ['ABC1', { title: 'Mystery Widget, Black Anodized', category: 'other' }],
    ['QQ7', { category: 'other' }],
  ]);
  const list = partEntries(imported);
  const get = (id) => list.find((e) => e.id === id);
  assert.equal(get('KM100').name, 'Kinematic mirror mount');
  assert.equal(get('XYZ9/M').name, 'Self-Contained XY 25 mm Stage');
  assert.equal(get('XYZ9/M').description, 'M6 x 1.0 Taps');
  assert.equal(get('ABC1').name, 'Mystery Widget');
  assert.equal(get('ABC1').description, 'Black Anodized');
  assert.equal(get('QQ7').name, 'Imported model');
  assert.equal(findParts(list, 'QQ7').results[0].sku, 'QQ7');
  assert.equal(findParts(list, 'mirror mount 1 inch').results[0].id, 'KM100');
  assert.equal(findParts(list, 'anodized').results[0].id, 'ABC1');
  assert.equal(list.filter((e) => e.kind === 'kit').length, 0);
  assert.equal(list.filter((e) => e.kind === 'optic').length, Object.keys(parts).length);
});

test('catalog descriptions keep the vendor details for adapters, accessories and encoded titles', () => {
  const imported = partEntries(
    new Map([
      ['AD1', { category: 'mounts', title: 'Ø1" OD Adapter for Ø1/2" Optic, 0.25" Thick' }],
      [
        'AMA011',
        {
          category: 'stages',
          title: 'Right-Angle Top Plate for NanoMax & MicroBlock 3-Axis Stages',
        },
      ],
      [
        '10127C',
        {
          category: 'fiber',
          title: '<p>ST/PC Multimode Connector, &#216;127 &micro;m Bore, Ceramic Ferrule</p>',
        },
      ],
    ]),
  );
  const get = (query) => findParts(imported, query).results[0];
  assert.equal(get('AD1').description, '0.25" Thick');
  assert.doesNotMatch(get('AMA011').description, /moves/i);
  assert.equal(get('10127C').description, 'Ø127 µm Bore, Ceramic Ferrule');
});

test('the mounted lens and its bare mount stay visible alongside imported lens accessories', () => {
  const models = new Map(catalog);
  for (const code of ['SM1RR', 'SM1RR-P10', 'SM1PRR']) {
    models.set(code, { category: 'cage', title: 'Ø1" Lens Tube Retaining Ring' });
  }
  const list = partEntries(models);
  const top = findParts(list, '1 inch lens').results.slice(0, 3);
  assert.ok(top.some((e) => e.type === 'lens'));
  assert.ok(top.some((e) => e.kind === 'hardware' && e.code === 'LMR1/M'));
});
