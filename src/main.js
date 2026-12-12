import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createInput } from './input.js';
import { installOptics } from './optics.js';
import './style.css';

const canvas = document.querySelector('#world');
const status = document.querySelector('#status');
const help = document.querySelector('#help');
const helpButton = document.querySelector('#helpButton');

function lightRoom(scene, room, renderer) {
  const ceiling = new THREE.DirectionalLight(0xffe6cb, 1.5);
  ceiling.position.set(-3, 6, 1);
  const laser = new THREE.PointLight(0xff2711, 1.1, 3);
  laser.position.set(0.3, 1.75, -0.27);
  scene.add(ceiling, laser, new THREE.HemisphereLight(0xb5d5ff, 0x827571, 1.1));
  const reflection = new THREE.WebGLCubeRenderTarget(128);
  const probe = new THREE.CubeCamera(0.08, 30, reflection);
  probe.position.set(-0.4, 1.85, 0.6);
  probe.update(renderer, scene);
  scene.environment = reflection.texture;
  scene.environmentIntensity = 0.72;

  const texture = document.createElement('canvas');
  texture.width = texture.height = 128;
  const ctx = texture.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, '#ffcab9');
  gradient.addColorStop(0.1, '#ff261994');
  gradient.addColorStop(1, '#ff000000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const material = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(texture),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const [x, z] of [
    [-0.83, 0.38],
    [-0.49, 0.38],
    [0.52, 0.38],
    [1.48, 0.38],
    [1.48, -0.46],
    [-0.61, -0.46],
  ]) {
    const dot = new THREE.Sprite(material);
    dot.scale.setScalar(0.25);
    dot.position.set(x, 1.36, z);
    room.add(dot);
  }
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
  lightRoom(scene, room, renderer);
  if (renderer.extensions.has('EXT_color_buffer_float') && !matchMedia('(pointer: coarse)').matches) {
    addFloorReflection(scene);
  }

  const camera = new THREE.PerspectiveCamera(58, 1, 0.03, 80);
  camera.rotation.order = 'YXZ';
  function resize() {
    invalidate();
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 78 : 58;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  function reset() {
    invalidate();
    camera.position.set(1.52, 1.73, 4.48);
    camera.lookAt(-0.07, 1.46, 0);
  }
  resize();
  reset();
  window.addEventListener('resize', resize);
  document.querySelector('#reset').onclick = reset;
  helpButton.onclick = () => {
    help.hidden = !help.hidden;
    helpButton.setAttribute('aria-expanded', !help.hidden);
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) reset();
    if (e.key === 'Escape' && !help.hidden) helpButton.click();
  });

  const ray = new THREE.Raycaster();
  const input = createInput(canvas, document.querySelector('#stick'), (x, y) => {
    if (!help.hidden) return helpButton.click();
    ray.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, camera);
    tap(ray.intersectObject(room).find((hit) => hit.object.isMesh)?.object);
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
  status.hidden = true;
  document.querySelector('#hud').hidden = false;
}

start().catch((error) => {
  console.error(error);
  status.textContent = 'The lab couldn’t load. Check your connection and enable WebGL 2, then reload.';
});
