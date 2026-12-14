import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardHoles, fits, makePart, restoreBoard, validLayout } from '../src/bench/layout.js';
import {
  attach,
  connection,
  detachTop,
  mounts,
  onBoard,
  stack,
  worldPoint,
} from '../src/bench/mounts.js';
import { benchCatalog, readBenchModel } from '../src/bench/models.js';
import { catalogTap, matchesModel } from '../src/bench/mountingPoints.js';

const part = (code, id = 1) => makePart(id, 'hardware', 0, 0, { cad: { codes: [code] } });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b);

test('rotation stages need four matching taps, not just the correct center thread', () => {
  for (const slide of ['DTS25/M', 'DTS50/M']) {
    for (const [turntable, height] of [
      ['RP01/M', 36.129],
      ['RP005/M', 37.018],
    ]) {
      const base = part(slide);
      const assembly = attach(base, part(turntable));
      assert.ok(validLayout([assembly]));
      const { top } = stack(assembly.cad);
      close(top.y + top.part.sockets[0].y, height);
      assert.equal(top.x, 0);
      assert.equal(top.z, 0);
      const platform = mounts[slide];
      const { holes } = connection(platform, turntable);
      assert.equal(new Set(holes).size, 4);
      const missing = { ...platform, sockets: platform.sockets.filter((s) => s !== holes[0]) };
      assert.equal(connection(missing, turntable), null);
      assert.equal(attach(part('RS25/M'), part(turntable)), null);
      assert.equal(attach(part('MS1/M'), part(turntable)), null);
      assert.equal(attach(part('DTS25'), part(turntable)), null);
      assert.deepEqual(detachTop(assembly.cad), base.cad);
    }
  }
  assert.ok(attach(part('DTS25'), part('RP01')));
  assert.equal(attach(part('DTS25/M'), part('RP01')), null);
  assert.equal(attach(part('DTS25/M'), part('RP01/M'), 1), null);
});

test('an off-center mount finds an M4 hole even when socket zero is M6', () => {
  const slide = { ...part('DTS25/M'), angle: 90, x: -75, y: 100 };
  const stage = attach(slide, part('RP01/M'));
  assert.equal(attach(stage, part('LMR1/M'), 0), null);
  const assembly = attach(stage, part('LMR1/M'));
  assert.deepEqual(assembly.cad.ports, [0, 1]);
  const { top } = stack(assembly.cad);
  close(top.y, 36.129);
  const axis = worldPoint(assembly, top.x, top.z);
  close(axis.x, -75);
  close(axis.y, 87.5);
  assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify([assembly]))), [assembly]);
});

test('stage patterns reserve all board taps, check edges, and require quarter turns', () => {
  for (const code of ['DTS25/M', 'DTS50/M', 'DTS25', 'RP01/M', 'RP005/M']) {
    const base = part(code);
    assert.ok(onBoard(base.cad));
    assert.equal(fits([], { ...base, angle: 45 }), false);
    assert.equal(fits([], { ...base, x: 600 }), false);
    for (const angle of [0, 90, -90, 180]) {
      const rotated = { ...base, angle };
      const holes = boardHoles(rotated);
      assert.equal(holes.length, 4);
      assert.ok(fits([], rotated));
      for (const hole of holes) {
        assert.ok(hole.x % 25 === 0 && hole.y % 25 === 0);
        const post = { ...part('TR30/M', 2), ...hole };
        assert.equal(fits([post], rotated), false);
        assert.equal(fits([rotated], post), false);
      }
    }
  }
  assert.equal(onBoard(part('RP01').cad), false);
  assert.equal(onBoard(part('PH1.5').cad), false);
  assert.ok(onBoard(part('PH1.5/M').cad));
  assert.equal(fits([part('DTS25/M')], { ...part('TR30/M', 2), x: 50 }), true);
});

test('additional post, holder, pillar and mount families keep their thread systems', () => {
  const holder = attach(part('RS150/M'), part('PH1/M'));
  const post = attach(holder, part('TR075'));
  assert.ok(attach(post, part('LMR05')));
  assert.equal(attach(post, part('LMR05/M')), null);
  assert.ok(attach(part('TR30/M'), part('LMR20/M')));
  assert.equal(attach(part('TR30/M'), part('LMR20')), null);
  assert.equal(attach(holder, part('RS25/M')), null);
  close(stack(post.cad).maxDepth, 16.05);
});

const info = {
  title: 'Fixture with M4 and M6 Mounting Holes',
  min: [-10, -5, -2],
  max: [10, 12, 20],
  bores: [
    { a: [-10, 0, 4], b: [-4, 0, 4], d: 3.3 },
    { a: [1, 2, 9], b: [10, 2, 9], d: 5 },
  ],
};

test('a catalog tap needs an explicit title and unambiguous CAD evidence', () => {
  assert.equal(catalogTap({ info: { ...info, title: 'Unknown fixture' } }), undefined);
  assert.equal(catalogTap({ info: { ...info, title: 'M4 clearance hole' } }), undefined);
  assert.equal(catalogTap({ info: { ...info, title: 'M4 Taps' } }), undefined);
  const bores = [...info.bores, { a: [-10, 6, 1], b: [-4, 6, 1], d: 4 }];
  assert.equal(catalogTap({ info: { ...info, bores } }), undefined);
  const tap = catalogTap({ info });
  assert.ok(matchesModel({ info }, tap));
  assert.equal(matchesModel({ info: { ...info, bores: bores.slice(1) } }, tap), false);
  assert.equal(matchesModel({ info }, { ...tap, point: [0, 0, 0] }), false);
});

test('a custom middle part reorients both faces and retains its joints through copy, reload and detach', () => {
  const tap = catalogTap({ info });
  const adapter = part('fixture');
  adapter.cad.taps = [tap];
  const base = attach(part('TR30/M'), adapter);
  assert.ok(onBoard(base.cad));
  assert.equal(attach(base, part('LMR1/M')), null);
  const post = attach(base, part('TR50/M'));
  assert.ok(validLayout([post]));
  const { top } = stack(post.cad);
  close(top.x, -2);
  close(top.y, 50);
  close(top.z, 5);
  const copy = JSON.parse(JSON.stringify(post));
  assert.deepEqual(restoreBoard([copy]), [post]);
  assert.deepEqual(detachTop(post.cad), base.cad);
  assert.deepEqual(detachTop(base.cad), part('TR30/M').cad);
  assert.deepEqual(attach(part('TR30/M'), attach(adapter, part('TR50/M'))), post);
  for (const exit of [
    { ...tap.exit, index: 0 },
    { ...tap.exit, axis: 2 },
    { ...tap.exit, side: -1 },
    { ...tap.exit, point: [NaN, 0, 0] },
  ]) {
    adapter.cad.taps = [{ ...tap, exit }];
    assert.equal(validLayout([adapter]), false);
  }
});

test('manual coordinates support omitted bores and must stay inside the CAD bounds', () => {
  const entry = { point: [0, -5, 0], axis: 1, side: -1, type: 'M6' };
  const exit = { point: [2, 12, 0], axis: 1, side: 1, type: 'M4' };
  const base = part('no-bores');
  base.cad.taps = [{ ...entry, exit }];
  assert.ok(matchesModel({ info }, base.cad.taps[0]));
  assert.equal(matchesModel({ info }, { ...entry, point: [100, 0, 0] }), false);
  assert.ok(onBoard(base.cad));
  const assembly = attach(base, part('MS1/M'));
  assert.equal(stack(assembly.cad).top.y, 17);
  assert.ok(onBoard(assembly.cad));
  assert.equal(attach(base, part('MS1')), null);
});

test('the public bench has renderable post, mount and stage assemblies without vendor CAD', async () => {
  const catalog = benchCatalog();
  for (const code of ['PH40/M', 'TR30/M', 'LMR1/M', 'DTS25/M', 'RP01/M', 'RP005/M']) {
    assert.ok(catalog.get(code).illustrated);
    const model = await readBenchModel(code);
    assert.ok(model.geometry.attributes.position.count > 0);
    assert.ok(model.geometry.attributes.position.array.every(Number.isFinite));
    assert.deepEqual(model.origin, [0, 0, 0]);
    model.geometry.dispose();
  }
});

test('clocking the upper stage rotates its holes and all upper parts around the pattern center', () => {
  const slide = part('DTS50/M');
  assert.equal(attach(slide, { ...part('RP01/M'), angle: 45 }), null);
  const stage = attach(slide, { ...part('RP01/M'), angle: 90 });
  const mount = attach(stage, part('LMR1/M'), 2);
  const { top } = stack(mount.cad);
  close(top.x, 0);
  close(top.z, -12.5);
  assert.equal(top.angle, 90);
  assert.deepEqual(detachTop(mount.cad), stage.cad);
  assert.deepEqual(detachTop(stage.cad), slide.cad);
  assert.deepEqual(restoreBoard([mount]), [mount]);
  mount.cad.turns[0] = 1;
  assert.ok(!validLayout([mount]));
});

test('a previously loose stage near an edge does not discard the rest of a saved bench', () => {
  const post = part('TR30/M');
  const old = { ...part('DTS25/M', 2), x: 600, angle: 45 };
  const anchored = { ...part('DTS50/M', 3), x: -100 };
  const loaded = restoreBoard([post, old, anchored]);
  assert.equal(loaded.length, 3);
  assert.equal(onBoard(loaded[1].cad), false);
  assert.equal(attach(loaded[1], part('RP01/M')), null);
  assert.deepEqual(loaded[2], anchored);
  assert.ok(attach(loaded[2], part('RP01/M')));
  assert.deepEqual(restoreBoard(loaded), loaded);
  assert.deepEqual(restoreBoard([{ ...old, cad: { ...old.cad, ports: [1] } }]), []);
});

test('a conflicting legacy slot base assembly does not discard the rest of a saved bench', () => {
  const based = (code, id, x) =>
    makePart(id, 'hardware', x, 0, { cad: { codes: ['BA1/M', code] } });
  const unrelated = { ...part('TR30/M'), x: -300 };
  const holder = { ...part('PH40/M', 4), x: 25 };
  const edge = based('PH40/M', 2, 600);
  const opticalEdge = makePart(5, 'lens', 600, 0, {
    cad: { codes: ['BA1/M', 'PH40/M', 'TR30/M', 'LMR1/M'] },
  });
  const adjacent = based('TR30/M', 3, 0);
  assert.ok(validLayout([adjacent]));
  assert.deepEqual(restoreBoard([unrelated, edge, adjacent, holder]), [unrelated, holder]);
  assert.deepEqual(restoreBoard([unrelated, edge]), [unrelated]);
  assert.deepEqual(restoreBoard([unrelated, opticalEdge]), [unrelated]);
  assert.deepEqual(restoreBoard([unrelated, { ...holder, x: 0 }, holder]), []);
});

test('a hand-selected tap on a newly profiled stage survives reload', () => {
  const unrelated = { ...part('TR30/M'), x: -300 };
  for (const [code, type] of [
    ['DTS25/M', 'M6'],
    ['RP01/M', 'M6'],
    ['RP005', '1/4-20'],
  ]) {
    const tapped = {
      ...part(code, 2),
      x: 100,
      cad: { codes: [code], tap: { type, index: 3, side: -1 } },
    };
    assert.ok(validLayout([unrelated, tapped]), code);
    assert.deepEqual(restoreBoard([unrelated, tapped]), [unrelated, tapped], code);
  }
  const lens = attach(part('TR2'), { ...part('LMR05'), cad: { codes: ['LMR05'] } });
  assert.ok(lens);
  const legacy = { ...lens, cad: { ...lens.cad, tap: { type: '8-32', index: 1, side: 1 } } };
  assert.deepEqual(restoreBoard([legacy]), [legacy]);
});
