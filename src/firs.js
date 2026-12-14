import * as THREE from 'three';

const { cos, sin, PI } = Math;

export const firVariants = 12;

// Batch by stand so the renderer can cull the trees behind the room.
// Each bough bends along its spine and folds down on either side of it.
function foliage() {
  const positions = [],
    colors = [],
    uvs = [],
    indices = [];
  function branch({ x, y, z }, angle, length, rise, sag, tint, mirror) {
    const width = length * 0.37,
      fold = length * 0.17;
    const dx = cos(angle),
      dz = sin(angle);
    const start = positions.length / 3;
    for (const u of [0, 0.5, 1]) {
      const height = y + rise * u - (u === 0.5 ? sag : 0);
      for (const side of [-1, 0, 1]) {
        positions.push(
          x + dx * length * u - dz * side * width,
          height - Math.abs(side) * fold * (1 + side * mirror * 0.65),
          z + dz * length * u + dx * side * width,
        );
        uvs.push(u, 0.5 + side * mirror * 0.5);
        const light = (0.2 + 1.1 * u) * (side ? 0.34 : 1);
        colors.push(tint.r * light, tint.g * light, tint.b * light);
      }
    }
    for (const offset of [0, 1, 3, 4]) {
      const i = start + offset;
      indices.push(i, i + 1, i + 3, i + 1, i + 4, i + 3);
    }
  }

  function shoot({ x, y, z }, angle, length, drop, tilt, tint) {
    const dx = cos(angle),
      dz = sin(angle);
    const start = positions.length / 3;
    const width = length * 0.48 * cos(tilt);
    const height = length * 0.48 * sin(tilt);
    for (const u of [0, 1]) {
      for (const side of [-1, 1]) {
        positions.push(
          x + dx * length * u - dz * width * side,
          y - drop * u + height * side,
          z + dz * length * u + dx * width * side,
        );
        uvs.push(u, (side + 1) / 2);
        const light = 0.62 + side * sin(tilt) * 0.5;
        colors.push(tint.r * light, tint.g * light, tint.b * light);
      }
    }
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
  }

  function mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    return new THREE.Mesh(geometry, material);
  }
  return { branch, shoot, mesh };
}

// Stagger the whorls around the trunk. Lower limbs bow under their weight,
// while shoots near the leader turn up toward the sky.
function growCrown(crown, tips, trunk, h, range) {
  const root = new THREE.Vector3(),
    shoot = new THREE.Vector3();
  const tint = new THREE.Color();
  const breadth = range(0.2, 0.29);
  const droop = range(0.125, 0.34);
  const fullness = range(0.51, 0.82);
  const skirt = range(0.185, 0.295);
  const frost = range(0.58, 1.14);
  const tiers = Math.round(range(8, 12) + h * 1.6);
  let angle = range(0, 2 * PI);
  for (let row = 0; row < tiers; row++) {
    const t = row / tiers;
    const level = skirt + (1 - skirt) * t;
    const count = Math.floor(range(5, 10));
    angle += range(1, 3);
    for (let j = 0; j < count; j++) {
      const a = angle + ((j + range(-0.28, 0.28)) * 2 * PI) / count;
      const v = level + (range(-0.45, 0.45) * (1 - skirt)) / tiers;
      root.set(0, v, 0).applyMatrix4(trunk);
      const length = h * (breadth * (1 - t) ** fullness + 0.014 * t) * range(0.63, 1.14);
      const rise = length * (range(-0.13, 0.18) + 0.5 * t ** 3 - droop);
      const sag = length * range(0.025, 0.13);
      const side = range(-1, 1) < 0 ? 1 : -1;
      // Moonlight catches the outer and upper shoots. Keep the core in shade.
      const light = frost * range(0.48, 1.38) * (0.76 + t * 0.48 - 0.43 * sin(a - 0.346));
      tint.setRGB(0.88, 0.99, 1.17).multiplyScalar(light);
      crown.branch(root, a, length, rise, sag, tint, side);

      // Keep the inner sprays at every distance. Only the fine outer pair
      // switches off when the viewer moves away from the window.
      for (let k = 0; k < 4; k++) {
        const sign = k % 2 ? 1 : -1;
        const u = range(0.19, 0.38) + k * 0.14;
        shoot
          .set(cos(a) * length * u, rise * u - sag * (1 - Math.abs(2 * u - 1)), sin(a) * length * u)
          .add(root);
        const batch = k < 2 ? crown : tips;
        batch.shoot(
          shoot,
          a + sign * range(0.24, 1.32),
          length * range(0.25, 0.46) * (1 - 0.24 * u),
          length * range(-0.07, 0.19),
          sign * range(0.42, 1.23),
          tint,
        );
      }
    }
  }
}

export function plantFirs(group, trees, map, random) {
  map.anisotropy = 4;
  const needles = new THREE.MeshBasicMaterial({
    map,
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.32,
    alphaToCoverage: true,
  });
  const bark = new THREE.CylinderGeometry(0.035, 1, 1, 8, 1, true).translate(0, 0.5, 0);
  const colors = [];
  for (let i = 0; i < bark.attributes.normal.count; i++) {
    const light = 0.58 - 0.43 * bark.attributes.normal.getZ(i);
    new THREE.Color(0x302b2e).multiplyScalar(light).toArray(colors, 3 * i);
  }
  bark.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const trunks = new THREE.InstancedMesh(
    bark,
    new THREE.MeshBasicMaterial({ vertexColors: true }),
    trees.length,
  );
  trunks.name = 'Near forest';
  group.add(trunks);

  const stands = Array.from({ length: 8 }, () => ({ crown: foliage(), tips: foliage() }));
  const range = (min, max) => min + random() * (max - min);
  trees.forEach(({ x, y, z, h }, i) => {
    const bearing = (Math.atan2(z, x) + PI) / (2 * PI);
    const { crown, tips } = stands[Math.floor(bearing * stands.length) % stands.length];
    const base = y - 0.11;
    const leanX = h * range(-0.046, 0.046),
      leanZ = h * range(-0.046, 0.046);
    const radius = h * range(0.01, 0.016);
    // Use the same leaning axis to place the trunk and every branch root.
    const trunk = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(radius, 0, 0),
      new THREE.Vector3(leanX, h, leanZ),
      new THREE.Vector3(0, 0, radius),
    );
    trunk.setPosition(x, base, z);
    trunks.setMatrixAt(i, trunk);
    growCrown(crown, tips, trunk, h, range);
  });

  for (const { crown, tips } of stands) {
    const branches = crown.mesh(needles);
    if (!branches.geometry.index.count) continue;
    branches.name = 'Fir boughs';
    group.add(branches);
    const shoots = tips.mesh(needles);
    shoots.geometry.computeBoundingSphere();
    const lod = new THREE.LOD();
    lod.position.copy(shoots.geometry.boundingSphere.center);
    shoots.position.copy(lod.position).negate();
    lod.addLevel(shoots, 0);
    lod.addLevel(new THREE.Group(), 14, 0.1);
    group.add(lod);
  }
}
