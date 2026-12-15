import assert from 'node:assert/strict';
import { test } from 'node:test';
import { webglContext } from '../src/rendering.js';

test('WebGL 2 still works when antialiasing is refused', () => {
  const canvas = new EventTarget();
  const context = {};
  canvas.getContext = (type, options) =>
    type === 'webgl2' && options?.antialias === false && options.alpha ? context : null;
  assert.equal(webglContext(canvas, true), context);
});

test('WebGL 2 works when only default context options are available', () => {
  const canvas = new EventTarget();
  const context = {};
  canvas.getContext = (type, options) => {
    if (options) throw new Error('Unsupported options');
    return type === 'webgl2' ? context : null;
  };
  assert.equal(webglContext(canvas, false), context);
});

test('failed WebGL 2 creation reports the browser reason', () => {
  const canvas = new EventTarget();
  canvas.getContext = () => {
    const error = new Event('webglcontextcreationerror');
    error.statusMessage = 'Disabled by policy';
    canvas.dispatchEvent(error);
    return null;
  };
  assert.throws(() => webglContext(canvas, false), /WebGL 2.*Disabled by policy/);
});
