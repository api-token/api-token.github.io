import { createReadStream, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createGunzip } from 'node:zlib';
import {
  Box3,
  Matrix4,
  Euler,
  Vector3,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
} from 'three';
import { benchCatalog } from '../src/bench/models.js';
import { mounts, deckCode } from '../src/bench/mounts.js';
import { cubeTaps } from '../src/bench/postMounts.js';
import { catalogTap, matchesModel } from '../src/bench/mountingPoints.js';
import { datum, decodeModel, faceBores, mountingFrame } from '../src/mechanics/cad.js';
import { threads } from '../src/mechanics/joints.js';
import { boltOffsets } from '../src/bench/stages.js';
import { indexModels } from './optomech.js';

async function header(file) {
  const stream = createReadStream(file);
  const gzip = stream.pipe(createGunzip());
  stream.on('error', (error) => gzip.destroy(error));
  const chunks = [];
  try {
    for await (const chunk of gzip) {
      const end = chunk.indexOf(10);
      if (end !== -1) return JSON.parse(Buffer.concat([...chunks, chunk.subarray(0, end)]));
      chunks.push(chunk);
    }
    throw Error('missing CAD header');
  } finally {
    stream.destroy();
  }
}

function rotationOf(part) {
  const angles =
    part.rotationXYZ ??
    (part.rotateX ? [part.rotateX, 0, 0] : [0, part.kind === 'mount' ? 90 : 0, 0]);
  return new Euler(...angles.map((n) => (n * Math.PI) / 180));
}

function patternKey(part) {
  if (part.deckHoles) return 'deck:' + JSON.stringify(part.deckHoles);
  const p = part.pattern;
  if (p) return (p.thread ?? 'dual') + ':' + JSON.stringify(p.offsets ?? p.spacing);
  return 'profile';
}

export function checkMount(code, part, info, contacts = []) {
  if (info && info.code !== code) return 'wrong CAD model';
  if (code === deckCode) return;
  if (!part) {
    if (inventory.get(code)?.includes(':')) return 'missing bolt pattern';
    const model = { info };
    const tap = cubeTaps.get(code) ?? (info && catalogTap(model));
    if (!tap) return 'missing mount';
    mountingFrame(tap, tap.exit);
    if (info && !matchesModel(model, tap)) return 'tap does not match CAD';
    return;
  }
  const { kind, pattern, sockets, base } = part;
  if (base && !Object.hasOwn(threads, base)) return 'unknown thread';
  if (
    !base &&
    !part.slot &&
    !part.clearance &&
    !part.pedestal &&
    !pattern &&
    !part.cage &&
    !(kind === 'riser' && /^(AV[12456]|BMF[14])(\/M)?$/.test(code)) &&
    !['breadboard', 'holder', 'carrier', 'tube', 'rod'].includes(kind)
  )
    return 'missing base or bolt pattern';
  if (!sockets?.length && ['stage', 'rail', 'breadboard', 'holder', 'tube', 'riser'].includes(kind))
    return 'missing sockets';
  if (
    !Array.isArray(sockets) ||
    sockets.some(({ x, y, z, type }) => !type || ![x, y, z].every(Number.isFinite))
  )
    return 'invalid socket';
  if (part.origin && (part.origin.length !== 3 || !part.origin.every(Number.isFinite)))
    return 'invalid origin';
  for (const cage of [part.cage, part.secondCage]) {
    if (!cage) continue;
    if (
      cage.holes.length !== 4 ||
      new Set(cage.holes.map(({ y, z }) => [y, z].join())).size !== 4 ||
      !cage.holes.every((hole) => sockets.includes(hole)) ||
      cage.holes.some(
        ({ y, z }) =>
          Math.abs(Math.abs(y - cage.y) * 2 - cage.spacing) > 0.001 ||
          Math.abs(z) * 2 !== cage.spacing,
      )
    )
      return 'wrong cage spacing';
  }
  let bolts = part.deckHoles;
  if (pattern) {
    if (pattern.offsets && !['M6', '1/4-20'].includes(pattern.thread))
      return 'missing pattern thread';
    if (!boltOffsets(pattern, pattern.thread ?? 'M6')) return 'unusable bolt spacing';
    const half = pattern.spacing / 2;
    bolts = pattern.offsets ?? [-half, half].flatMap((x) => [-half, half].map((z) => [x, z]));
    if (!pattern.offsets && !(pattern.clearance > 6 && half > 0))
      return 'invalid clearance or spacing';
  }
  if (
    bolts &&
    (bolts.length < 2 ||
      new Set(bolts.map(String)).size !== bolts.length ||
      bolts.some((p) => p.length !== 2 || !p.every(Number.isFinite)))
  )
    return 'invalid bolt pattern';
  const expected = inventory.get(code);
  if (expected?.includes(':') && patternKey(part) !== expected)
    return 'changed bolt pattern or spacing';
  if (!info) return;
  const origin = datum(part, info);
  if (origin.some((n, i) => n < info.min[i] - 0.1 || n > info.max[i] + 0.1))
    return 'origin outside CAD';
  const rotation = rotationOf(part);
  const local = (p) => new Vector3(...p).sub(new Vector3(...origin)).applyEuler(rotation);
  const bores = info.bores.map((b) => ({ a: local(b.a), b: local(b.b), d: b.d }));
  const aligned = ({ a, b }, x, z, tolerance) =>
    Math.hypot(a.x - x, a.z - z) < tolerance && Math.hypot(b.x - x, b.z - z) < tolerance;
  if (kind === 'breadboard') {
    for (const { x, y, z, type } of sockets) {
      if (
        !bores.some(
          (h) =>
            Math.abs(Math.max(h.a.y, h.b.y) - y) < 1.3 &&
            aligned(h, x, z, 0.3) &&
            threads[type].bores.some((d) => Math.abs(h.d - d) < 0.05),
        )
      )
        return 'wrong grid or tap face at ' + [x, y, z];
    }
  }
  if (
    base &&
    !part.captive &&
    !part.slot &&
    !part.pedestal &&
    !bores.some(
      (h) =>
        h.d >= 2 &&
        aligned(h, 0, 0, 0.2) &&
        Math.min(h.a.y, h.b.y) < 1.3 &&
        Math.max(h.a.y, h.b.y) > 1,
    )
  )
    contacts.push({ x: 0, y: 0, z: 0, direction: 1 });
  for (const { x, y, z, type, rod } of sockets) {
    if (type === 'rod') {
      const radius = rod === 'ER' ? 3 : 2;
      if (
        !bores.some(
          ({ a, b, d }) =>
            d >= 2 * radius - 0.1 &&
            [a, b].every((p) => Math.hypot(p.y - y, p.z - z) < 0.2) &&
            Math.abs(Math.min(a.x, b.x) - x) < 1.25,
        )
      )
        contacts.push({ x, y, z, radius });
    }
    if (
      kind !== 'breadboard' &&
      Object.hasOwn(threads, type) &&
      !bores.some(
        (h) => h.d >= 2 && aligned(h, x, z, 0.3) && Math.abs(Math.max(h.a.y, h.b.y) - y) < 1.3,
      )
    )
      contacts.push({ x, y, z, direction: -1 });
  }
  if (!bolts) return contacts.length ? 'check mounting face' : undefined;
  const bounds = new Box3(new Vector3(...info.min), new Vector3(...info.max))
    .translate(new Vector3(...origin).negate())
    .applyMatrix4(new Matrix4().makeRotationFromEuler(rotation));
  if (
    bolts.some(
      ([x, z]) => x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z,
    ) ||
    Math.abs(bounds.min.y - (code === 'FMB1' || code === 'FMB1/M' ? -4.572 : 0)) > 0.3
  )
    return 'bolt pattern outside CAD base';
  const missing = bolts.filter(
    ([x, z]) =>
      !bores.some(
        (h) => h.d >= 5 && aligned(h, x, z, 0.45) && Math.abs(Math.min(h.a.y, h.b.y)) < 1.2,
      ),
  );
  if (missing.length) {
    contacts.push(...missing.map(([x, z]) => ({ x, z })));
    return 'check bolt face or spacing';
  }
  if (contacts.length) return 'check mounting face';
}

// STEP sometimes omits a tapped cylinder or represents a slot as split faces.
async function fitsMesh(file, part, contacts) {
  const { geometry, info } = await decodeModel(new Blob([await readFile(file)]), { flat: true });
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
  const [x, y, z] = datum(part, info);
  geometry.translate(-x, -y, -z);
  mesh.rotation.copy(rotationOf(part));
  mesh.updateMatrixWorld();
  const hits = (x, y, z, direction, range) => {
    const ray = new Raycaster(new Vector3(x, y, z), direction, 0, range);
    return ray.intersectObject(mesh).length > 0;
  };
  const ring = (r) => [
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ];
  const up = new Vector3(0, 1, 0);
  const alongRod = new Vector3(1, 0, 0);
  const fits = contacts.every(({ x, y, z, radius, direction }) => {
    if (radius) {
      const blocked = ([dy, dz]) => hits(x - 0.4, y + dy, z + dz, alongRod, -2 * x + 0.8);
      return ![[0, 0], ...ring(radius - 0.2)].some(blocked) && ring(radius + 0.8).some(blocked);
    }
    if (y === undefined) {
      return (
        [[0, 0], ...ring(2.8)].every(([dx, dz]) => !hits(x + dx, -0.5, z + dz, up, 2.5)) &&
        [4, 6, 8].some((r) => ring(r).some(([dx, dz]) => hits(x + dx, -0.3, z + dz, up, 0.6)))
      );
    }
    const normal = new Vector3(0, direction, 0);
    return [2.5, 3.5, 4.5, 5.5].some(
      (r) =>
        ring(r).filter(([dx, dz]) => hits(x + dx, y - direction * 0.2, z + dz, normal, 0.4))
          .length >= 3,
    );
  });
  geometry.dispose();
  mesh.material.dispose();
  return fits;
}

const inventory = new Map();
for (const line of readFileSync(
  new URL('../test/fixtures/catalog-mounts.txt', import.meta.url),
  'utf8',
)
  .trim()
  .split('\n')) {
  const [status, ...codes] = line.trim().split(/\s+/);
  for (const code of codes) inventory.set(code, status);
}

export async function audit(dir) {
  const files = dir ? await indexModels(dir) : new Map();
  if (dir && !files.size) throw Error('No .optomech models in ' + dir);
  const catalog = benchCatalog();
  const codes = new Set([
    ...inventory.keys(),
    ...catalog.keys(),
    ...Object.keys(mounts),
    ...cubeTaps.keys(),
    ...files.keys(),
  ]);
  const problems = new Map();
  const unresolved = new Map();
  for (const code of [...codes].sort()) {
    try {
      const status = inventory.get(code);
      const file = files.get(code);
      const info = file && (await header(file));
      const part = mounts[code];
      if (!file && !part && !catalog.has(code) && status === 'inferred') continue;
      const contacts = [];
      const issue = checkMount(code, part, info, contacts);
      if (!issue) continue;
      if (
        issue === 'missing mount' &&
        !catalog.get(code)?.illustrated &&
        (status === 'unconfirmed' || status === 'no-candidate')
      ) {
        const reason = info ? (faceBores(info).length ? 'unconfirmed' : 'no-candidate') : status;
        unresolved.set(code, reason);
        if (reason === status) continue;
      }
      if (
        ['check bolt face or spacing', 'check mounting face'].includes(issue) &&
        (await fitsMesh(file, part, contacts))
      )
        continue;
      problems.set(code, issue);
    } catch (error) {
      problems.set(code, error.message);
    }
  }
  return { count: codes.size, problems, unresolved };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { count, problems, unresolved } = await audit(
    process.argv[2] ?? process.env.THORLABS_MODELS,
  );
  for (const [code, issue] of problems) console.log(code + '\t' + issue);
  for (const [code, reason] of unresolved) console.log(code + '\t' + reason);
  console.error(
    count + ' checked, ' + unresolved.size + ' unresolved, ' + problems.size + ' regressions',
  );
  process.exitCode = problems.size ? 1 : 0;
}
