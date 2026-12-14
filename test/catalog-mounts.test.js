import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audit, checkMount } from '../tools/audit-mounts.js';
import { attach, mounts } from '../src/bench/mounts.js';
import { makePart } from '../src/bench/layout.js';

test('every catalog entry has a usable mounting interface', async () => {
  const { problems } = await audit(process.env.THORLABS_MODELS);
  assert.equal(
    problems.size,
    0,
    [...problems].map(([code, issue]) => code + ' ' + issue).join('\n'),
  );
});

test('a new part without mounting points fails the audit', () => {
  assert.equal(checkMount('NEW', undefined), 'missing mount');
  const { pattern, ...incomplete } = mounts['DTS25/M'];
  assert.match(checkMount('DTS25/M', incomplete), /pattern/);
});

test('the AM16C/M post tap fits an M4 post at the STEP face', () => {
  const part = (code) => makePart(1, 'hardware', 0, 0, { cad: { codes: [code] } });
  assert.ok(attach(part('TR30/M'), part('AM16C/M')));
  assert.equal(attach(part('TR2'), part('AM16C/M')), null);
  assert.deepEqual(mounts['AM16C/M'].origin, [-22.81977, 19.55298, -0.63658]);
});
