import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createInput } from './input.js';
import { installOptics } from './optics.js';
import './style.css';
import { createStudio } from './design/studio.js';
import { connectLibrary } from './mechanics/library.js';
import { createMechanics } from './mechanics/workspace.js';
import { createEditor } from './bench/editor.js';

const canvas = document.querySelector('#world');
const status = document.querySelector('#status');
const help = document.querySelector('#help');
const helpButton = document.querySelector('#helpButton');

function lightRoom(scene, renderer) {
  const ceiling = new THREE.DirectionalLight(0xffd4a1, 1.7);
  ceiling.position.set(-3, 6, 2);
  const skyLight = new THREE.DirectionalLight(0x88adff, 0.92);
  skyLight.position.set(4, 3, -6);
  scene.add(ceiling, skyLight, new THREE.HemisphereLight(0xffeed7, 0x855345, 1));
  const reflection = new THREE.WebGLCubeRenderTarget(128);
  const probe = new THREE.CubeCamera(0.08, 30, reflection);
  probe.position.set(-0.4, 1.85, 0.6);
  probe.update(renderer, scene);
  scene.environment = reflection.texture;
  scene.environmentIntensity = 0.95;
}

function addLampGlow(scene, bulbs) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, '#ffad51');
  glow.addColorStop(0.2, '#ff922760');
  glow.addColorStop(0.5, '#ff7b1c19');
  glow.addColorStop(1, '#ff691600');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  const material = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  for (let i = 0; i < bulbs.length; i += 4) {
    const halo = new THREE.Sprite(material);
    halo.position.fromArray(bulbs, i);
    halo.scale.setScalar(bulbs[i + 3] * 10);
    scene.add(halo);
  }
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const textures = new THREE.TextureLoader();
  const [{ scene: room }, light, finishes, sky] = await Promise.all([
    new GLTFLoader().loadAsync('/models/observatory.glb'),
    textures.loadAsync('/models/architecture.webp'),
    textures.loadAsync('/models/finishes.webp'),
    textures.loadAsync('/models/twilight.webp'),
  ]);
  const scene = new THREE.Scene();
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
  for (const map of [light, finishes]) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  // UV0 holds the Cycles bake. UV1 keeps wood grain, prints and textiles sharp.
  finishes.channel = 1;
  const shell = room.getObjectByName('Architecture');
  shell.material = new THREE.MeshBasicMaterial({
    map: finishes,
    lightMap: light,
    lightMapIntensity: Math.PI * 0.86,
  });
  room.getObjectByName('Furnishings').material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  scene.add(room);
  let dirty = true;
  const invalidate = () => {
    dirty = true;
  };
  const tap = installOptics(room, document.querySelector('#mode'), invalidate);
  lightRoom(scene, renderer);
  addLampGlow(scene, shell.userData.glows);

  const camera = new THREE.PerspectiveCamera(64, 1, 0.03, 80);
  camera.rotation.order = 'YXZ';
  const studio = createStudio(invalidate);
  const mechanics = createMechanics(invalidate);
  const fixture = document.getElementById('fixture');
  const viewport = document.querySelector('#viewport');
  const editor = createEditor(scene, invalidate, resize);
  const stage = document.querySelector('#stage');
  function resize() {
    invalidate();
    const editing = editor.active();
    const designing = studio.active();
    renderer.shadowMap.enabled = designing || editing || mechanics.active();
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const { left, top, width, height } = mechanics.active()
      ? fixture.getBoundingClientRect()
      : designing
        ? viewport.getBoundingClientRect()
        : editing
          ? stage.getBoundingClientRect()
          : { left: 0, top: 0, width: innerWidth, height: innerHeight };
    Object.assign(canvas.style, { left: left + 'px', top: top + 'px' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(width, height);
    if (mechanics.active()) return mechanics.resize(width, height);
    if (designing) return studio.resize(width, height);
    if (editing) return editor.fitCamera(width, height);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 78 : 64;
    camera.updateProjectionMatrix();
  }
  function reset() {
    invalidate();
    camera.position.set(-1.54, 1.73, 4.81);
    camera.lookAt(0, 1.49, 0);
  }
  function design(open) {
    if (editor.active()) document.querySelector('#leave').click();
    document.querySelector('#studio').hidden = !open;
    document.querySelector('#hud').hidden = open;
    document.body.classList.toggle('editing', open);
    resize();
  }
  function hardware(open) {
    document.getElementById('studio').hidden = open;
    document.getElementById('mechanics').hidden = !open;
    resize();
  }
  document.getElementById('benchHardware').onclick = () => {
    design(true);
    hardware(true);
  };
  document.getElementById('toMounts').onclick = () => hardware(true);
  document.getElementById('closeMounts').onclick = () => hardware(false);
  new ResizeObserver(() => {
    if (mechanics.active()) resize();
  }).observe(fixture);
  document.querySelector('#toLab').onclick = () => design(false);
  function breadboard() {
    if (mechanics.active()) hardware(false);
    design(false);
    editor.enter();
  }
  document.getElementById('toBench').onclick = breadboard;
  document.getElementById('rigBench').onclick = breadboard;
  for (const id of ['labDesign', 'benchDesign'])
    document.getElementById(id).onclick = () => design(true);
  new ResizeObserver(() => {
    if (studio.active()) resize();
  }).observe(viewport);
  reset();
  window.addEventListener('resize', resize);
  new ResizeObserver(() => {
    if (editor.active()) resize();
  }).observe(stage);
  document.querySelector('#reset').onclick = reset;
  helpButton.onclick = () => {
    help.hidden = !help.hidden;
    helpButton.setAttribute('aria-expanded', !help.hidden);
  };
  window.addEventListener('keydown', (e) => {
    if (editor.active() || studio.active() || mechanics.active()) return;
    if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) reset();
    if (e.key === 'Escape' && !help.hidden) helpButton.click();
  });

  const [xMin, zMin, xMax, zMax] = shell.userData.table;
  const ray = new THREE.Raycaster();
  const input = createInput(canvas, document.querySelector('#stick'), (clientX, clientY) => {
    if (!help.hidden) return helpButton.click();
    ray.setFromCamera({ x: (clientX / innerWidth) * 2 - 1, y: 1 - (clientY / innerHeight) * 2 }, camera);
    const hit = ray.intersectObjects([room, editor.group]).find((hit) => hit.object.isMesh);
    if (!hit) return;
    const { x, y, z } = hit.point;
    if (x >= xMin && x <= xMax && z >= zMin && z <= zMax && y >= 0.75 && y <= 1.55) editor.enter();
    else tap(hit.object);
  });
  const bounds = shell.userData.obstacles;
  function blocked(x, z) {
    const radius = 0.25;
    for (let i = 0; i < bounds.length; i += 4) {
      if (
        x > bounds[i] - radius &&
        x < bounds[i + 2] + radius &&
        z > bounds[i + 1] - radius &&
        z < bounds[i + 3] + radius
      )
        return true;
    }
    return false;
  }
  let previous = 0;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.06, (now - previous) / 1000);
    previous = now;
    const { forward, right, dx, dy, turn } = input();
    if (mechanics.active()) {
      if (dirty) renderer.render(mechanics.scene, mechanics.camera);
      dirty = false;
      return;
    }
    if (studio.active()) {
      if (dirty) renderer.render(studio.scene, studio.camera);
      dirty = false;
      return;
    }
    if (editor.active()) {
      if (dirty) renderer.render(editor.scene, editor.camera);
      dirty = false;
      return;
    }
    if (!dirty && !forward && !right && !dx && !dy && !turn) return;
    dirty = false;
    const rotation = camera.rotation;
    rotation.y -= dx * 0.004 + turn * dt * 1.8;
    rotation.x = THREE.MathUtils.clamp(rotation.x - dy * 0.004, -1.45, 1.45);
    const speed = dt * 2.65;
    const cos = Math.cos(rotation.y),
      sin = Math.sin(rotation.y);
    const p = camera.position;
    const x = p.x + speed * (right * cos - forward * sin);
    const z = p.z - speed * (forward * cos + right * sin);
    if (!blocked(x, p.z)) p.x = x;
    if (!blocked(p.x, z)) p.z = z;
    renderer.render(scene, camera);
  });
  connectLibrary();
  status.hidden = true;
  if (location.hash === '#lab') {
    document.querySelector('#hud').hidden = false;
    resize();
  } else if (location.hash === '#hardware' || document.getElementById('local-models')) {
    design(true);
    hardware(true);
  } else if (location.hash === '#design') design(true);
  else editor.enter();
}

start().catch((error) => {
  console.error(error);
  status.textContent = 'The lab couldn’t load. Check your connection and enable WebGL 2, then reload.';
});
