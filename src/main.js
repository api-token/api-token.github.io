import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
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
  const ceiling = new THREE.DirectionalLight(0xffe6cb, 1.5);
  ceiling.position.set(-3, 6, 1);
  scene.add(ceiling, new THREE.HemisphereLight(0xb5d5ff, 0x827571, 1.1));
  const reflection = new THREE.WebGLCubeRenderTarget(128);
  const probe = new THREE.CubeCamera(0.08, 30, reflection);
  probe.position.set(-0.4, 1.85, 0.6);
  probe.update(renderer, scene);
  scene.environment = reflection.texture;
  scene.environmentIntensity = 0.72;
}

function addFloorReflection(scene) {
  const floor = new Reflector(new THREE.PlaneGeometry(12, 12), {
    textureWidth: 384,
    textureHeight: 256,
    multisample: 0,
    shader: {
      ...Reflector.ReflectorShader,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        varying vec4 vUv;
        void main() {
          vec2 uv = vUv.xy / vUv.w;
          vec3 tint = vec3(0.);
          for (int i = -3; i <= 3; i++) {
            tint += texture2D(tDiffuse, uv + vec2(0., float(i) * .005)).rgb;
          }
          gl_FragColor = vec4(tint / 7., .155);
          #include <colorspace_fragment>
        }`,
    },
  });
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.001;
  floor.material.transparent = true;
  floor.material.depthWrite = false;
  scene.add(floor);
  return floor;
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const textures = new THREE.TextureLoader();
  const [{ scene: room }, light, sky] = await Promise.all([
    new GLTFLoader().loadAsync('/models/observatory.glb'),
    textures.loadAsync('/models/architecture.webp'),
    textures.loadAsync('/models/twilight.webp'),
  ]);
  const scene = new THREE.Scene();
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.colorSpace = light.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
  light.flipY = false;
  light.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const shell = room.getObjectByName('Architecture');
  shell.material = new THREE.MeshBasicMaterial({ map: light });
  scene.add(room);
  let dirty = true;
  const invalidate = () => {
    dirty = true;
  };
  const tap = installOptics(room, document.querySelector('#mode'), invalidate);
  lightRoom(scene, renderer);
  const mirror =
    renderer.extensions.has('EXT_color_buffer_float') && !matchMedia('(pointer: coarse)').matches
      ? addFloorReflection(scene)
      : null;

  const camera = new THREE.PerspectiveCamera(58, 1, 0.03, 80);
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
    if (mirror) mirror.visible = !editing;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(width, height);
    if (mechanics.active()) return mechanics.resize(width, height);
    if (designing) return studio.resize(width, height);
    if (editing) return editor.fitCamera(width, height);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 78 : 58;
    camera.updateProjectionMatrix();
  }
  function reset() {
    invalidate();
    camera.position.set(1.52, 1.73, 4.48);
    camera.lookAt(-0.07, 1.46, 0);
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

  const ray = new THREE.Raycaster();
  const input = createInput(canvas, document.querySelector('#stick'), (clientX, clientY) => {
    if (!help.hidden) return helpButton.click();
    ray.setFromCamera({ x: (clientX / innerWidth) * 2 - 1, y: 1 - (clientY / innerHeight) * 2 }, camera);
    const hit = ray.intersectObjects([room, editor.group]).find((hit) => hit.object.isMesh);
    if (!hit) return;
    const { x, y, z } = hit.point;
    if (Math.abs(x) <= 2.17 && Math.abs(z) <= 1.03 && y >= 0.75 && y <= 1.55) editor.enter();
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
  if (location.hash === '#hardware' || document.getElementById('local-models')) {
    design(true);
    hardware(true);
  } else if (location.hash === '#design') design(true);
  else editor.enter();
}

start().catch((error) => {
  console.error(error);
  status.textContent = 'The lab couldn’t load. Check your connection and enable WebGL 2, then reload.';
});
