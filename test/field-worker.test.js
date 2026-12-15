import assert from 'node:assert/strict';
import { test } from 'node:test';

test('a pending WebGPU adapter does not block detector images', async () => {
  const replies = [];
  const navigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { gpu: { requestAdapter: () => new Promise(() => {}) } },
  });
  globalThis.self = { postMessage: (message) => replies.push(message) };
  try {
    await import('../src/bench/field.worker.js');
    const parts = [
      { id: 1, type: 'laser', x: -100, y: 0, height: 76, angle: 0, width: 6, power: 10, wavelength: 532, axis: 0 },
      { id: 2, type: 'detector', x: 100, y: 0, height: 76, angle: 180, clearDiameter: 10 },
    ];
    self.onmessage({ data: { id: 1, parts, limits: { x: 540, y: 255 }, size: 128 } });
    await new Promise((resolve) => setImmediate(resolve));
    const result = replies.find((reply) => reply.id === 1);
    assert.equal(result?.backend, 'cpu');
    assert.ok(result.images.get(2).power > 9);
  } finally {
    delete globalThis.self;
    if (navigator) Object.defineProperty(globalThis, 'navigator', navigator);
    else delete globalThis.navigator;
  }
});
