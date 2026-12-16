import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { firVariants, plantFirs } from './firs.js';

const lakeLevel = -3.2;
const nearSetback = 5.5;
const gravel = new THREE.Color(0x586b83);
const contactSpan = 73.5;
const contactOffset = 8.75;
const rockStretch = 1.42;
const rockYaw = (x) => x * 3;
const noise = new ImprovedNoise();
const { sin, cos, hypot, PI } = Math;

function randomSequence(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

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

// Two irregular shorelines bound the lake. Measure inland horizontally so a
// pine on the side of a point also clears the water in the neighbouring cove.
function islandRadius(a) {
  return 21.6 + 1.15 * sin(3 * a) - 1.22 * sin(6 * a + 0.8) + 0.68 * cos(9 * a) + 0.3 * sin(15 * a);
}

// Extend the island toward the west and south wings. Taper to zero
// before reaching either lab view.
function extension(a) {
  return 18 * THREE.MathUtils.smoothstep(sin(a) - cos(a), -0.6, 0.9);
}

function nearRadius(a) {
  return islandRadius(a) + extension(a);
}

function farRadius(a) {
  return 62 + 8 * sin(4 * a + 0.68) + 4.5 * cos(7 * a) + 2.5 * sin(13 * a + 1.1);
}

function shorelineDistance(radius, near) {
  const samples = 320;
  const coast = Array.from({ length: samples }, (_, i) => {
    const a = (i * 2 * PI) / samples;
    return new THREE.Vector2(radius(a) * cos(a), radius(a) * sin(a));
  });
  const point = new THREE.Vector2();
  return (x, z, a, r) => {
    point.set(x, z);
    const radial = radius(a) - r;
    // Start at the exact radial crossing. Only scan the local arc for a
    // closer point. The two shores never double back around the lab.
    const center = Math.round((a * coast.length) / (2 * PI)) + coast.length;
    let closest = radial ** 2;
    for (let i = center - 40; i <= center + 40; i++) {
      closest = Math.min(closest, point.distanceToSquared(coast[i % coast.length]));
    }
    return Math.sign(near ? radial : -radial) * Math.sqrt(closest);
  };
}

// Rise gently across five metres of washed gravel before climbing into the
// forest. Spread the change in grade over two metres (see docs/lakeshore.md).
function elevation(x, z, inland, near) {
  if (inland < 0) return lakeLevel + inland * 0.065 - Math.max(0, -inland - 3) * 0.22;
  const grade = 0.118 + 0.014 * noise.noise(x / 8, z / 8, 2);
  // Effective run on the upper bank, with grade ramping up from 4 to 6 m.
  const upper = inland < 6 ? Math.max(0, inland - 4) ** 2 / 4 : inland - 5;
  const relief = noise.noise(x * 0.21, z * 0.21, 1.5) * 0.15 + noise.noise(x * 0.71, z * 0.71, 2.6) * 0.045;
  const roughness = relief * THREE.MathUtils.smoothstep(inland, 4, 9);
  if (near) {
    // Retain the rounded grade under the lab's corner windows.
    const run = x > 0 && z < 0 ? Math.max(0, (x ** 8 + z ** 8) ** (1 / 8) - 6) : houseDistance(x, z);
    const rise = -0.24 - lakeLevel - grade * 5;
    return Math.min(-0.12, lakeLevel + grade * (inland - upper) + (rise * upper) / (upper + run) + roughness);
  }
  const ridge = -0.7 + noise.noise(x / 12, z / 12, 1) * 2.6;
  const slope = lakeLevel + grade * inland + upper * 0.095;
  return Math.min(slope, Math.max(-1.65, ridge)) + roughness;
}

// Horizontal distance to the wall centre lines and stoop in tools/house/plan.py.
// Use the same outline for the grade and clearance around the house.
function houseDistance(x, z) {
  return Math.min(
    hypot(Math.max(-19.2 - x, 0, x - 6), Math.max(-6 - z, 0, z - 10.2)),
    hypot(Math.max(-18 - x, 0, x - 6), Math.max(10.2 - z, 0, z - 17.8)),
    hypot(Math.max(-12 - x, 0, x - 6), Math.max(17.8 - z, 0, z - 19.5)),
    hypot(Math.max(-21.2 - x, 0, x + 19.2), Math.max(6.1 - z, 0, z - 10.1)),
  );
}

function terrain(soil, detail, random) {
  const trees = [],
    stones = [];
  // Dense rings under the windows, progressively larger steps across the water.
  const vertices = [],
    radii = [],
    colors = [],
    indices = [],
    submerged = [];
  const segments = 192;
  const scatterDistance = shorelineDistance(islandRadius, true);
  const nearDistance = shorelineDistance(nearRadius, true);
  const farDistance = shorelineDistance(farRadius, false);
  const plant = (x, z, h, inland = nearDistance(x, z, Math.atan2(z, x), hypot(x, z))) => {
    if (inland <= nearSetback || houseDistance(x, z) <= Math.max(2.4, 0.5 + h * 0.48)) return false;
    trees.push({ x, z, h, y: elevation(x, z, inland, true) });
    return true;
  };
  // Frame the moonlit channel and the two ends of the corner window.
  plant(-6, -10, 7);
  plant(-2.7, -13, 5.7);
  plant(0.3, -11.5, 3.2);
  plant(6.95, -11.65, 6.6);
  plant(8.4, -10.6, 3.6);
  plant(10, -8, 7.3);
  plant(12, -5.3, 4.6);
  plant(13.8, -5.4, 2.3);
  plant(14.4, -4.3, 3.0);
  plant(10, 2.7, 5.8);
  plant(12, 5, 6.6);
  // Replant displaced firs in scatter order to retain their seeded crowns.
  const transplants = [[-10.5, -10], [-15, -11], [-24, -4], [-26, 1], [-24, 14]];
  const yAt = (index) => vertices[index * 3 + 1];
  const snow = new THREE.Color(0x9faed0);
  const amber = new THREE.Color(0xffb779);
  const color = new THREE.Color();
  const outerLimit = 102;
  for (let r = 5.7, step; r < outerLimit; r += step) {
    step = r < 29 ? 0.5 : r < 41 ? 4 : r < 84 ? 1.6 : 3;
    const area = (2 * PI * r * step) / segments;
    const near = r < 32;
    const distance = near ? nearDistance : farDistance;
    const row = vertices.length / 3;
    for (let i = 0; i < segments; i++) {
      // Stagger rows to avoid visible spokes of trees across the lake.
      const a = ((i + 0.33 * sin(row * 0.001 + i * 2.7)) * 2 * PI) / segments;
      // Stretch the inner rings up to the beach, then take up the added
      // length under open water. The opposite bank keeps its original mesh.
      const shift = extension(a) * Math.min(1, (r - 5.7) / 12, Math.max(0, (48 - r) / 20));
      const radius = r + shift;
      radii.push(r);
      const x = radius * cos(a),
        z = radius * sin(a);
      const inland = distance(x, z, a, radius);
      const y = elevation(x, z, inland, near);
      vertices.push(x, y, z);
      const margin = y - lakeLevel;
      // Scatter on mesh vertices so the coarse far shore still meets every trunk.
      if (near) {
        // Scatter on the original rings so the new headland doesn't reshuffle
        // the lab's trees and rocks or the forest across the lake.
        const scatter = scatterDistance(r * cos(a), r * sin(a), a, r);
        if (r > 10 && scatter > nearSetback && random() < area * 0.08) {
          const h = 0.72 + random() ** 2 * 2.8;
          // Leave the two main window sight lines open.
          const moon = z < -6 && Math.abs(x - 2.43 + (z + 5.1) * 0.36) < (-5.1 - z) * 0.25;
          const east = x > 6 && Math.abs(z + 1.08) < (x - 5.16) * 0.22;
          if (!moon && !east) {
            if (!plant(x, z, h, inland) && transplants.length) plant(...transplants.shift(), h);
          }
        }
        if (r > 7 && scatter > 5 && random() < area * 0.065) {
          const size = 0.09 + random() ** 3 * 0.53;
          if (inland > 5 && houseDistance(x, z) > 0.3 + size * rockStretch) {
            stones.push({ x, y, z, size });
          }
        }
      } else if (inland > 7 && random() < area * 0.105) {
        trees.push({ x, y, z, h: 2.1 + random() ** 2 * 4.3, far: true, outer: r + step >= outerLimit });
      }

      const cover = THREE.MathUtils.clamp(
        0.68 + noise.noise(x * 0.39, z * 0.39, 1) * 0.55 + noise.noise(x, z, 4) * 0.45,
        0,
        1,
      );
      color.set(0x1e2a41).lerp(snow, cover * THREE.MathUtils.smoothstep(margin, 0, 1));
      if (!near) color.multiplyScalar(0.078).addScalar(0.003);
      const beach = 1 - THREE.MathUtils.smoothstep(inland, 3.4, 6.1);
      color.lerp(gravel, beach * (near ? 0.89 : 0.43));
      color.multiplyScalar(1 + beach * noise.noise(x * 0.72, z * 0.72, 5.3) * 0.52);
      // Light spilling from the windows onto the first few metres of snow.
      const d = Math.max(Math.abs(x), Math.abs(z)) - 6;
      if (d < 3 && ((z < -6 && x > -3) || (x > 6 && z < 1.5))) {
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
      // Share the shoreline triangles so the shallow-water tint follows the bank.
      const high = Math.max(yAt(a), yAt(b), yAt(c), yAt(d));
      const low = Math.min(yAt(a), yAt(b), yAt(c), yAt(d));
      if (high >= lakeLevel) indices.push(a, d, c, d, b, c);
      if (low <= lakeLevel) submerged.push(a, d, c, d, b, c);
    }
  }
  // Frame the new windows in small stands, leaving open water straight ahead.
  plant(-18.6, -11.7, 5.9);
  plant(-20.3, -10, 3.8);
  plant(-26.5, -8, 5.3);
  plant(-25, 5.9, 6.1);
  plant(-28, 4.7, 3.9);
  plant(-27, 12.8, 4.9);
  plant(-23, 21.4, 6.4);
  plant(-20.1, 23, 4.1);
  plant(-12.6, 25.5, 5.8);
  plant(-13.8, 27.6, 3.8);
  plant(-6.6, 28.7, 5.4);
  plant(-4.7, 27.9, 2.3);
  plant(5.3, 24.5, 6.4);
  plant(7.6, 25.1, 3.6);
  plant(11.7, 13.2, 5.7);
  plant(13.5, 19.4, 4.8);
  const cobbles = scatterCobbles(vertices, radii, random);
  // The terrain vertices are close enough for the broad shadows under the firs.
  const nearEnd = radii.findIndex((r) => r >= 32) * 3;
  for (const { x, z, h, far } of trees) {
    if (far) continue;
    const radius = h * 0.48;
    for (let i = 0; i < nearEnd; i += 3) {
      const distance = ((vertices[i] - x) ** 2 + (vertices[i + 2] - z) ** 2) / radius ** 2;
      if (distance < 1) {
        color
          .fromArray(colors, i)
          .multiplyScalar(1 - 0.86 * (1 - distance) ** 2)
          .toArray(colors, i);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const water = new THREE.BufferGeometry();
  water.setAttribute('position', geometry.attributes.position);
  water.setAttribute('ring', new THREE.Float32BufferAttribute(radii, 1));
  water.setIndex(submerged);
  const contact = contactShadows(stones, cobbles, trees);
  const ground = new THREE.Mesh(geometry, groundMaterial(soil, detail, contact));
  return { ground, water, contact, trees, stones, cobbles };
}

function contactShadows(stones, cobbles, trees) {
  // Keep the original texel size and origin under the lab windows.
  const width = 1344;
  const pixels = new Uint8Array(width * width);
  const scale = width / contactSpan;
  function stamp(x, z, size, stretch, yaw) {
    const cx = (x + contactOffset) * scale + width / 2 - 0.5;
    const cz = (z - contactOffset) * scale + width / 2 - 0.5;
    const radius = size * scale;
    const extent = radius * stretch * 1.55;
    const c = cos(yaw), s = sin(yaw);
    for (let j = Math.max(0, Math.ceil(cz - extent)); j <= Math.min(width - 1, cz + extent); j++) {
      for (let i = Math.max(0, Math.ceil(cx - extent)); i <= Math.min(width - 1, cx + extent); i++) {
        const u = (i - cx) * c - (j - cz) * s;
        const v = (i - cx) * s + (j - cz) * c;
        const distance = hypot(u, v / stretch) / radius;
        const shade = 1 - THREE.MathUtils.smoothstep(distance, 0.65, 1.55);
        const index = j * width + i;
        pixels[index] = Math.max(pixels[index], 255 * shade);
      }
    }
  }
  for (const { x, z, size } of [...stones, ...cobbles]) {
    if (hypot(x, z) <= 45) stamp(x, z, size, rockStretch, rockYaw(x));
  }
  for (const { x, z, h, far } of trees) {
    if (!far) stamp(x, z, Math.max(0.09, h * 0.048), 1, 0);
  }
  const texture = new THREE.DataTexture(pixels, width, width, THREE.RedFormat);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const contactShader = `
  uniform sampler2D contact;
  float shadowAt(vec2 p) {
    return texture2D(contact, (p + vec2(${contactOffset}, -${contactOffset})) / ${contactSpan} + .5).r;
  }
`;

function groundMaterial(soil, detail, contact) {
  return new THREE.ShaderMaterial({
    name: 'Landscape',
    vertexColors: true,
    uniforms: {
      soil: { value: soil },
      detail: { value: detail },
      level: { value: lakeLevel },
      contact: { value: contact },
    },
    vertexShader: `
      varying vec3 point;
      varying vec3 tint;
      void main() {
        point = position;
        tint = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D soil;
      uniform sampler2D detail;
      ${contactShader}
      uniform float level;
      varying vec3 point;
      varying vec3 tint;
      void main() {
        float height = point.y - level;
        float lab = 1. - smoothstep(8., 10.5, length(point.xz));
        float west = smoothstep(13., 19., -point.x);
        float upland = smoothstep(1.5, 2.35, height) * max(lab, west);
        float grain = texture2D(detail, point.xz * .58).r;
        vec3 surface = mix(vec3(grain), texture2D(soil, point.xz * .2).rgb, upland);
        float wet = 1. - smoothstep(.01, .13, height + .18 * (grain - .63));
        float shadow = shadowAt(point.xz);
        gl_FragColor = vec4(tint * surface * (1. - .62 * wet) * (1. - .82 * shadow), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

function lake(sky, detail, geometry, contact) {
  // Ripple the reflected view direction in world space. Only the distant
  // skyline is sampled, so the water needs no render target or second pass.
  const material = new THREE.ShaderMaterial({
    name: 'Landscape',
    uniforms: { sky: { value: sky }, detail: { value: detail }, contact: { value: contact }, time: { value: 0 } },
    vertexShader: `
      varying vec3 world;
      varying float depth;
      varying float radius;
      attribute float ring;
      void main() {
        radius = ring;
        world = (modelMatrix * vec4(position.x, 0., position.z, 1.)).xyz;
        depth = world.y - position.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: `
      #include <common>
      uniform sampler2D sky;
      uniform sampler2D detail;
      ${contactShader}
      uniform float time;
      varying vec3 world;
      varying float depth;
      varying float radius;
      void main() {
        vec3 ray = normalize(world - cameraPosition);
        vec2 p = world.xz;
        float wave = texture2D(detail, p * vec2(.081, .49) + time * vec2(.024, .096)).r - .63;
        float chop = texture2D(detail, p * vec2(.44, .089) + time * vec2(-.064, .016)).r - .63;
        vec2 swell = vec2(.002, .010) * sin(dot(p, vec2(.24, 1.2)) - 2.3 * time)
                   + vec2(-.008, .004) * sin(dot(p, vec2(-.86, .43)) - 1.9 * time);
        vec2 slope = vec2(.082 * chop, .096 * wave) + swell * smoothstep(0., .5, depth);
        vec3 reflected = reflect(ray, normalize(vec3(slope.x, 1., slope.y)));
        vec2 uv = equirectUv(reflected);
        // Bring the panorama's fir silhouettes into the far bank reflection.
        float farBank = smoothstep(28., 45., radius);
        float trees = farBank * (1. - smoothstep(0., 5.5, depth + 1.4 * wave));
        vec3 canopy = texture2D(sky, vec2(uv.x, .46 + .014 * depth + .05 * chop)).rgb;
        vec3 light = mix(texture2D(sky, uv).rgb, canopy, trees * .93);
        vec3 deep = light * vec3(.46, .50, .56) + vec3(.002, .009, .016);
        vec3 shallow = vec3(.016, .055, .078) * (1. + wave + chop) + light * .24;
        shallow *= (1. - .55 * farBank) * (.68 + .32 * smoothstep(0., .055, depth));
        shallow *= 1. - .82 * shadowAt(p + slope * 2.);
        gl_FragColor = vec4(mix(shallow, deep, smoothstep(0., .28, depth + .12 * (wave + chop))), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const water = new THREE.Mesh(geometry, material);
  water.name = 'Lake';
  water.position.y = lakeLevel;
  return water;
}

function lakeBreeze(water) {
  water.renderOrder = 1;
  let gl, query;
  let visible = false; // null while the GPU result is pending
  water.onBeforeRender = (renderer) => {
    if (visible) return;
    gl = renderer.getContext();
    query ??= gl.createQuery();
    if (!query) return;
    gl.beginQuery(gl.ANY_SAMPLES_PASSED, query);
    visible = null;
  };
  water.onAfterRender = () => {
    if (visible === null) gl.endQuery(gl.ANY_SAMPLES_PASSED);
  };

  function advance(dt) {
    if (!water.material.visible) return false;
    if (visible === null && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      visible = gl.getQueryParameter(query, gl.QUERY_RESULT);
    }
    if (visible) water.material.uniforms.time.value += dt;
    return visible;
  }

  // Three skips onBeforeRender for culled meshes.
  return () => {
    visible = false;
    return advance;
  };
}

function rocks(stones, detail, shore = false) {
  // Weld the UV seams before averaging the deformed faces. Project the
  // grain in world space so it keeps the same scale as the gravel.
  const shape = new THREE.IcosahedronGeometry(1, shore ? 1 : 2);
  shape.deleteAttribute('uv');
  shape.deleteAttribute('normal');
  const geometry = mergeVertices(shape);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const ripple = sin(5 * position.getX(i) + position.getZ(i));
    position.setY(i, position.getY(i) + 0.16 * ripple);
  }
  geometry.computeVertexNormals();
  const material = new THREE.ShaderMaterial({
    name: 'Landscape',
    uniforms: { detail: { value: detail } },
    vertexShader: `
      varying vec3 world;
      varying vec3 outward;
      varying vec3 tint;
      void main() {
        mat4 transform = modelMatrix * instanceMatrix;
        world = (transform * vec4(position, 1.)).xyz;
        outward = transpose(inverse(mat3(transform))) * normal;
        tint = instanceColor * (.45 + .55 * smoothstep(-.15, .48, position.y));
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D detail;
      varying vec3 world;
      varying vec3 outward;
      varying vec3 tint;
      void main() {
        vec3 n = normalize(outward);
        vec3 p = world * .58;
        vec3 grain = vec3(texture2D(detail, p.zy).r, texture2D(detail, p.xz).r, texture2D(detail, p.xy).r);
        // Moon center in the twilight panorama, pixel (1250, 925) in tools/horizon.py.
        float moon = max(0., dot(n, vec3(.336, .151, -.931)));
        float sky = .16 + .92 * smoothstep(-.28, 1., n.y);
        gl_FragColor = vec4(tint * dot(grain, n * n) * (sky + 1.15 * moon), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, stones.length);
  mesh.name = shore ? 'Shore cobbles' : 'Rocks';
  const shade = new THREE.Color();
  const rock = new THREE.Object3D();
  stones.forEach(({ x, y, z, size }, i) => {
    rock.position.set(x, y, z);
    const flatness = shore ? 0.45 + 0.32 * Math.abs(sin(x + z)) : 0.77;
    rock.scale.set(size, size * flatness, size * rockStretch);
    rock.rotation.y = rockYaw(x);
    rock.updateMatrix();
    mesh.setMatrixAt(i, rock.matrix);
    const brightness = shore ? 0.72 + 0.45 * Math.abs(cos(x * z)) : 1.45;
    mesh.setColorAt(i, shade.copy(gravel).multiplyScalar(brightness));
  });
  return mesh;
}

// Place clusters at mesh samples, so some stones break the surface and
// others sit on the dry bank. One batch covers the full perimeter.
function scatterCobbles(vertices, radii, random) {
  const stones = [];
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i],
      y = vertices[i + 1],
      z = vertices[i + 2];
    const margin = y - lakeLevel;
    if (margin < -0.09 || margin > 0.57) continue;
    const cluster = noise.noise(x * 0.33, z * 0.33, 5.3);
    const far = radii[i / 3] > 32;
    if (random() > (far ? 0.235 : 0.135) * (1 + cluster * 4)) continue;
    const coarse = THREE.MathUtils.smoothstep(margin, 0, 0.5);
    const size = (far ? 2.4 : 1) * (0.075 + (0.2 + 0.21 * coarse) * random() ** 2);
    stones.push({ x, y, z, size });
    if (size > 0.22) {
      stones.push({ x: x + size, y: y - 0.04, z: z + size * 0.65, size: size * 0.52 });
    }
  }
  return stones;
}

function forest(group, bough, grove, trees, random) {
  const material = new THREE.MeshBasicMaterial({
    name: 'Landscape',
    map: grove,
    alphaTest: 0.21,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float firTile;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
       vMapUv.x = (vMapUv.x + firTile) / ${firVariants}.0;`,
    );
  };
  const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const near = trees.filter((t) => !t.far);
  const far = trees.filter((t) => t.far);
  const perGrove = 5;
  const woods = new THREE.InstancedMesh(plane, material, far.length * perGrove);
  const tile = new THREE.InstancedBufferAttribute(new Float32Array(woods.count), 1);
  plane.setAttribute('firTile', tile);
  const tree = new THREE.Object3D();
  const shade = new THREE.Color();
  const scatter = randomSequence(563);
  let i = 0;
  for (const { x, y, z, h, outer } of far) {
    const maxOffset = 1.3 + random() * 0.7;
    const light = 0.36 + 0.32 * THREE.MathUtils.smoothstep(hypot(x, z), 48, 96);
    for (let j = 0; j < perGrove; j++, i++) {
      const angle = outer ? Math.atan2(-z, -x) + (scatter() - 0.5) * 3 : scatter() * 2 * PI;
      const offset = maxOffset * Math.sqrt(scatter());
      const size = (h * 1.14 + 1.12) * (j === 0 ? 1 : 0.48 + scatter() * 0.47);
      tree.position.set(x + cos(angle) * offset, y - 0.85, z + sin(angle) * offset);
      tree.rotation.y = Math.atan2(x, z) + (scatter() < 0.5 ? PI : 0);
      tree.scale.set(size * (0.51 + scatter() * 0.18), size, 1);
      tree.updateMatrix();
      woods.setMatrixAt(i, tree.matrix);
      woods.setColorAt(i, shade.setScalar(light * (0.7 + scatter() * 0.6)));
      tile.setX(i, Math.floor(scatter() * firVariants));
    }
  }
  woods.name = 'Far forest';
  group.add(woods);
  plantFirs(group, near, bough, random);
}

function createLandscape(sky, [bough, detail, grove, soil]) {
  const group = new THREE.Group();
  group.name = 'Landscape';
  group.renderOrder = 1;
  bough.colorSpace = grove.colorSpace = THREE.SRGBColorSpace;
  soil.wrapS = soil.wrapT = THREE.RepeatWrapping;
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  const random = randomSequence(79);
  const { ground, water, contact, trees, stones, cobbles } = terrain(soil, detail, random);
  ground.name = 'Shore';
  const surface = lake(sky, detail, water, contact);
  group.add(ground, rocks(stones, detail), surface);
  // Start the forest at its established seed independently of cobble count.
  forest(group, bough, grove, trees, randomSequence(163208488));
  group.add(rocks(cobbles, detail, true));
  return { group, resetLakeVisibility: lakeBreeze(surface) };
}

// The lab's north and east windows are present even before the house loads.
// Include the frames so even a sliver of glass keeps the landscape visible.
const windows = [
  new THREE.Box3(new THREE.Vector3(-3, 0.6, -6), new THREE.Vector3(5.85, 4, -5.7)),
  new THREE.Box3(new THREE.Vector3(5.7, 0.6, -5.85), new THREE.Vector3(6, 4, 1.5)),
];
const frustum = new THREE.Frustum();
const projection = new THREE.Matrix4();

function seesWindows(camera, houseWindows) {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const visible = (box) => frustum.intersectsBox(box);
  return windows.some(visible) || houseWindows.some(visible);
}

function windowGlass(openings, sky) {
  const panes = [];
  for (const box of openings) {
    const { x, y, z } = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const porch = box.min.y === 0;
    if (porch) continue;
    const width = Math.max(size.x, size.z);
    const fanlight = box.min.y === 4.23;
    const pane = fanlight
      ? new THREE.CircleGeometry(width / 2, 32, 0, PI)
      : new THREE.PlaneGeometry(width, size.y);
    if (size.x < size.z) pane.rotateY(PI / 2);
    panes.push(pane.translate(x, fanlight ? box.min.y : y, z));
  }
  const glass = new THREE.Mesh(mergeGeometries(panes), new THREE.ShaderMaterial({
    name: 'Landscape',
    uniforms: { sky: { value: sky } },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 viewRay;
      varying vec3 paneNormal;
      void main() {
        viewRay = position - cameraPosition;
        paneNormal = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      #include <common>
      uniform sampler2D sky;
      varying vec3 viewRay;
      varying vec3 paneNormal;
      void main() {
        vec3 ray = normalize(viewRay);
        float grazing = 1. - abs(dot(ray, paneNormal));
        vec3 glint = texture2D(sky, equirectUv(reflect(ray, paneNormal)), 4.).rgb;
        gl_FragColor = vec4(glint + vec3(.12, .11, .10), .012 + .58 * pow(grazing, 4.));
        #include <colorspace_fragment>
      }
    `,
  }));
  glass.name = 'Window glass';
  return glass;
}

export function installLandscape(scene, sky, textures, invalidate) {
  const dome = createSky(sky);
  const outside = new THREE.Group();
  outside.renderOrder = 2;
  outside.add(dome, windowGlass(windows, sky));
  let houseGlass;
  scene.add(outside);

  let started = false;
  let landscape;
  return (camera, houseWindows = []) => {
    outside.visible = seesWindows(camera, houseWindows);
    if (!outside.visible) return;
    dome.position.copy(camera.position);
    if (!houseGlass && houseWindows.length) {
      houseGlass = windowGlass(houseWindows, sky);
      outside.add(houseGlass);
    }
    if (houseGlass) houseGlass.visible = houseWindows.length > 0;
    if (started) return landscape?.resetLakeVisibility();
    started = true;
    Promise.all([
      textures.loadAsync('bough.webp'),
      textures.loadAsync('scree.webp'),
      textures.loadAsync('grove.webp'),
      textures.loadAsync('ground.webp'),
    ])
      .then((maps) => {
        landscape = createLandscape(sky, maps);
        outside.add(landscape.group);
        invalidate();
      })
      .catch((error) => console.warn('Using the twilight panorama only', error));
  };
}
