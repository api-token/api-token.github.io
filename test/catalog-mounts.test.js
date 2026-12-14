import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audit, checkMount } from '../tools/audit-mounts.js';
import { attach, connection, looseOnly, mounts, onBoard, stack } from '../src/bench/mounts.js';
import { boardHoles, fits, makePart, restoreBoard, validLayout } from '../src/bench/layout.js';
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

test('every reviewed mount can be placed and reloaded with its catalog example', async () => {
  const { reviewed, unresolved } = await audit();
  assert.equal(reviewed.size, 1670);
  for (const [code, { placement, example }] of reviewed) {
    if (unresolved.has(code)) {
      assert.equal(placement, unresolved.get(code), code);
      continue;
    }
    const codes = placement === 'parent' ? [...example, code] : [code, ...example];
    let assembly = part(codes[0]);
    assert.ok(onBoard(assembly.cad) || looseOnly(assembly.cad), code);
    assert.equal(onBoard(part(code).cad), placement === 'deck', code);
    assert.equal(looseOnly(part(code).cad), placement === 'platform', code);
    assert.equal(example.length === 0, placement === 'deck', code);
    for (const next of codes.slice(1)) {
      assembly = attach(assembly, part(next));
      assert.ok(assembly, codes.join(' → '));
    }
    assert.ok(validLayout([assembly]), code);
    const restored = restoreBoard(JSON.parse(JSON.stringify([assembly])));
    assert.deepEqual(restored, [assembly], code);
    assert.deepEqual(
      stack(restored[0].cad).items.map((item) => item.code),
      codes,
      code,
    );
  }
});

test('a reviewed default cannot disappear or silently replace a gap', async (t) => {
  const code = 'APM05/M';
  const original = mounts[code];
  t.after(() => {
    mounts[code] = original;
    delete mounts.TRE;
  });
  delete mounts[code];
  mounts.TRE = original;
  const { problems } = await audit();
  assert.match(problems.get(code), /missing reviewed/);
  assert.match(problems.get('TRE'), /stale/);
});

test('the drawing grid includes the unmodeled interior and centers the full-size plate on the deck', () => {
  const board = part('PBH51507');
  assert.ok(fits([], board));
  assert.equal(fits([], { ...board, x: 25 }), false);
  assert.equal(fits([], { ...board, angle: 90 }), false);
  assert.equal(fits([board], { ...part('TR30/M'), id: 2, x: 550, y: 250 }), false);
  const plate = structuredClone(mounts.PBH51507);
  const center = plate.sockets.findIndex((s) => !s.x && !s.z);
  assert.equal(plate.sockets.length, 45 * 21);
  assert.equal(stack(attach(board, part('TR30/M'), center).cad).top.y, 60);
  plate.sockets[center].x += 0.4;
  assert.match(checkMount('PBH51507', plate), /shifted/);
  plate.sockets.splice(center, 1);
  assert.match(checkMount('PBH51507', plate), /incomplete/);
});

test('round and miniature plates reserve their counterbores and expose only tapped positions', () => {
  assert.deepEqual(boardHoles(part('MBR300/M')), [
    { x: -125, y: 0 },
    { x: 0, y: 125 },
    { x: 125, y: 0 },
    { x: 0, y: -125 },
  ]);
  const board = part('MBY3030/M');
  assert.equal(boardHoles(board).length, 5);
  assert.equal(attach(board, part('TR30/M')), null);
  assert.ok(attach(board, part('MS1R/M')));
  assert.equal(fits([board], { ...part('TR30/M'), id: 2, x: 125, y: -125 }), false);
  const cold = part('MBC3030/M');
  assert.equal(onBoard(cold.cad), false);
  assert.ok(Math.abs(stack(attach(cold, part('TR30/M')).cad).top.y - 13.21929) < 1e-6);
});

test('vertical stage bases rotate as a complete pattern and leave no upward tap', () => {
  const stage = part('MT3/M');
  assert.equal(attach(stage, part('TR30/M')), null);
  assert.equal(attach(part('MB12'), stage), null);
  const rotated = { ...stage, angle: 90 };
  assert.ok(validLayout([rotated]));
  assert.equal(boardHoles(rotated).length, 4);
  for (const hole of boardHoles(rotated)) {
    assert.equal(fits([rotated], { ...part('RS25/M'), ...hole, id: 2 }), false);
  }
  assert.equal(onBoard(part('LX20YZ/M').cad), false);
  assert.equal(stack(attach(part('MB12'), part('LX20YZ/M')).cad).top.pair.holes.length, 4);
  assert.equal(stack(attach(part('MTRS/M'), part('NR360SP2/M')).cad).top.pair.holes.length, 7);
});

test('a center screw or a captive stud needs no additional socket on top', () => {
  const base = part('KBB50/M');
  assert.ok(validLayout([base]));
  assert.equal(attach(base, part('TR30/M')), null);
  assert.equal(fits([base], { ...part('RS25/M'), id: 2 }), false);
  assert.ok(attach(part('MB4'), part('PCMP')));
  assert.equal(attach(part('MB1015/M'), part('PCMP')), null);
  assert.ok(attach(part('MBY3030/M'), part('MPM05/M')));
  const bore = {
    code: 'KBB50/M',
    min: [-25, -25, -12.319],
    max: [25, 25, 5],
    bores: [{ a: [0, 0, -12.319], b: [0, 0, -6.858], d: 6.731 }],
  };
  assert.equal(checkMount(bore.code, mounts[bore.code], bore), undefined);
  bore.bores[0].d = 5;
  assert.match(checkMount(bore.code, mounts[bore.code], bore), /counterbore/);
});

test('the four ELL adapter screws align on the annulus and put the payload at its center', () => {
  const adapter = part('ELLA6/M');
  const support = part('ELL21/M');
  const plate = attach(support, adapter);
  const { top } = stack(plate.cad);
  assert.equal(top.pair.holes.length, 4);
  const center = top.part.sockets.findIndex((s) => s.label === '0, 0 mm');
  const post = stack(attach(plate, part('TR30/M'), center).cad).top;
  assert.ok(Math.abs(post.x - top.x + 30.05256) < 0.001);
  assert.ok(Math.abs(post.z - stack(support.cad).top.z) < 0.001);
  assert.equal(attach(part('MS12B/M'), adapter), null);
});

test('the fiber plate seats by the external thread on a compatible tube', () => {
  const fiber = part('SM1FC');
  assert.ok(attach(part('SM1L10'), fiber));
  assert.equal(attach(part('SM05L10'), fiber), null);
  assert.equal(attach(part('SM1RC/M'), fiber), null);
  assert.equal(attach(fiber, part('SM1FC2')), null);
});

test('screws modeled below the foot seat in the complete table or DDS220 pattern', () => {
  const stage = part('TBB1515/M');
  assert.equal(boardHoles(stage).length, 4);
  assert.equal(stack(attach(stage, part('TR30/M')).cad).top.y, 12.7);
  const plate = part('DDS220P1');
  assert.equal(attach(part('DDS220/M'), plate), null);
  const mounted = attach(part('DDS220'), plate);
  assert.equal(stack(mounted.cad).top.pair.holes.length, 5);
  assert.equal(stack(attach(mounted, part('TR2')).cad).top.y, 50);
});

test('the offset of the MLJ050/M base slots leaves its top taps on the CAD grid', () => {
  const { origin, sockets } = mounts['MLJ050/M'];
  assert.equal(origin[2], -0.25);
  assert.equal(origin[2] + sockets[0].z, 0);
  assert.equal(mounts.MLJ050.origin[2], 0);
});

test('the PR01 plates center over the rotor and reserve its four small screws', () => {
  for (const suffix of ['', '/M']) {
    const rotor = part('PR01' + suffix);
    const plate = part('PR01A' + suffix);
    const assembly = attach(rotor, plate);
    const { items, top } = stack(assembly.cad);
    assert.equal(top.pair.holes.length, 4);
    assert.ok(top.pair.holes.every((h) => h.type === '4-40'));
    const post = stack(attach(assembly, part(suffix ? 'TR30/M' : 'TR2')).cad).top;
    assert.deepEqual([post.x, post.z], [items[0].x, items[0].z]);
    assert.equal(post.y, 32.893);
    assert.equal(attach(assembly, part('CRA30' + suffix), undefined, 0), null);
    assert.equal(attach(part('CR1' + suffix), plate), null);
  }
});

test('the PY005 foot spans two grid holes and its M3 plate fits the offset carriage', () => {
  const stage = part('PY005/M');
  assert.deepEqual(boardHoles(stage), [
    { x: 0, y: 0 },
    { x: 0, y: -25 },
  ]);
  assert.equal(onBoard(part('PY005').cad), false);
  const plate = part('MMP1/M');
  assert.equal(attach(part('PY005'), plate), null);
  const assembly = attach(stage, plate);
  const { items, top } = stack(assembly.cad);
  assert.equal(top.pair.holes.length, 4);
  assert.ok(Math.abs(top.z + 5.2705 - items[0].z + 4.31952) < 1e-6);
  assert.equal(stack(attach(assembly, part('LMR1/M')).cad).top.y, 31.305);
  const rotor = part('MTRS/M');
  const carrier = attach(rotor, part('RB13P1/M'));
  const center = stack(attach(carrier, part('TR30/M'), 4).cad).top;
  assert.deepEqual([center.x, center.y, center.z], [0, 63.0841, 0]);
  assert.equal(attach(carrier, part('AMA001/M'), undefined, 0), null);
  assert.ok(attach(rotor, part('MMP1')));
});

test('edge-mounted stages clear the support only on the drive side', () => {
  const board = mounts['MB3030/M'];
  const fit = (port, turn) => connection(board, 'DDS050/M', undefined, port, turn);
  assert.equal(fit(0, 0), null);
  assert.equal(fit(36, 0).holes.length, 2);
  assert.equal(fit(36, 180), null);
  assert.equal(fit(60, 180).holes.length, 2);
  const open = mounts['MB3045A/M'];
  assert.equal(connection(open, 'MAX601/M', undefined, 39).holes.length, 4);
  assert.equal(connection(open, 'MAX601/M', undefined, 38), null);
  assert.equal(connection(open, 'MAX601/M', undefined, 39, 90), null);
  assert.equal(connection(mounts['MB3045/M'], 'MAX601/M', undefined, 39), null);
});

test('the LNR plate needs the locator holes as well as the bolt pattern', () => {
  const plate = 'LNR50P2/M';
  const stage = mounts['LNR502/M'];
  for (const angle of [0, 180])
    assert.equal(connection(stage, plate, undefined, 0, angle).holes.length, 6);
  assert.equal(connection(stage, plate, undefined, 0, 90), null);
  assert.equal(connection({ ...stage, dowelSpacing: 60 }, plate), null);
  assert.equal(attach(part('MB3030/M'), part(plate)), null);
});

test('a shelf needs a pillar, a CR1 plate needs a broad seat and KBS needs six screws', () => {
  assert.ok(attach(part('RS25/M'), part('S913/M')));
  assert.equal(attach(part('TR30/M'), part('S913/M')), null);
  assert.equal(attach(part('MB3030/M'), part('S913/M')), null);
  assert.equal(attach(part('RS25/M'), part('CR1A/M')), null);
  assert.equal(attach(part('MB3030/M'), part('CR1A/M'), 0), null);
  assert.ok(attach(part('MB3030/M'), part('CR1A/M')));
  const edge = { ...part('CR1A/M'), x: 600 };
  assert.equal(fits([], edge), false);
  const saved = [edge, { ...part('TR30/M'), id: 2 }];
  assert.deepEqual(restoreBoard(saved), [{ ...edge, cad: { ...edge.cad, face: 0 } }, saved[1]]);
  const board = mounts.MB6;
  const pair = connection(board, 'KBS98B', undefined, 17);
  assert.equal(new Set(pair.holes).size, 6);
  const thin = board.sockets.map((s) => ({ ...s, y: 10 }));
  assert.equal(connection({ ...board, sockets: thin }, 'KBS98B', undefined, 17), null);
  assert.equal(attach(part('MB6'), part('KBS98')), null);
});

test('the fiber clamp requires room inside the tube in either assembly order', () => {
  const clamp = part('SM1F1-250');
  for (const [tube, fits] of [
    ['SM1L05', false],
    ['SM1L10', true],
    ['SM1L20', true],
  ]) {
    assert.equal(!!attach(part(tube), clamp), fits, tube);
    assert.equal(!!attach(clamp, part(tube)), fits, tube);
  }
});

test('the post threads follow the selected end of the holder or adapter', () => {
  for (const code of ['GH1', 'NFM1']) {
    assert.ok(attach(part('TR2'), part(code)));
    assert.equal(attach(part('TR30/M'), part(code)), null);
  }
  assert.ok(attach(part('NFM1'), part('LMR1/M')));
  assert.equal(attach(part('NFM1'), part('LMR1')), null);
});

test('ELL linear stages reserve both slots and the four carriage screws cover the center', () => {
  for (const code of ['ELL7/M', 'ELL7K/M', 'ELL10/M', 'ELL10K/M']) {
    const stage = part(code);
    assert.deepEqual(boardHoles(stage), [
      { x: 0, y: 25 },
      { x: 0, y: -25 },
    ]);
    assert.equal(fits([stage], { ...part('TR30/M'), id: 2 }), false);
    assert.ok(attach(stage, part('LMR1/M'), 0));
    assert.equal(attach(stage, part('MMP1/M')), null);
    for (const code of ['MMP1', 'RB13P1/M']) {
      const assembly = attach(stage, part(code));
      assert.equal(stack(assembly.cad).top.pair.holes.length, 4);
      assert.equal(attach(assembly, part('LMR1/M'), 0, 0), null);
    }
  }
});
