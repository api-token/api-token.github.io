import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audit, checkMount } from '../tools/audit-mounts.js';
import { attach, mounts, onBoard, stack } from '../src/bench/mounts.js';
import { boardHoles, fits, makePart, restoreBoard } from '../src/bench/layout.js';
import { catalog } from '../src/mechanics/library.js';

const part = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });

test('the catalog gains no unexplained missing or invalid mounting interfaces', async () => {
  const { problems } = await audit(process.env.THORLABS_MODELS);
  assert.equal(
    problems.size,
    0,
    [...problems].map(([code, issue]) => code + ' ' + issue).join('\n'),
  );
});

test('a new catalog code without mounting points fails the audit', async (t) => {
  catalog.set('NEW', { title: 'New component' });
  t.after(() => catalog.delete('NEW'));
  assert.equal((await audit()).problems.get('NEW'), 'missing mount');
});

test('the audit detects missing bolts, shifted spacing and a flipped STEP face', () => {
  const { pattern, ...incomplete } = mounts['DTS25/M'];
  assert.match(checkMount('DTS25/M', incomplete), /pattern/);
  const post = structuredClone(mounts['DP10A/M']);
  post.pattern.offsets.pop();
  assert.match(checkMount('DP10A/M', post), /pattern/);
  const fixed = structuredClone(mounts['FDM25/M']);
  fixed.pattern.offsets[1][0] = 25.4;
  assert.match(checkMount('FDM25/M', fixed), /spacing/);

  const plate = structuredClone(mounts.CP44F);
  plate.cage.holes[0].z += 1;
  assert.match(checkMount('CP44F', plate), /cage spacing/);
  const info = {
    code: 'AM16C/M',
    min: [-29.16977, 19.55298, -17.14658],
    max: [-16.46977, 34.62989, 5.71342],
    bores: [{ a: [-22.81977, 19.80698, -0.63658], b: [-22.81977, 25.26798, -0.63658], d: 3.3 }],
  };
  const block = mounts[info.code];
  assert.equal(checkMount(info.code, block, info), undefined);
  assert.match(checkMount(info.code, { ...block, rotateX: 180 }, info), /face/);
});

test('the AM16C/M post tap fits an M4 post at the STEP face', () => {
  assert.ok(attach(part('TR30/M'), part('AM16C/M')));
  assert.equal(attach(part('TR2'), part('AM16C/M')), null);
  assert.deepEqual(mounts['AM16C/M'].origin, [-22.81977, 19.55298, -0.63658]);
});

test('OEM mounts engage both screws on their matching row and respect the board pitch', () => {
  const base = part('FMB1/M');
  const narrow = part('FLM1/M');
  const wide = part('FDM25/M');
  assert.equal(onBoard(narrow.cad), false);
  assert.ok(onBoard(wide.cad));
  assert.equal(attach(base, part('FLM1')), null);
  assert.equal(attach(base, wide, 0), null);
  assert.equal(attach(base, narrow, 2), null);
  for (const [child, spacing] of [
    [narrow, 19],
    [wide, 25],
  ]) {
    const mounted = attach(base, child);
    const { top } = stack(mounted.cad);
    assert.equal(top.y, 9.525);
    assert.deepEqual(
      top.pair.holes.map((h) => h.x),
      [-spacing / 2, spacing / 2],
    );
    assert.equal(attach(mounted, child, undefined, 0), null);
    assert.deepEqual(restoreBoard([mounted]), [mounted]);
  }
  assert.ok(attach(part('FMB1'), part('FLM1')));
  assert.deepEqual(boardHoles({ ...wide, angle: 90 }), [
    { x: 0, y: 0 },
    { x: 0, y: 25 },
  ]);
});

test('damped posts reserve all four counterbores and carry the matching flange', () => {
  const post = part('DP10A/M');
  assert.deepEqual(boardHoles(post), [
    { x: -25, y: 0 },
    { x: 25, y: 0 },
    { x: 0, y: 25 },
    { x: 0, y: -25 },
  ]);
  const flange = attach(post, part('VFA275/M'));
  assert.equal(stack(flange.cad).top.y, 254);
  assert.equal(attach(post, part('VFA275')), null);
  assert.equal(fits([flange], { ...part('TR30/M'), id: 2, x: 25 }), false);
  assert.equal(fits([flange], { ...part('TR30/M'), id: 2, x: 50 }), true);
});

test('post-mounted parts preserve offsets and drawing-specific threads', () => {
  const adapter = attach(part('TR30/M'), part('KCP1/M'));
  const mirror = attach(adapter, part('KM100'));
  const { x, y } = stack(mirror.cad).top;
  assert.equal(x, -14.5034);
  assert.equal(y, 36.35);
  for (const [index, offset] of [0, -9.5, 9.5].entries()) {
    const block = attach(part('PLS-T242/M'), part('AM16C/M'), index);
    assert.equal(stack(block.cad).top.x, offset);
  }
  assert.ok(attach(part('PH40/M'), part('LB1/M')));
  for (const code of ['LB2/M', 'LB2L/M', 'PRM1/M-Z7', 'PRM1/M-Z7E']) {
    assert.ok(attach(part('TR30/M'), part(code)), code);
    assert.equal(attach(part('TR2'), part(code)), null, code);
  }
});

test('a secondary breadboard with no through bolts supports a stage on its top grid', () => {
  const board = part('B3030L');
  assert.equal(onBoard(board.cad), false);
  const assembly = attach(board, part('DTS25/M'));
  const { top } = stack(assembly.cad);
  assert.equal(top.y, 60);
  assert.equal(top.pair.holes.length, 4);
  assert.deepEqual(restoreBoard([assembly]), [assembly]);
  assert.equal(boardHoles(part('MBH3060/M')).length, 5);
});

test('existing loose placements and explicit tap rotations survive a new factory pattern', () => {
  const loose = part('DP10A/M');
  loose.cad.face = 0;
  const manual = part('FDM25/M');
  manual.cad.taps = [{ type: 'M4', axis: 1, side: -1, point: [0, 0, 0] }];
  const saved = attach(part('TR30/M'), { ...manual, angle: 45 });
  assert.equal(stack(saved.cad).top.angle, 45);
  const layout = [saved, { ...loose, id: 2, x: 25 }];
  assert.deepEqual(restoreBoard(JSON.parse(JSON.stringify(layout))), layout);
});
