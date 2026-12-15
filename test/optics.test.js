import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Mesh } from 'three';
import { installOptics } from '../src/optics.js';

function canvas() {
  const ctx = {
    canvas: { getContext: () => ctx },
    fillRect(x, y, width, height) {
      if (width === this.canvas.width && height === this.canvas.height) {
        this.source = null;
        this.labels = [];
        this.path = [];
      }
    },
    drawImage(source) { this.source = source; },
    fillText(label) { this.labels.push(label); },
    beginPath() { this.path = []; },
    lineTo(x, y) { this.path.push([x, y]); },
    stroke() {},
  };
  return ctx.canvas;
}

function setup(t, detectors) {
  globalThis.document = { createElement: canvas };
  globalThis.window = { addEventListener() {} };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  const room = new Group();
  const disc = new Mesh(), monitor = new Mesh();
  disc.name = 'Fringes';
  monitor.name = 'Readout';
  room.add(disc, monitor);
  const editor = { detectors, detectorRaster: (id, image) => image.raster };
  const optics = installOptics(room, editor, () => {});
  optics.update();
  const maps = [disc.material.map, monitor.material.map];
  const [face, screen] = maps.map((map) => map.image.getContext('2d'));
  const versions = () => maps.map((map) => map.version);
  return { editor, optics, disc, monitor, face, screen, versions };
}

const image = {
  size: 3,
  pixels: [0, 8, 0, 4, 0, 2, 0, 0, 0],
  peak: 8,
  raster: { canvas: canvas() },
};

test('the screens share a late detector image and plot its center row relative to the peak', (t) => {
  const meter = { id: 7, label: 'D1', image: null };
  const { face, screen, optics, versions } = setup(t, [meter]);
  assert.equal(face.source, null);
  assert.equal(screen.source, null);
  assert.ok(screen.labels.includes('CALCULATING'));
  meter.failed = true;
  optics.update();
  assert.ok(screen.labels.includes('UNAVAILABLE'));
  meter.failed = false;
  meter.image = image;
  optics.update();
  assert.equal(face.source, image.raster.canvas);
  assert.equal(screen.source, image.raster.canvas);
  const profile = screen.path.map(([, y]) => (402 - y) / 330);
  assert.deepEqual(profile, [0.5, 0, 0.25]);
  const before = versions();
  optics.update();
  assert.deepEqual(versions(), before);
});

test('either screen cycles the same selection and edits preserve it by id until removal', (t) => {
  const first = { id: 19, label: 'D1', image };
  const second = { id: 5, label: 'D2', image: { ...image, raster: { canvas: canvas() } } };
  const { editor, optics, disc, monitor, face, screen } = setup(t, [first, second]);
  assert.equal(face.source, image.raster.canvas);
  optics.tap(monitor);
  assert.deepEqual(face.labels, ['D2']);
  assert.equal(face.source, second.image.raster.canvas);
  assert.equal(screen.source, second.image.raster.canvas);
  optics.tap(disc);
  assert.deepEqual(face.labels, ['D1']);
  editor.detectors = [{ ...second, label: 'D1' }, { ...first, label: 'D2' }];
  optics.update();
  assert.deepEqual(face.labels, ['D2']);
  assert.equal(face.source, first.image.raster.canvas);
  assert.ok(screen.labels.some((label) => label.includes('D2')));
  editor.detectors.pop();
  optics.update();
  assert.equal(face.source, second.image.raster.canvas);
  optics.tap(disc);
  assert.equal(face.source, second.image.raster.canvas, 'a lone detector stays selected');
  editor.detectors = [];
  optics.update();
  assert.equal(face.source, null);
  assert.equal(screen.source, null);
  assert.deepEqual(screen.labels, []);
  assert.deepEqual(screen.path, []);
});

test('a dark exposure plots zero and a missing result clears the old trace', (t) => {
  const meter = { id: 7, label: 'D1', image };
  const { face, screen, optics } = setup(t, [meter]);
  meter.image = { size: 3, peak: 0, pixels: new Float32Array(9) };
  optics.update();
  assert.equal(face.source, null);
  assert.equal(screen.source, null);
  assert.deepEqual(screen.path.map(([, y]) => y), [402, 402, 402]);
  meter.image = null;
  optics.update();
  assert.deepEqual(screen.path, []);
});
