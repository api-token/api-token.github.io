import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { softboxes } from '../design/hardware.js';
import { stages } from './stages.js';
import { readBenchModel } from './models.js';

const $ = (id) => document.getElementById(id);

// A single WebGL context draws the interactive view and the small stills in the list.
function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const scene = new THREE.Scene();
  scene.environment = softboxes();
  const key = new THREE.DirectionalLight(0xfff5e8, 2.7);
  key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight(0xb7dcff, 3);
  rim.position.set(-3, 2, -3);
  scene.add(key, rim, new THREE.HemisphereLight(0xeef4ff, 0x808da3, 1.4));
  const material = new THREE.MeshStandardMaterial({
    color: 0x8897aa,
    metalness: 0.65,
    roughness: 0.32,
    flatShading: true,
    side: THREE.DoubleSide,
  });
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
  function draw(target, model, view) {
    const { geometry, info } = model;
    const { width, height } = target;
    if (!width || !height) return;
    const size = new THREE.Vector3(...info.max).sub(new THREE.Vector3(...info.min));
    const mesh = new THREE.Mesh(geometry, model.material ?? material);
    mesh.scale.setScalar(1 / (Math.max(size.x, size.y, size.z) || 1));
    mesh.position.fromArray(info.min).addScaledVector(size, 0.5).multiplyScalar(-mesh.scale.x);
    const rotation = info.code === 'KM100' ? -90 : stages[info.code]?.rotateX;
    if (rotation && !model.illustrated) {
      mesh.rotation.x = THREE.MathUtils.degToRad(rotation);
      mesh.position.applyQuaternion(mesh.quaternion);
    }
    scene.add(mesh);
    if (target === canvas) {
      for (const [i, hole] of points.entries()) {
        if (!hole) continue;
        const marker = markers[i];
        marker.position
          .fromArray(hole.point)
          .multiplyScalar(mesh.scale.x)
          .applyQuaternion(mesh.quaternion)
          .add(mesh.position);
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
      renderer.render(scene, view);
    } finally {
      scene.remove(mesh, ...markers);
    }
    const ctx = target.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(buffer, 0, buffer.height - height, width, height, 0, 0, width, height);
  }
  function redraw() {
    if (current) draw(canvas, current, camera);
  }
  function fit() {
    camera.position.set(2.6, 1.9, 4.4);
    camera.zoom = 1;
    controls.update();
    redraw();
  }
  const thumbCamera = camera.clone();
  thumbCamera.position.set(2.6, 1.9, 4.4);
  thumbCamera.lookAt(0, 0, 0);
  controls.addEventListener('change', redraw);
  function resize() {
    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    redraw();
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  $('resetPreview').onclick = fit;
  return {
    mark(holes) {
      points = holes;
      redraw();
    },
    show(model) {
      points = [];
      current = model;
      if (model) fit();
      else canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    },
    thumbnail(target, model) {
      draw(target, model, thumbCamera);
    },
  };
}

export function createPreview(models, onSelect) {
  const canvas = $('partCanvas');
  const status = $('previewState');
  const large = $('loadPreview');
  const shown = new Set();
  let renderer, selected, active, job, timer;
  const visible = new IntersectionObserver(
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
    visible.disconnect();
    shown.clear();
  }
  function select(button) {
    if (button === selected) return;
    release();
    selected = button;
    selected.setAttribute('aria-pressed', 'true');
    $('previewCode').textContent = button.dataset.code;
    onSelect(button.dataset.code);
    $('previewSize').textContent = '';
    $('resetPreview').hidden = large.hidden = true;
    status.textContent = 'Loading preview…';
    timer = setTimeout(() => {
      timer = null;
      pump(button);
    }, 120);
  }
  // Only one decode runs at a time. A new selection takes priority over visible thumbnails.
  async function pump(button, explicit = false) {
    if (!selected || job || timer) return;
    const target = button?.querySelector('canvas') ?? shown.values().next().value;
    if (!target) return;
    const code = target.dataset.code;
    shown.delete(target);

    const controller = new AbortController();
    job = controller;
    let model;
    try {
      model =
        models.get(code) ??
        (await readBenchModel(code, {
          flat: true,
          signal: controller.signal,
          maxBytes: explicit ? Infinity : (button ? 8 : 2) * 1024 * 1024,
        }));
      if (controller.signal.aborted) return;
      visible.unobserve(target);
      if (!model) {
        target.hidden = true;
        if (button) {
          status.textContent = '';
          large.hidden = false;
        }
        return;
      }
      renderer ??= createRenderer(canvas);
      target.hidden = false;
      renderer.thumbnail(target, model);
      if (button) {
        renderer.show(model);
        active = model;
        onSelect(code, model);
        const { min, max } = model.info;
        $('previewSize').textContent =
          max.map((v, i) => (v - min[i]).toFixed(1)).join(' × ') + ' mm';
        $('resetPreview').hidden = false;
        status.textContent = '';
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        visible.unobserve(target);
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
        visible.unobserve(target);
        visible.observe(target);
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
    mark: (holes) => renderer?.mark(holes),
    watch: (target) => visible.observe(target),
    take(code) {
      if (active?.info.code !== code) return;
      const model = active;
      active = null;
      return model;
    },
  };
}
