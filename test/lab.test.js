import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { deckBounds } from '../src/bench/mounts.js';

const file = await readFile(new URL('../public/models/observatory.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  '',
);
const shell = scene.getObjectByName('Architecture');

test('the Blender export supplies the combined bake, lit furnishings and live display surfaces', () => {
  for (const obj of [shell, scene.getObjectByName('Readout'), scene.getObjectByName('Fringes')]) {
    const { uv, position } = obj.geometry.attributes;
    assert.equal(uv.itemSize, 2);
    assert.equal(uv.count, position.count);
  }
  assert.equal(shell.geometry.attributes.uv1, undefined);
  const { color, position } = scene.getObjectByName('Furnishings').geometry.attributes;
  assert.equal(color.count, position.count);
  assert.ok(color.array.some((v, i) => i % color.itemSize === 0 && v !== color.array[0]));
  const { glows } = shell.userData;
  assert.ok(glows.length && glows.length % 4 === 0 && glows.every(Number.isFinite));
});

test('the walkable table and its collision box match the editor footprint', () => {
  const { table, obstacles } = shell.userData;
  const { x, y, center } = deckBounds;
  const scale = 4 / 1000; // Four room meters per meter of hardware.
  // The editor's positive Y points down the room's negative Z axis.
  const edges = [center - x, -center - y, center + x, y - center];
  assert.equal(table.length, 4);
  edges.forEach((edge, i) => assert.ok(Math.abs(table[i] - edge * scale) < 1e-6));
  assert.ok(obstacles.some((_, i) => i % 4 === 0 && table.every((v, j) => obstacles[i + j] === v)));
});
