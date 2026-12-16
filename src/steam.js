import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    // Turn about the vertical axis to face the camera, so the steam always rises straight up.
    vec3 root = (modelMatrix * vec4(0., 0., 0., 1.)).xyz;
    vec2 view = cameraPosition.xz - root.xz;
    vec2 facing = dot(view, view) > 1e-8 ? normalize(view) : vec2(0., 1.);
    vec3 world = root + vec3(facing.y, 0., -facing.x) * position.x + vec3(0., position.y, 0.);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float time;
  uniform float fade;
  uniform vec3 color;
  varying vec2 vUv;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f *= f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
  }

  float fbm(vec2 p) {
    float sum = 0., amplitude = .5;
    for (int i = 0; i < OCTAVES; i++) {
      sum += amplitude * noise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
      amplitude *= .5;
    }
    return sum / (1. - amplitude * 2.);
  }

  void main() {
    float h = vUv.y;
    float x = vUv.x * 2. - 1.;
    // Each wisp meanders sideways more as it rises, curls, and widens into a thinner veil.
    float clear = 1.;
    for (int i = 0; i < WISPS; i++) {
      float seed = float(i) * 1.73;
      float rise = time * (.34 + .05 * float(i));
      float sway = (noise(vec2(h * 1.2 - time * .2, seed * 3.1)) - .5) * 1.1 * h
                 + sin(h * 6. - rise * 2.6 + seed * 2.) * .1 * h;
      float u = (x - sway) / (.24 + .5 * h);
      vec2 p = vec2(u * 1.5 + seed * 5.3, h * 2.2 - rise);
      p.x += (noise(p * vec2(.9, 1.6) + seed) - .5) * 2.2 * h;
      float wisp = smoothstep(.48, .9, fbm(p)) * (1. - smoothstep(.2, 1., abs(u)));
      clear *= 1. - wisp * (1. - .45 * h);
    }
    float edges = smoothstep(0., .16, h) * (1. - smoothstep(.45, 1., h)) * (1. - smoothstep(.75, 1., abs(x)));
    gl_FragColor = vec4(color, (1. - clear) * edges * .45 * fade);
    #include <colorspace_fragment>
  }
`;

// Fades out between these distances, where the wisps are too small to read.
const near = 2.5;
const far = 4;

// Soft steam over the coffee at [x, y, z] (surface centre) with the cup's inner radius r.
// One camera-facing quad composites every wisp in its shader: one draw call, one layer of overdraw.
export function addSteam(scene, coordinates, lite) {
  if (!coordinates) return () => {};
  const [x, y, z, r] = coordinates;
  const height = r * 5.4;
  const geometry = new THREE.PlaneGeometry(r * 2.6, height).translate(0, height / 2, 0);
  const material = new THREE.ShaderMaterial({
    name: 'Steam',
    defines: { WISPS: lite ? 2 : 3, OCTAVES: lite ? 3 : 4 },
    uniforms: {
      time: { value: 7 },
      fade: { value: 1 },
      color: { value: new THREE.Color(0xfff1e2) },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });
  const steam = new THREE.Mesh(geometry, material);
  steam.name = 'Steam';
  steam.position.set(x, y, z);
  steam.updateMatrixWorld();
  scene.add(steam);

  // The quad only turns about its vertical axis, so its bounding sphere holds every orientation.
  geometry.computeBoundingSphere();
  const bounds = geometry.boundingSphere.clone().applyMatrix4(steam.matrixWorld);
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const advance = (dt) => {
    material.uniforms.time.value += dt;
    return material.visible;
  };

  return (camera) => {
    const distance = camera.position.distanceTo(bounds.center);
    material.uniforms.fade.value = 1 - THREE.MathUtils.smoothstep(distance, near, far);
    steam.visible = distance < far;
    if (!steam.visible) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    if (frustum.intersectsSphere(bounds)) return advance;
  };
}
