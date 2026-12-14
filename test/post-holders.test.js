import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postHolders } from '../src/bench/postHolders.js';
import { datum } from '../src/mechanics/cad.js';
import { joint, parts } from '../src/mechanics/joints.js';
import { attach, connection, mounts, onBoard, stack } from '../src/bench/mounts.js';
import { makePart, restoreBoard, validLayout } from '../src/bench/layout.js';

const part = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });

test('TR clamps accept either post series and keep at least 3 mm of post exposed', () => {
  for (const [code, holder] of Object.entries(postHolders)) {
    if (code.startsWith('RSH')) continue;
    assert.equal(holder.kind, 'holder', code);
    const [socket] = holder.sockets;
    assert.deepEqual(
      [socket.x, socket.y, socket.z],
      [holder.slot ? -25 : 0, holder.length, 0],
      code,
    );
    for (const post of [parts['TR20/M'], parts.TR2]) {
      const fit = joint(holder, socket, post);
      assert.equal(fit.screw, 'Thumbscrew', code);
      assert.equal(fit.depth, Math.min(holder.depth, post.length - 3), code);
    }
    assert.equal(joint(holder, socket, parts['LMR1/M']), null, code);
  }
});

test('representative holders clamp TR posts at their drawing bore depths', () => {
  // Socket position and insertion depth for TR20/M and TR2 posts.
  for (const [code, socket, short, long] of [
    ['PH20/M', [0, 20, 0], 14, 14],
    ['PH40/M', [0, 40, 0], 17, 33.9],
    ['PH2', [0, 50.8, 0], 17, 43.9],
    ['PH40E/M', [0, 44.699, 0], 17, 44.699],
    ['UPH40/M', [-25, 40.0028, 0], 17, 40.0028],
  ]) {
    const holder = mounts[code];
    const [clamp] = holder.sockets;
    assert.deepEqual([clamp.x, clamp.y, clamp.z], socket, code);
    assert.equal(joint(holder, clamp, parts['TR20/M']).depth, short, code);
    assert.equal(joint(holder, clamp, parts.TR2).depth, long, code);
  }
});

test('the post must reach a recessed thumbscrew even at the shallowest insertion', () => {
  for (const [code, minimum] of [
    ['PH2ET', 12.7],
    ['PH50E/M', 11.9],
    ['PH40E/M', 10],
  ]) {
    const cad = { codes: [code, 'TR30/M'] };
    assert.equal(stack(cad).top.insertion.minimum, minimum);
    assert.throws(() => stack({ ...cad, depths: [minimum - 0.1] }), /insertion/);
    assert.equal(stack({ ...cad, depths: [minimum] }).top.insertion.depth, minimum);
  }
});

test('fork and tab bases leave the through bore open to the table', () => {
  for (const [code, holder] of Object.entries(postHolders)) {
    if (!code.includes('E')) continue;
    assert.equal(holder.depth, holder.length, code);
    for (const type of ['M6', '1/4-20']) {
      assert.equal(connection({ sockets: [{ type }] }, code), null, code);
    }
  }
  assert.deepEqual(datum(postHolders['PH20E/M']), [-16.7769, -19.54783, 11.84596]);
  assert.deepEqual(datum(postHolders.PH2ET), [-41.28801, 7.04601, 2.7458]);
  assert.deepEqual(datum(postHolders['PH75ET/M']), [5.93119, -28.21667, -6.43474]);
});

test('universal holders use the sleeve rim even when the knob is higher', () => {
  const holder = postHolders.UPH1;
  const rim = datum(holder)[1] + holder.sockets[0].y;
  assert.ok(Math.abs(rim - 20.27773) < 1e-6);
  const uph = postHolders['UPH50/M-P5'];
  const [x, y, z] = datum(uph);
  assert.deepEqual([x + uph.sockets[0].x, y, z], [-28.90867, -23.96529, 10.77341]);
  assert.equal(postHolders['UPH2-P5'].length, 51.1556);
  assert.equal(postHolders['UPH2/M'].length, 50.9016);
});

test('UPH fixes a slot to a board or stage tap and keeps the post one pitch away', () => {
  for (const code of ['UPH1', 'UPH2/M', 'UPH30/M-P5']) {
    assert.ok(onBoard(part(code).cad));
    assert.ok(attach(part('DTS25/M'), part(code)));
    assert.ok(attach(part('DTS25'), part(code)));
    assert.equal(attach(part('TR30/M'), part(code)), null);
    const post = attach(part(code), part('TR75/M'));
    assert.equal(stack(post.cad).top.x, -25);
    assert.ok(attach(post, part('KM05/M')));
  }
  assert.equal(onBoard(part('PH40E/M').cad), false);
  assert.ok(attach(part('PH40E/M'), part('TR30/M')));
});

test('flexure holders need straight RS posts reaching the clamp, not TR posts or pedestal feet', () => {
  for (const code of Object.keys(postHolders).filter((code) => code.startsWith('RSH'))) {
    const holder = part(code);
    assert.ok(attach(holder, part('RS75/M')), code);
    assert.ok(attach(holder, part('RS3')), code);
    for (const unsuitable of ['RS12/M', 'RS3P/M', 'TR75/M', 'P100/M'])
      assert.equal(attach(holder, part(unsuitable)), null, code);
    assert.equal(onBoard(holder.cad), code.startsWith('RSHT') && code.endsWith('/M'));
  }
  assert.equal(connection(mounts['RSHT2/M'], 'RS75/M').depth, 43.9);
});

test('two different clamps in one stack keep independent insertion depths', () => {
  const pillar = attach(part('RSHT2/M'), part('RS75/M'));
  const post = attach(part('PH40/M'), part('TR30/M'));
  pillar.cad.depth = 40;
  post.cad.depth = 18;
  const assembled = attach(pillar, post);
  assert.deepEqual(assembled.cad.depths, [40, null, 18]);
  assert.equal(stack(assembled.cad).top.y, 50 - 40 + 75 + 40 - 18);
  assert.deepEqual(restoreBoard([assembled]), [assembled]);
  for (const depths of [[12, null, 18], [40, 1, 18], [40, null, 30], [40]]) {
    assert.equal(validLayout([{ ...assembled, cad: { ...assembled.cad, depths } }]), false);
  }
});

test('translating holders stop a long post at the shoulder and match the base tap', () => {
  for (const [code, shoulder] of [
    ['PH2T', 7.747],
    ['PH3T', 9.144],
  ]) {
    for (const [suffix, type, wrong] of [
      ['', '1/4-20', 'M6'],
      ['/M', 'M6', '1/4-20'],
    ]) {
      const holder = postHolders[code + suffix];
      const [socket] = holder.sockets;
      const fit = joint(holder, socket, parts['TR150/M']);
      assert.ok(Math.abs(socket.y - fit.depth - shoulder) < 1e-6);
      assert.ok(joint(null, { type }, holder));
      assert.equal(joint(null, { type: wrong }, holder), null);
    }
  }
});
