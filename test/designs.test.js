import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDesigns, parseLayout } from '../src/bench/designs.js';
import { example, makePart, mountedExample } from '../src/bench/layout.js';

const legacy = 'observatory:bench:v1';
const index = 'observatory:bench:designs';
const lens = mountedExample('Thin lens');
const mirrors = mountedExample('Michelson');

class Storage extends Map {
  get length() {
    return this.size;
  }
  key(i) {
    return [...this.keys()][i];
  }
  getItem(key) {
    return this.get(key) ?? null;
  }
  setItem(key, value) {
    if (this.full === key || this.full === true)
      throw new DOMException('Full', 'QuotaExceededError');
    this.set(key, value);
  }
  removeItem(key) {
    this.delete(key);
  }
}

test('adopts the existing bench without rewriting the layout or losing historical defaults', () => {
  const old = example('Michelson');
  delete old[0].wavelength;
  delete old[2].piston;
  const raw = JSON.stringify(old);
  const storage = new Storage([[legacy, raw]]);
  const bench = openDesigns(storage);
  assert.equal(bench.initialLayout.length, old.length);
  assert.equal(bench.initialLayout[0].wavelength, 632.8);
  assert.equal(bench.initialLayout[2].piston, 0);
  assert.deepEqual(parseLayout(raw), bench.initialLayout);
  assert.equal(bench.list().length, 1);
  assert.ok(bench.current.name);
  bench.rename('Original');
  assert.equal(storage.get(legacy), raw);
  assert.equal(storage.size, 2);
  assert.equal(openDesigns(storage).current.name, 'Original');
  bench.save(lens);
  assert.deepEqual(JSON.parse(storage.get(legacy)), lens);
});

test('autosave, duplicate and reload keep independent layouts in modification order', () => {
  const storage = new Storage();
  const bench = openDesigns(storage);
  assert.deepEqual(bench.initialLayout, []);
  bench.save(lens);
  const first = bench.current;
  assert.deepEqual(bench.create('Second'), []);
  bench.save(mirrors);
  const second = bench.current;
  assert.deepEqual(bench.open(first.id), lens);
  assert.deepEqual(bench.list(), [second, first]);
  assert.deepEqual(openDesigns(storage).initialLayout, lens);
  const copy = bench.create('Copy', lens);
  assert.notEqual(bench.current.id, first.id);
  bench.save(copy.slice(0, 1));
  assert.deepEqual(openDesigns(storage).initialLayout, lens.slice(0, 1));
  assert.deepEqual(bench.open(first.id), lens);
  bench.rename('First');
  assert.deepEqual(
    bench.list().map((d) => d.name),
    ['First', 'Copy', 'Second'],
  );
  assert.deepEqual(bench.open(second.id), mirrors);
  assert.deepEqual(openDesigns(storage).initialLayout, mirrors);
});

test('deleting the current design opens the newest survivor or a new blank design', () => {
  const storage = new Storage([[legacy, JSON.stringify(lens)]]);
  const bench = openDesigns(storage);
  const first = bench.current;
  bench.create('Second', mirrors);
  bench.create('Third');
  bench.open(first.id);
  assert.deepEqual(bench.remove(), []);
  assert.equal(storage.has(legacy), false);
  assert.equal(openDesigns(storage).current.name, 'Third');
  assert.deepEqual(bench.remove(), mirrors);
  assert.deepEqual(bench.remove(), []);
  assert.equal(bench.list().length, 1);
  assert.deepEqual(openDesigns(storage).list(), [bench.current]);
  bench.save(lens);
  assert.deepEqual(openDesigns(storage).initialLayout, lens);
});

test('import rejects invalid or incomplete layouts and accepts a blank board', () => {
  assert.deepEqual(parseLayout('[]'), []);
  for (const text of ['{', 'null', '{}', '[null]', '[{}]', JSON.stringify([...lens, ...lens])])
    assert.throws(() => parseLayout(text));
  const post = makePart(1, 'hardware', -300, 0, { cad: { codes: ['TR30/M'] } });
  const edge = makePart(2, 'hardware', 600, 0, { cad: { codes: ['BA1/M', 'PH40/M'] } });
  const raw = JSON.stringify([post, edge]);
  assert.throws(() => parseLayout(raw));
  const storage = new Storage([[legacy, raw]]);
  const bench = openDesigns(storage);
  assert.deepEqual(bench.initialLayout, [post]);
  bench.save(lens);
  assert.deepEqual(openDesigns(storage).initialLayout, lens);
  assert.equal(storage.get(legacy), raw);
});

test('reload and delete skip corrupt layouts, and a failed open cannot redirect autosave', () => {
  const storage = new Storage([[legacy, JSON.stringify(lens)]]);
  const bench = openDesigns(storage);
  const first = bench.current;
  bench.create('Good', mirrors);
  bench.open(first.id);
  storage.set(legacy, 'broken');
  const again = openDesigns(storage);
  assert.deepEqual(again.initialLayout, mirrors);
  assert.throws(() => again.open(first.id));
  again.save(lens);
  again.create('Third');
  assert.deepEqual(again.remove(), lens);
  assert.equal(storage.get(legacy), 'broken');
  storage.set(index, 'broken');
  const recovered = openDesigns(storage);
  assert.deepEqual(recovered.initialLayout, lens);
  assert.equal(recovered.list().length, 2);
});

test('a damaged single bench is preserved when starting a new layout', () => {
  const storage = new Storage([[legacy, 'broken']]);
  const bench = openDesigns(storage);
  assert.deepEqual(bench.initialLayout, []);
  bench.save(lens);
  assert.equal(storage.get(legacy), 'broken');
  assert.deepEqual(openDesigns(storage).initialLayout, lens);
});

test('full storage preserves the previous layout, selection and index', () => {
  const storage = new Storage([[legacy, JSON.stringify(lens)]]);
  const bench = openDesigns(storage);
  const first = bench.current;
  const before = new Map(storage);
  for (const full of [true, index]) {
    storage.full = full;
    assert.throws(() => bench.save(mirrors));
    assert.throws(() => bench.create('Copy', lens));
    assert.throws(() => bench.rename('Renamed'));
    assert.throws(() => bench.remove());
    assert.deepEqual(bench.current, first);
    assert.deepEqual(new Map(storage), before);
    assert.deepEqual(openDesigns(storage).initialLayout, lens);
  }
  storage.full = legacy;
  assert.throws(() => bench.save(mirrors));
  assert.deepEqual(new Map(storage), before);
  storage.full = false;
  bench.save(mirrors);
  assert.deepEqual(openDesigns(storage).initialLayout, mirrors);
});

test('blocked storage still lets the editor start and reports unsaved changes', () => {
  const storage = new Storage();
  storage.getItem = () => {
    throw new DOMException('Blocked', 'SecurityError');
  };
  const bench = openDesigns(storage);
  assert.deepEqual(bench.initialLayout, []);
  assert.deepEqual(bench.list(), [bench.current]);
  assert.throws(() => bench.save(lens));
});

test('edits in a second tab cannot redirect a save or silently overwrite newer work', () => {
  const storage = new Storage();
  const a = openDesigns(storage);
  const b = openDesigns(storage);
  b.create('Second', mirrors);
  a.save(lens);
  assert.equal(a.list().length, 2);
  assert.deepEqual(b.open(a.current.id), lens);
  a.save([]);
  assert.throws(() => b.save(mirrors));
  assert.deepEqual(openDesigns(storage).initialLayout, []);
});
