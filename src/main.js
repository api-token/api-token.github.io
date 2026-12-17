import 'core-js/modules/es.array.at.js';
import 'core-js/modules/es.object.has-own.js';
import 'core-js/modules/es.string.match-all.js';
import 'core-js/modules/es.string.replace-all.js';
import 'core-js/modules/web.structured-clone.js';
import { createWebGLRenderer } from './rendering.js';
import { softboxes } from './softboxes.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createInput } from './input.js';
import { createHouse } from './house.js';
import { installOptics } from './optics.js';
import { installLandscape } from './landscape.js';
import { addChandelierDetails } from './chandelier.js';
import { addSteam } from './steam.js';
import './style.css';
import { gridMaterial } from './mechanics/gridMaterial.js';
import { connectLibrary } from './mechanics/library.js';
import { createMechanics } from './mechanics/workspace.js';
import { createEditor } from './bench/editor.js';

const canvas = document.querySelector('#world');
const status = document.querySelector('#status');
const help = document.querySelector('#help');
const helpButton = document.querySelector('#helpButton');
const doorButton = document.querySelector('#doorAction');
const benchButton = document.querySelector('#openBench');

function firstVisitHint() {
  const hint = document.querySelector('#houseHint');
  const key = 'observatory:houseHint';
  try {
    if (localStorage.getItem(key)) return hint;
    localStorage.setItem(key, 'seen');
  } catch {}
  hint.hidden = false;
  setTimeout(() => { hint.hidden = true; }, 6000);
  return hint;
}

function lightRoom(scene, renderer, reflections) {
  const ceiling = new THREE.DirectionalLight(0xffd4a1, 1.7);
  ceiling.position.set(-3, 6, 2);
  const skyLight = new THREE.DirectionalLight(0x88adff, 0.92);
  skyLight.position.set(4, 3, -6);
  scene.add(ceiling, skyLight, new THREE.HemisphereLight(0xffeed7, 0x855345, 1));
  if (!reflections) return;
  const reflection = new THREE.WebGLCubeRenderTarget(128);
  const probe = new THREE.CubeCamera(0.08, 150, reflection);
  probe.position.set(-0.4, 1.85, 0.6);
  probe.update(renderer, scene);
  scene.environment = reflection.texture;
  scene.environmentIntensity = 0.95;
}

function addLampGlow(scene, bulbs, opacity = 1) {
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
    opacity,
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

function showError(stage, error) {
  console.error(stage, error);
  status.textContent = stage + ' ' + (error.message || String(error));
  status.hidden = false;
}

async function loadLab(scene, renderer, reflections, mobile, invalidate) {
  const base = import.meta.env.BASE_URL + 'models/';
  const textures = new THREE.TextureLoader().setPath(base);
  const walls = new THREE.MeshBasicMaterial({ lightMapIntensity: Math.PI * 0.86 });
  function texture(file, apply) {
    textures.loadAsync(file).then((map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      apply(map);
      invalidate();
    }).catch((error) => console.warn('Could not use ' + file, error));
  }
  // UV0 holds the Cycles bake. UV1 keeps wood grain, prints and textiles sharp.
  function setMap(material, slot, map, channel) {
    map.flipY = false;
    map.channel = channel;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    material[slot] = map;
    material.needsUpdate = true;
  }
  function wallMap(file, slot, channel) {
    texture(file, (map) => setMap(walls, slot, map, channel));
  }
  wallMap('architecture.webp', 'lightMap', 0);
  wallMap('finishes.webp', 'map', 1);
  let landscape;
  texture('twilight.webp', (sky) => {
    landscape = installLandscape(scene, sky, textures, invalidate);
  });
  // A cached copy from before the house has fixed panels and no hinge nodes.
  const { scene: room } = await new GLTFLoader().loadAsync(base + 'observatory.glb?doors=1').catch((error) => {
    const detail = error.response ? 'HTTP ' + error.response.status : error.message;
    throw new Error('Could not load observatory.glb. ' + detail, { cause: error });
  });
  const shell = room.getObjectByName('Architecture');
  const furnishings = room.getObjectByName('Furnishings');
  if (!shell?.userData.table || !shell.userData.obstacles || !furnishings)
    throw new Error('The room model observatory.glb is missing its layout. Reload to get the latest model.');
  shell.material = walls;
  room.traverse((obj) => {
    if (obj.userData.labPanel) obj.material = walls;
    if (obj.userData.tapGrid) obj.material = gridMaterial(obj.userData.tapGrid);
  });
  furnishings.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  scene.add(room);
  lightRoom(scene, renderer, reflections);
  addChandelierDetails(room, shell.userData.glows);
  addLampGlow(room, shell.userData.glows);
  const updateSteam = addSteam(scene, shell.userData.steam, mobile.matches);
  const house = createHouse(room, async () => {
    const packed = import('three/addons/libs/meshopt_decoder.module.js').then(({ MeshoptDecoder }) =>
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'house.glb?porch=south'),
    );
    const [{ scene: model }, light, detail, mirrors] = await Promise.all([
      packed, textures.loadAsync('house-light.webp?porch=south'), textures.loadAsync('house-finishes.webp'),
      reflections && import('./mirrors.js'),
    ]);
    const structure = model.getObjectByName('Walls');
    const paint = new THREE.MeshBasicMaterial({ lightMapIntensity: walls.lightMapIntensity });
    setMap(paint, 'lightMap', light, 0);
    setMap(paint, 'map', detail, 1);
    // Quantization can put the mesh under a scale transform on the named node.
    structure.traverse((obj) => {
      if (obj.isMesh) obj.material = paint;
    });
    model.getObjectByName('Textiles')?.traverse((obj) => {
      if (obj.isMesh) obj.material = furnishings.material;
    });
    addLampGlow(model, structure.userData.glows, 0.46);
    if (mirrors) mirrors.addMirrors(model, mobile.matches);
    return model;
  }, invalidate);
  doorButton.onclick = () => house.toggle();
  return {
    room,
    table: shell.userData.table,
    house,
    updateLandscape: (camera, windows) => landscape?.(camera, windows),
    updateSteam,
  };
}

function start() {
  const { renderer, draw, supportsReflections } = createWebGLRenderer(canvas);
  const scene = new THREE.Scene();
  const gl = renderer.getContext();
  const limit = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  const mobile = matchMedia('(max-width: 810px), (any-pointer: coarse)');
  let dirty = true;
  const invalidate = () => {
    dirty = true;
  };
  let lab, houseHint;
  let requested = false;
  async function openLab() {
    requested = true;
    status.textContent = 'Opening observatory…';
    try {
      lab = await loadLab(scene, renderer, supportsReflections(), mobile, invalidate);
      lab.optics = installOptics(lab.room, editor, invalidate, mobile.matches);
      invalidate();
    } catch (error) {
      showError('The lab could not open.', error);
      status.hidden = editor.active();
    }
  }

  const eyeHeight = 1.73;
  const camera = new THREE.PerspectiveCamera(64, 1, 0.03, 150);
  camera.rotation.order = 'YXZ';
  const mechanics = createMechanics(invalidate);
  const fixture = document.getElementById('fixture');
  const editor = createEditor(scene, invalidate, resize);
  const stage = document.querySelector('#surface');
  function resize() {
    invalidate();
    const editing = editor.active();
    const workspace = editing ? editor : mechanics.active() ? mechanics : null;
    renderer.shadowMap.enabled = !!workspace;
    if (workspace && supportsReflections()) workspace.scene.environment ??= softboxes();
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const { left, top, width, height } = mechanics.active()
      ? fixture.getBoundingClientRect()
      : editing
        ? stage.getBoundingClientRect()
        : { left: 0, top: 0, width: innerWidth, height: innerHeight };
    Object.assign(canvas.style, { left: left + 'px', top: top + 'px' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, limit / Math.max(width, height)));
    renderer.setSize(width, height);
    if (mechanics.active()) return mechanics.resize(width, height);
    if (editing) return editor.fitCamera(width, height);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 78 : 64;
    camera.updateProjectionMatrix();
  }
  function reset() {
    invalidate();
    camera.position.set(-1.54, eyeHeight, 4.81);
    camera.lookAt(0, 1.49, 0);
  }
  function hardware(open) {
    document.getElementById('mechanics').hidden = !open;
    document.body.classList.toggle('editing', open);
    resize();
  }
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      if (mechanics.active()) resize();
    }).observe(fixture);
    new ResizeObserver(() => {
      if (editor.active()) resize();
    }).observe(stage);
  }
  document.getElementById('rigBench').onclick = () => {
    hardware(false);
    editor.enter();
  };
  reset();
  window.addEventListener('resize', resize);
  document.querySelector('#reset').onclick = reset;
  helpButton.onclick = () => {
    help.hidden = !help.hidden;
    helpButton.setAttribute('aria-expanded', !help.hidden);
  };
  window.addEventListener('keydown', (e) => {
    if (editor.active() || mechanics.active()) return;
    if (e.code === 'KeyE' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
      lab?.house.toggle();
    if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) reset();
    if (e.key === 'Escape' && !help.hidden) helpButton.click();
  });

  const ray = new THREE.Raycaster();
  const input = createInput(canvas, document.querySelector('#stick'), (clientX, clientY) => {
    if (!lab) return;
    const { room, table: [xMin, zMin, xMax, zMax], optics } = lab;
    ray.setFromCamera({ x: (clientX / innerWidth) * 2 - 1, y: 1 - (clientY / innerHeight) * 2 }, camera);
    const hit = ray.intersectObjects([room, editor.group]).find((hit) => hit.object.isMesh);
    if (!hit || lab.house.tap(hit.object)) return;
    const { x, y, z } = hit.point;
    if (x >= xMin && x <= xMax && z >= zMin && z <= zMax && y >= 0.75 && y <= 1.55) editor.enter();
    else optics.tap(hit.object);
  });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let advanceLake, advanceSteam;
  let lakeFrameTime = 0;
  let previous = 0;
  function frame(now) {
    const dt = Math.min(0.06, (now - previous) / 1000);
    previous = now;
    const { forward, right, dx, dy, turn } = input();
    if (mechanics.active() || editor.active()) {
      const workspace = mechanics.active() ? mechanics : editor;
      if (!dirty) return;
      draw(workspace.scene, workspace.camera);
      status.hidden = true;
      dirty = false;
      return;
    }
    if (!lab) {
      if (status.hidden) status.hidden = false;
      if (!requested) openLab();
      return;
    }
    if (dirty) lab.optics.update();
    const movingDoor = lab.house.animate(dt, camera.position, reducedMotion.matches);
    const idle = !movingDoor && !dirty && !forward && !right && !dx && !dy && !turn;
    const animating = !document.hidden && !reducedMotion.matches;
    const rippling = animating && advanceLake?.(dt);
    const steaming = animating && advanceSteam?.(dt);
    const flickering = animating && lab.house.flicker(dt, camera.position);
    if (idle) {
      if (!rippling && !steaming && !flickering) return;
      const interval = 1000 / (mobile.matches ? 30 : 60);
      const nextFrame = lakeFrameTime + interval;
      const dueBy = now + 1;
      if (dueBy < nextFrame) return;
      lakeFrameTime = dueBy >= nextFrame + interval ? now : nextFrame;
    } else {
      lakeFrameTime = now;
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
      if (!lab.house.blocked(x, p.z)) p.x = x;
      if (!lab.house.blocked(p.x, z)) p.z = z;
      p.y = eyeHeight + lab.house.floorHeight(p.x, p.z);
      houseHint ??= firstVisitHint();
      const windows = lab.house.update(camera, doorButton, houseHint);
      benchButton.classList.toggle('distant', !doorButton.hidden || p.x * p.x + p.z * p.z > 5.5 ** 2);
      advanceLake = lab.updateLandscape(camera, windows);
      advanceSteam = lab.updateSteam(camera);
    }
    draw(scene, camera);
    if (!status.hidden) status.hidden = true;
  }
  connectLibrary();
  if (location.hash === '#lab') {
    document.querySelector('#hud').hidden = false;
    resize();
  } else if (location.hash === '#hardware' || document.getElementById('local-models')) hardware(true);
  else editor.enter();

  canvas.addEventListener('webglcontextlost', () => {
    showError('Rendering paused.', new Error('The browser lost the WebGL 2 context. Waiting for it to recover.'));
  });
  canvas.addEventListener('webglcontextrestored', () => {
    status.textContent = 'Opening observatory…';
    resize();
  });
  renderer.setAnimationLoop((now) => {
    if (gl.isContextLost()) return;
    try {
      frame(now);
    } catch (error) {
      renderer.setAnimationLoop(null);
      showError('Rendering failed.', error);
    }
  });
}

try {
  start();
} catch (error) {
  showError('The observatory could not start.', error);
}
