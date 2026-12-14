import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

const lakeLevel = -3.2;
const noise = new ImprovedNoise();
const { sin, cos, hypot, PI } = Math;

// Keep the same equirectangular orientation as the room bake. Drawing the sky
// last avoids both shading the room and converting the image to six 2K faces.
function createSky(map) {
  map.wrapS = THREE.RepeatWrapping;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(126, 64, 32),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false }),
  );
  sky.scale.z = -1;
  sky.renderOrder = 10;
  return sky;
}

// A rocky shelf falls away from the foundation, with forested headlands
// reaching into the lake. Use the same height function to plant the trees.
function height(x, z) {
  const r = hypot(x, z);
  const a = Math.atan2(z, x);
  const relief = noise.noise(x * 0.21, z * 0.21, 1.5) * 0.53 + noise.noise(x * 0.71, z * 0.71, 2.6) * 0.2;
  const shelf = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 6);
  // Keep even the highest bumps under the room floor at all four corners.
  if (r < 32) {
    const slope = 0.31 + 0.084 * sin(a * 5) + 0.07 * cos(a * 8);
    return Math.min(-0.12, -0.24 - shelf * slope + relief);
  }
  const bank = 62 + 11 * sin(a * 4) + 6 * cos(a * 7) + 4 * sin(a * 13);
  const far = lakeLevel + (r - bank) * 0.23 + noise.noise(x / 12, z / 12, 1) * 3;
  return Math.min(far, -1 + 1.4 * sin(3 * a) + 0.9 * cos(9 * a)) + relief;
}

function terrain(detail, trees, stones, random) {
  // Dense rings under the windows, progressively larger steps across the water.
  const vertices = [],
    colors = [],
    uv = [],
    indices = [];
  const segments = 160;
  const rings = [];
  const snow = new THREE.Color(0x9faed0);
  const earth = new THREE.Color(0x765137);
  const amber = new THREE.Color(0xffb779);
  const color = new THREE.Color();
  for (let r = 5.7; r < 102; r += r < 12 ? 0.38 : r < 24 ? 0.9 : 3) {
    const row = vertices.length / 3;
    rings.push({ r, row });
    for (let i = 0; i < segments; i++) {
      // Stagger rows to avoid visible spokes of trees across the lake.
      const a = ((i + 0.33 * sin(row * 0.001 + i * 2.7)) * 2 * PI) / segments;
      const x = r * cos(a),
        z = r * sin(a);
      const y = height(x, z);
      vertices.push(x, y, z);
      uv.push(x / 5, z / 5);
      const near = r < 32;
      const margin = y - lakeLevel;
      // Scatter on mesh vertices so the coarse far shore still meets every trunk.
      if (margin > 0.22 && r > 10 && random() < (near ? 0.044 : 0.87)) {
        const h = near ? 0.72 + random() ** 2 * 2.8 : 2.1 + random() ** 2 * 4.3;
        trees.push({ x, y, z, h });
      }
      if (r > 7 && r < 24 && margin > -0.1 && random() < 0.025) {
        const size = 0.09 + random() ** 3 * 0.53;
        if (Math.max(Math.abs(x), Math.abs(z)) > 6 + size * 1.5) stones.push({ x, y, z, size });
      }

      const slope = near ? (height(x + 0.25, z) - height(x, z - 0.25)) * 1.8 : 0;
      const cover = THREE.MathUtils.clamp(0.66 + slope + noise.noise(x, z, 4) * 0.45, 0, 1);
      color.set(0x292a30).lerp(snow, cover * THREE.MathUtils.smoothstep(margin, 0, 1));
      if (!near) color.multiplyScalar(0.19).addScalar(0.008);
      // Light spilling from the windows onto the first few metres of snow.
      const d = Math.max(Math.abs(x), Math.abs(z)) - 6;
      if ((z < -6 && x > -3) || (x > 6 && z < 1.5)) {
        color.lerp(amber, 0.48 * Math.exp(-d * 1.05));
      }
      color.toArray(colors, row * 3 + i * 3);
    }
    if (!row) continue;
    for (let i = 0; i < segments; i++) {
      const b = row + i,
        c = row + ((i + segments - 1) % segments);
      const a = c - segments,
        d = b - segments;
      // Omit submerged quads.
      if (
        Math.max(vertices[a * 3 + 1], vertices[b * 3 + 1], vertices[c * 3 + 1], vertices[d * 3 + 1]) >=
        lakeLevel
      ) {
        indices.push(a, d, c, d, b, c);
      }
    }
  }
  // Bake soft contact shadows into the foreground once, without a shadow map.
  for (const { x, z, h, size } of [...trees, ...stones]) {
    const center = hypot(x, z);
    if (center > 25) continue;
    const radius = size ? size * 1.8 : h * 0.48;
    for (const { r, row } of rings) {
      if (Math.abs(r - center) > radius) continue;
      for (let i = row * 3; i < (row + segments) * 3; i += 3) {
        const distance = ((vertices[i] - x) ** 2 + (vertices[i + 2] - z) ** 2) / radius ** 2;
        if (distance < 1) {
          color
            .fromArray(colors, i)
            .lerp(earth, 1 - distance)
            .multiplyScalar(1 - 0.86 * (1 - distance) ** 2)
            .toArray(colors, i);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, map: detail }));
}

function lake(sky, detail) {
  // Ripple the reflected view direction in world space. Only the distant
  // skyline is sampled, so the water needs no render target or second pass.
  const material = new THREE.ShaderMaterial({
    uniforms: { sky: { value: sky }, detail: { value: detail } },
    vertexShader: `
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: `
      #include <common>
      uniform sampler2D sky;
      uniform sampler2D detail;
      varying vec3 world;
      void main() {
        vec3 ray = normalize(world - cameraPosition);
        vec2 p = world.xz;
        float wave = texture2D(detail, p * vec2(.081, .49)).r - .63;
        float chop = texture2D(detail, p * vec2(.44, .089)).r - .63;
        vec3 reflected = reflect(ray, normalize(vec3(.082 * chop, 1., .096 * wave)));
        vec3 light = texture2D(sky, equirectUv(reflected)).rgb;
        gl_FragColor = vec4(light * vec3(.46, .50, .56) + vec3(.002, .009, .016), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(96, 64), material);
  water.rotation.x = -PI / 2;
  water.position.y = lakeLevel;
  return water;
}

function rocks(stones, detail) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const { position, normal } = geometry.attributes;
  const colors = [];
  const shade = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const light = 0.65 + normal.getY(i) * 0.35 - normal.getZ(i) * 0.25;
    position.setY(i, y + 0.16 * sin(5 * position.getX(i) + position.getZ(i)));
    shade
      .set(y > 0.65 ? 0x98add0 : 0x25324a)
      .multiplyScalar(light)
      .toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, map: detail }),
    stones.length,
  );
  const rock = new THREE.Object3D();
  stones.forEach(({ x, y, z, size }, i) => {
    rock.position.set(x, y, z);
    rock.scale.set(size, size * 0.77, size * 1.42);
    rock.rotation.y = x * 3;
    rock.updateMatrix();
    mesh.setMatrixAt(i, rock.matrix);
  });
  return mesh;
}

const sites = [
  [-26, -55],
  [-16, -71],
  [5, -67],
  [13, -68.5],
  [19, -76.5],
  [31, -72.5],
  [35.6, -70.3],
  [49.9, -39.7],
  [66, -9.7],
  [69.6, -5],
  [78.7, 2],
  [67, 28],
];

function village(map) {
  map.colorSpace = THREE.SRGBColorSpace;
  const houses = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.5, 1).translate(0, 0.35, 0),
    new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.5 }),
    sites.length,
  );
  const house = new THREE.Object3D();
  sites.forEach(([x, z], i) => {
    house.position.set(x, height(x, z), z);
    house.rotation.y = Math.atan2(-x, -z) + (i % 2) * PI;
    house.scale.setScalar(1.98 + (i % 3) * 0.29);
    house.updateMatrix();
    houses.setMatrixAt(i, house.matrix);
  });
  return houses;
}

function forest(group, map, grove, trees, random) {
  const material = new THREE.MeshBasicMaterial({
    map,
    alphaTest: 0.21,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
  });
  const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const crossed = plane
    .clone()
    .rotateY(PI / 2)
    .scale(1, 1, 0.8);
  const stands = Array.from({ length: 8 }, () => []);
  const farMaterial = material.clone();
  farMaterial.map = grove;
  const near = trees.filter((t) => hypot(t.x, t.z) < 32);
  // Leave small clearings around the cabins.
  const far = trees.filter(
    ({ x, z }) => hypot(x, z) >= 32 && !sites.some(([cx, cz]) => (cx - x) ** 2 + (cz - z) ** 2 < 5.4 ** 2),
  );
  const pines = new THREE.InstancedMesh(plane, material, near.length);
  const woods = new THREE.InstancedMesh(plane, farMaterial, far.length);
  const tree = new THREE.Object3D();
  near.forEach(({ x, y, z, h }, i) => {
    tree.position.set(x, y - 0.11, z);
    tree.rotation.y = Math.atan2(x, z) + (random() - 0.5) * 0.54;
    tree.scale.set(h * (0.34 + random() * 0.22), h, h * 0.52);
    tree.updateMatrix();
    const bearing = (Math.atan2(z, x) + PI) / (2 * PI);
    pines.setMatrixAt(i, tree.matrix);
    if (hypot(x, z) < 20)
      stands[Math.floor(bearing * stands.length) % stands.length].push(tree.matrix.clone());
  });
  // Bury the outer trunks on sloping banks. Alternating the facing and
  // width breaks up the repeated silhouette of each seven-tree cluster.
  const shade = new THREE.Color();
  far.forEach(({ x, y, z, h }, i) => {
    const size = h * 1.14 + 1.12;
    tree.position.set(x, y - 0.85, z);
    tree.rotation.y = Math.atan2(x, z) + (i % 2) * PI;
    tree.scale.set(size * (1.05 + random() * 0.56), size, 1);
    tree.updateMatrix();
    woods.setMatrixAt(i, tree.matrix);
    woods.setColorAt(i, shade.setScalar(0.5 + 0.6 * THREE.MathUtils.smoothstep(hypot(x, z), 48, 96)));
  });
  woods.name = 'Far forest';
  group.add(pines, woods);

  // Keep one silhouette at every distance. Only nearby stands need a second
  // crossed layer. Hysteresis prevents repeated switches near the threshold.
  for (const stand of stands) {
    if (!stand.length) continue;
    const branches = new THREE.InstancedMesh(crossed, material, stand.length);
    stand.forEach((matrix, i) => branches.setMatrixAt(i, matrix));
    branches.computeBoundingSphere();
    const lod = new THREE.LOD();
    lod.position.copy(branches.boundingSphere.center);
    branches.position.copy(lod.position).negate();
    lod.addLevel(branches, 0);
    lod.addLevel(new THREE.Group(), 14, 0.1);
    group.add(lod);
  }
}

function createLandscape(sky, [fir, detail, chalet, grove, soil]) {
  const group = new THREE.Group();
  group.renderOrder = 1;
  fir.colorSpace = grove.colorSpace = THREE.SRGBColorSpace;
  soil.wrapS = soil.wrapT = THREE.RepeatWrapping;
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  let seed = 79;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Frame the moonlit channel and the two ends of the corner window.
  const trees = [
    [-6, -10, 7],
    [-2.7, -13, 5.7],
    [0.3, -11.5, 3.2],
    [8.6, -12.5, 6.6],
    [10, -8, 7.3],
    [13, -4, 4.1],
    [10, 2.7, 5.8],
    [12, 5, 6.6],
  ].map(([x, z, h]) => ({ x, z, h, y: height(x, z) }));
  const stones = [];
  const ground = terrain(soil, trees, stones, random);
  ground.name = 'Shore';
  group.add(ground, rocks(stones, detail), village(chalet), lake(sky, detail));
  forest(group, fir, grove, trees, random);
  return group;
}

// The only openings in tools/observatory.py are the north and east windows.
// Include the frames so even a sliver of glass keeps the landscape visible.
const windows = [
  new THREE.Box3(new THREE.Vector3(-3.1, 0.6, -6), new THREE.Vector3(6, 4, -5.7)),
  new THREE.Box3(new THREE.Vector3(5.7, 0.6, -6), new THREE.Vector3(6, 4, 1.6)),
];
const frustum = new THREE.Frustum();
const projection = new THREE.Matrix4();

function seesWindows(camera) {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  return windows.some((box) => frustum.intersectsBox(box));
}

export function installLandscape(scene, sky, textures, invalidate) {
  const dome = createSky(sky);
  const outside = new THREE.Group();
  outside.renderOrder = 2;
  outside.add(dome);
  scene.add(outside);

  let started = false;
  return (camera) => {
    outside.visible = seesWindows(camera);
    if (!outside.visible) return;
    dome.position.copy(camera.position);
    if (started) return;
    started = true;
    Promise.all([
      textures.loadAsync('/models/fir.webp'),
      textures.loadAsync('/models/scree.webp'),
      textures.loadAsync('/models/chalet.webp'),
      textures.loadAsync('/models/grove.webp'),
      textures.loadAsync('/models/ground.webp'),
    ])
      .then((maps) => {
        outside.add(createLandscape(sky, maps));
        invalidate();
      })
      .catch((error) => console.warn('Using the twilight panorama only', error));
  };
}
