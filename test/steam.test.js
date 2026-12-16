import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Scene } from 'three';
import { addSteam } from '../src/steam.js';

test('rooms without steam coordinates add no mesh and request no animation', () => {
  const scene = new Scene();
  const update = addSteam(scene, undefined, false);

  assert.equal(update(new PerspectiveCamera()), undefined);
  assert.equal(scene.children.length, 0);
});

test('steam animates only while the cup is on screen and near', () => {
  const scene = new Scene();
  const update = addSteam(scene, [3.51, 0.65, 3.928, 0.0365], false);
  const [steam] = scene.children;
  const camera = new PerspectiveCamera(64, 1.6, 0.03, 150);

  camera.position.set(2.9, 1.25, 3.3);
  camera.lookAt(3.51, 0.65, 3.928);
  const advance = update(camera);
  const { time } = steam.material.uniforms;
  const before = time.value;
  assert.equal(advance(0.5), true);
  assert.equal(time.value, before + 0.5);

  camera.lookAt(-3, 1.25, 3.3);
  assert.equal(update(camera), undefined);
  assert.equal(steam.visible, true);

  camera.position.set(-1.54, 1.73, 4.81);
  camera.lookAt(3.51, 0.65, 3.928);
  assert.equal(update(camera), undefined);
  assert.equal(steam.visible, false);
});
