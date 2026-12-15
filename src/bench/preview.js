import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createWebGLRenderer } from '../rendering.js';
import { softboxes } from '../softboxes.js';
import { assemblyGroup } from './model.js';
import { synthetic } from './mounts.js';
import { prepareBenchModel, previewRotation, readBenchModel } from './models.js';

const $ = (id) => document.getElementById(id);
const grey = new THREE.MeshStandardMaterial({
  color: 0x8897aa,
  metalness: 0.65,
  roughness: 0.32,
  flatShading: true,
  side: THREE.DoubleSide,
});
// Turn the optic's face partway toward the camera so the mount still shows beside it.
const assemblyYaw = THREE.MathUtils.degToRad(-30);

function hardwareMesh(model) {
  const { geometry, info } = model;
  const size = new THREE.Vector3(...info.max).sub(new THREE.Vector3(...info.min));
  const mesh = new THREE.Mesh(geometry, model.material ?? grey);
  mesh.scale.setScalar(1 / (Math.max(size.x, size.y, size.z) || 1));
  mesh.position.fromArray(info.min).addScaledVector(size, 0.5).multiplyScalar(-mesh.scale.x);
  const rotation = previewRotation(model);
  if (rotation) {
    mesh.rotation.set(...rotation.map(THREE.MathUtils.degToRad));
    mesh.position.applyQuaternion(mesh.quaternion);
  }
  return mesh;
}

const eye = new THREE.OrthographicCamera();
eye.position.set(2.6, 1.9, 4.4);
eye.lookAt(0, 0, 0);
eye.updateMatrixWorld();

// Fit what the camera sees, so tall, thin assemblies fill the frame's height.
function assemblyObject(part, models) {
  const group = assemblyGroup(part, models);
  group.rotation.y = assemblyYaw;
  group.updateMatrixWorld();
  const seen = new THREE.Box3();
  const toEye = new THREE.Matrix4();
  for (const mesh of group.children) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    toEye.multiplyMatrices(eye.matrixWorldInverse, mesh.matrixWorld);
    seen.union(mesh.geometry.boundingBox.clone().applyMatrix4(toEye));
  }
  const size = seen.getSize(new THREE.Vector3());
  group.scale.setScalar(1.3 / (Math.max(size.x, size.y) || 1));
  const center = seen.getCenter(new THREE.Vector3()).applyMatrix4(eye.matrixWorld);
  group.position.copy(center).multiplyScalar(-group.scale.x);
  return group;
}

// A single WebGL context draws the interactive view and the small stills in the list.
function createRenderer(canvas) {
  const { renderer, draw: render, supportsReflections } = createWebGLRenderer(document.createElement('canvas'), true);
  const scene = new THREE.Scene();
  if (supportsReflections()) scene.environment = softboxes();
  const key = new THREE.DirectionalLight(0xfff5e8, 2.7);
  key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight(0xb7dcff, 3);
  rim.position.set(-3, 2, -3);
  scene.add(key, rim, new THREE.HemisphereLight(0xeef4ff, 0x808da3, 1.4));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minZoom = 0.6;
  controls.maxZoom = 6;
  const markers = [0xffb169, 0x67ffda].map((color) => {
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.027, 0.04, 48),
      new THREE.MeshBasicMaterial({ color, depthTest: false, side: THREE.DoubleSide }),
    );
    marker.renderOrder = 10;
    return marker;
  });
  let current;
  let points = [];
  function draw(target, object, view) {
    const { width, height } = target;
    if (!width || !height) return;
    scene.add(object);
    if (target === canvas) {
      for (const [i, hole] of points.entries()) {
        if (!hole) continue;
        const marker = markers[i];
        marker.position
          .fromArray(hole.point)
          .multiplyScalar(object.scale.x)
          .applyQuaternion(object.quaternion)
          .add(object.position);
        marker.quaternion.copy(view.quaternion);
        scene.add(marker);
      }
    }
    const span = Math.min(width, height);
    view.right = (0.74 * width) / span;
    view.left = -view.right;
    view.top = (0.74 * height) / span;
    view.bottom = -view.top;
    view.updateProjectionMatrix();
    const buffer = renderer.domElement;
    if (buffer.width < width || buffer.height < height)
      renderer.setSize(Math.max(width, buffer.width), Math.max(height, buffer.height), false);
    renderer.setViewport(0, 0, width, height);
    try {
      render(scene, view);
    } finally {
      scene.remove(object, ...markers);
    }
    const ctx = target.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(buffer, 0, buffer.height - height, width, height, 0, 0, width, height);
  }
  function redraw() {
    if (current) draw(canvas, current, camera);
  }
  function fit() {
    camera.position.copy(eye.position);
    camera.zoom = 1;
    controls.update();
    redraw();
  }
  const thumbCamera = camera.clone();
  thumbCamera.position.copy(eye.position);
  thumbCamera.lookAt(0, 0, 0);
  controls.addEventListener('change', redraw);
  function resize() {
    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    redraw();
  }
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);
  $('resetPreview').onclick = fit;
  return {
    mark(holes) {
      points = holes;
      redraw();
    },
    show(object) {
      points = [];
      current = object;
      if (object) fit();
      else canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    },
    thumbnail(target, object) {
      draw(target, object, thumbCamera);
    },
  };
}

export function createPreview(models, onSelect) {
  const canvas = $('partCanvas');
  const status = $('previewState');
  const large = $('loadPreview');
  const shown = new Set();
  const subjects = new WeakMap();
  const components = new Map();
  let renderer, selected, active, job, timer;
  const visible = window.IntersectionObserver && new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting && target.isConnected) shown.add(target);
        else shown.delete(target);
      }
      pump();
    },
    { root: $('partResults') },
  );

  function release() {
    clearTimeout(timer);
    timer = null;
    job?.abort();
    job = null;
    renderer?.show(null);
    if (active && models.get(active.info.code) !== active) active.geometry.dispose();
    active = null;
    selected?.setAttribute('aria-pressed', 'false');
    selected = null;
  }
  function clear() {
    release();
    visible?.disconnect();
    shown.clear();
  }
  function close() {
    clear();
    for (const [code, model] of components) {
      if (models.get(code) !== model) model.geometry.dispose();
    }
    components.clear();
  }
  function select(button) {
    if (button === selected) return;
    release();
    selected = button;
    selected.setAttribute('aria-pressed', 'true');
    onSelect(subjects.get(button.querySelector('canvas')).code);
    $('previewSize').textContent = '';
    $('resetPreview').hidden = large.hidden = true;
    status.textContent = 'Loading preview…';
    timer = setTimeout(() => {
      timer = null;
      pump(button);
    }, 120);
  }
  async function assembly(part, read, signal) {
    const loaded = new Map();
    for (const code of part.cad.codes) {
      if (synthetic(code)) continue;
      let model = models.get(code) ?? components.get(code);
      if (!model) {
        model = await read(code);
        if (!model || signal.aborted) {
          model?.geometry.dispose();
          return null;
        }
        prepareBenchModel(code, model);
        components.set(code, model);
      }
      loaded.set(code, model);
    }
    return assemblyObject(part, loaded);
  }
  // Only one decode runs at a time. A new selection takes priority over visible thumbnails.
  async function pump(button, explicit = false) {
    if (!selected || job || timer) return;
    const target = button?.querySelector('canvas') ?? shown.values().next().value;
    if (!target) return;
    const { code, part } = subjects.get(target);
    shown.delete(target);

    const controller = new AbortController();
    job = controller;
    const read = (c) =>
      readBenchModel(c, {
        flat: true,
        signal: controller.signal,
        maxBytes: explicit ? Infinity : (button ? 8 : 2) * 1024 * 1024,
      });
    let model, object;
    try {
      if (part) object = await assembly(part, read, controller.signal);
      else {
        model = models.get(code) ?? (await read(code));
        object = model && hardwareMesh(model.fitted ?? model);
      }
      if (controller.signal.aborted) return;
      visible?.unobserve(target);
      if (!object) {
        target.hidden = true;
        if (button) {
          status.textContent = '';
          large.hidden = false;
        }
        return;
      }
      renderer ??= createRenderer(canvas);
      target.hidden = false;
      renderer.thumbnail(target, object);
      if (button) {
        renderer.show(object);
        active = model;
        onSelect(code, model);
        if (model) {
          const { min, max } = (model.fitted ?? model).info;
          $('previewSize').textContent =
            max.map((v, i) => (v - min[i]).toFixed(1)).join(' × ') + ' mm';
        }
        $('resetPreview').hidden = false;
        status.textContent = '';
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        visible?.unobserve(target);
        target.hidden = true;
        if (button) status.textContent = 'Preview unavailable. ' + error.message;
      }
    } finally {
      if (
        controller.signal.aborted &&
        target.isConnected &&
        $('partsDialog').open &&
        !target.hidden
      ) {
        visible?.unobserve(target);
        visible?.observe(target);
      }
      if (model && model !== active && model !== models.get(code)) model.geometry.dispose();
      if (job === controller) {
        job = null;
        requestAnimationFrame(() => pump());
      }
    }
  }
  large.onclick = () => {
    job?.abort();
    job = null;
    large.hidden = true;
    status.textContent = 'Loading preview…';
    pump(selected, true);
  };
  return {
    select,
    clear,
    close,
    mark: (holes) => renderer?.mark(holes),
    watch(target, entry) {
      subjects.set(target, entry);
      visible?.observe(target);
    },
    take(code) {
      if (active?.info.code === code) {
        const model = active;
        active = null;
        return model;
      }
      const model = components.get(code);
      components.delete(code);
      return model;
    },
  };
}
