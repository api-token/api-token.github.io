import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { assemblyGroup } from '../src/bench/model.js';
import { benchCatalog, readBenchModel } from '../src/bench/models.js';
import { synthetic } from '../src/bench/mounts.js';
import { partEntries } from '../src/bench/partCatalog.js';

test('every optical assembly in the catalog draws each part it places', async (t) => {
  const assemblies = partEntries(benchCatalog()).filter((e) => e.kind !== 'hardware');
  assert.ok(assemblies.length);
  for (const entry of assemblies) {
    assert.equal(entry.category, 'optics', entry.id);
    const { codes } = entry.part.cad;
    const models = new Map();
    for (const code of codes) {
      if (!synthetic(code)) models.set(code, await readBenchModel(code));
    }
    t.after(() => models.forEach((model) => model.geometry.dispose()));
    const group = assemblyGroup(entry.part, models);
    const drawn = new Set(group.children.map((mesh) => mesh.userData.index));
    assert.deepEqual(
      codes.map((_, i) => drawn.has(i)),
      codes.map(() => true),
      entry.id,
    );
    assert.ok(!new Box3().setFromObject(group).isEmpty(), entry.id);
  }
});
