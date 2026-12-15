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
import { fittedModel } from '../src/bench/fittedModel.js';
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

// These drawings continue the tap matrix over the whole face. STEP models only the outer two rows.
function drawingGrid(code, part) {
  const light = /^PBG5250[47]$/.test(code);
  if (!light && !/^PB[HI]1110[123]$|^PBH515(?:0[123567]|28)$|^PBI11122$/.test(code)) return null;
  const { width, length, pitch, sockets } = part;
  if (pitch !== (code.startsWith('PBH11') || code.startsWith('PBI11') ? 25.4 : 25)) return;
  const margin = light ? 1 : 2;
  const cols = Math.round(width / pitch) + 1 - 2 * margin;
  const rows = Math.round(length / pitch) + 1 - 2 * margin;
  if (sockets.length !== cols * rows) return;
  const positions = new Set();
  const interior = new Set();
  for (const socket of sockets) {
    const { x, y, z, type } = socket;
    if (y !== (light ? 55 : 60) || type !== (pitch === 25 ? 'M6' : '1/4-20')) return;
    const i = x / pitch + (cols - 1) / 2;
    const j = z / pitch + (rows - 1) / 2;
    if (Math.max(Math.abs(i - Math.round(i)), Math.abs(j - Math.round(j))) > 1e-6) return;
    const edge = Math.min(i, j, cols - 1 - i, rows - 1 - j);
    if (edge < -1e-6) return;
    positions.add([Math.round(i), Math.round(j)].join());
    if (edge >= 2 - 1e-6) interior.add(socket);
  }
  if (positions.size === sockets.length) return interior;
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
    !part.pillarOnly &&
    !(part.platformOnly && reviewed.get(code)?.placement === 'platform') &&
    !part.pedestal &&
    !part.size &&
    !pattern &&
    !part.cage &&
    !(kind === 'riser' && /^(AV[12456]|BMF[14])(\/M)?$/.test(code)) &&
    !['breadboard', 'holder', 'carrier', 'tube', 'rod'].includes(kind)
  )
    return 'missing base or bolt pattern';
  if (
    !sockets?.length &&
    !part.head &&
    ['stage', 'rail', 'breadboard', 'holder', 'tube', 'riser'].includes(kind)
  )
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
    if (pattern.offsets && !Object.hasOwn(threads, pattern.thread)) return 'missing pattern thread';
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
  if ((expected === 'profile' || expected?.includes(':')) && patternKey(part) !== expected)
    return 'changed bolt pattern or spacing';
  if (part.overhang || part.relief) {
    const point = part.overhang ?? part.relief;
    if (
      !pattern?.offsets ||
      !(part.rest > 0) ||
      !point.every(Number.isFinite) ||
      (part.overhang
        ? point.length !== 2 || !point.some(Boolean)
        : point.length !== 3 || point[2] <= 0)
    )
      return 'invalid clearance below base';
  }
  const interior = kind === 'breadboard' ? drawingGrid(code, part) : null;
  if (interior === undefined) return 'incomplete or shifted drawing grid';
  if (!info) return;
  if (part.inferredThread) {
    const taps = faceBores(info);
    if (
      info.thread !== 'Imperial' ||
      taps.length !== 1 ||
      taps[0].type !== base ||
      taps[0].point.some((v, i) => Math.abs(v - part.origin[i]) > 0.01)
    )
      return 'ambiguous post tap';
  }
  const origin = datum(part, info);
  if (!bolts && origin.some((n, i) => n < info.min[i] - 0.1 || n > info.max[i] + 0.1))
    return 'origin outside CAD';
  const rotation = rotationOf(part);
  const local = (p) => new Vector3(...p).sub(new Vector3(...origin)).applyEuler(rotation);
  const bores = info.bores.map((b) => ({ a: local(b.a), b: local(b.b), d: b.d }));
  const aligned = ({ a, b }, x, z, tolerance) =>
    Math.hypot(a.x - x, a.z - z) < tolerance && Math.hypot(b.x - x, b.z - z) < tolerance;
  if (kind === 'breadboard') {
    if (
      part.accessRadius &&
      !bores.some(
        (h) =>
          aligned(h, 0, 0, 0.01) &&
          Math.abs(h.d / 2 - part.accessRadius) < 0.01 &&
          Math.abs(h.a.y - h.b.y) > sockets[0].y - 1,
      )
    )
      return 'wrong breadboard opening';
    for (const socket of sockets) {
      if (interior?.has(socket)) continue;
      const { x, y, z, type } = socket;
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
      contacts.push({ x, y, z, direction: -1, thread: threads[type] });
  }
  if (
    ((part.slot && !sockets.length) || part.pillarOnly) &&
    !bores.some((h) => h.d >= 6.35 && aligned(h, 0, 0, 0.1) && Math.abs(Math.min(h.a.y, h.b.y)) < 1)
  )
    return 'wrong counterbore or base face';
  if (part.overhang || part.relief || part.pillarOnly || part.pinSpacing)
    contacts.push({ below: true });
  if (part.dowelSpacing) {
    const { x, y, z } = sockets[0];
    for (const side of [-1, 1])
      contacts.push({ x: x + (side * part.dowelSpacing) / 2, y, z, dowel: true });
  }
  if (part.projection) contacts.push({ projection: part.projection });
  if (part.rim) contacts.push({ rim: part.rim });
  if (!bolts) return contacts.length ? 'check mounting face' : undefined;
  const bounds = new Box3(new Vector3(...info.min), new Vector3(...info.max))
    .translate(new Vector3(...origin).negate())
    .applyMatrix4(new Matrix4().makeRotationFromEuler(rotation));
  if (
    bolts.some(
      ([x, z]) => x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z,
    )
  )
    return 'bolt pattern outside CAD base';
  const diameter = threads[pattern?.thread ?? 'M6'].diameter;
  if (code === 'TBB1515/M' || code === 'DDS220P1' || (part.referenceBoard && part.rest)) {
    contacts.push({ shanks: bolts, diameter });
    return 'check mounting face';
  }
  // The STEP bounding box can overstate the depth after leveling a tilted foot.
  const bottom = code === 'FMB1' || code === 'FMB1/M' ? -4.572 : 0;
  if (part.bracket) {
    if (
      Math.abs(bounds.min.y - 3.13216) > 0.01 ||
      !bolts.every(([x, z]) =>
        bores.some(
          (h) =>
            h.d === 11 && aligned(h, x, z, 0.31) && Math.abs(Math.min(h.a.y, h.b.y) - 5) < 0.01,
        ),
      )
    )
      return 'wrong PCB face or bracket access holes';
  } else if (
    !part.overhang &&
    !part.relief &&
    !part.pinSpacing &&
    Math.abs(bounds.min.y - bottom) > 0.3
  )
    contacts.push({ bottom });
  const missing = bolts.filter(
    ([x, z]) =>
      !bores.some(
        (h) =>
          h.d >= diameter &&
          aligned(h, x, z, Math.min(0.45, (h.d - diameter) / 2 + 0.02)) &&
          Math.abs(Math.min(h.a.y, h.b.y)) < 1.2,
      ),
  );
  if (missing.length) {
    // PY005 rests on four pads. Its slotted web is 0.635 mm above the table.
    const recessed = code === 'PY005' || code === 'PY005/M';
    if (recessed) {
      for (const x of [-16, 16]) for (const z of [-18, 18]) contacts.push({ x, z, pad: true });
    }
    contacts.push(...missing.map(([x, z]) => ({ x, z, diameter, recessed })));
    return 'check bolt face or spacing';
  }
  if (contacts.length) return 'check mounting face';
}

// Test all three vertices of every triangle that extends below the mounting plane.
function clearsSupport(geometry, { overhang, relief, rest, pillarOnly, pinSpacing }) {
  const v = geometry.getAttribute('position');
  const outside = (n, edge) => !edge || n * Math.sign(edge) >= Math.abs(edge);
  let lowest = 0;
  const pins = new Set();
  for (let i = 0; i < v.count; i += 3) {
    const y = Math.min(v.getY(i), v.getY(i + 1), v.getY(i + 2));
    if (y >= -0.01) continue;
    lowest = Math.min(lowest, y);
    for (let j = i; j < i + 3; j++) {
      const x = v.getX(j),
        z = v.getZ(j);
      if (pillarOnly && Math.hypot(x, z) <= 12.7) return false;
      if (pinSpacing) {
        if (Math.hypot(Math.abs(x) - pinSpacing / 2, z) > 1.51) return false;
        pins.add(Math.sign(x));
      }
      if (overhang && !(outside(x, overhang[0]) && outside(z, overhang[1]))) return false;
      if (relief && Math.hypot(x - relief[0], z - relief[1]) > relief[2] + 0.01) return false;
    }
  }
  return lowest < 0 && Math.abs(lowest + rest) < 0.02 && (!pinSpacing || pins.size === 2);
}

// STEP sometimes omits a tapped cylinder or represents a slot as split faces.
async function fitsMesh(file, part, contacts) {
  const source = await decodeModel(new Blob([await readFile(file)]), { flat: true });
  const { geometry, info } = fittedModel(source, part) ?? source;
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
  const [x, y, z] = datum(part, info);
  geometry.translate(-x, -y, -z);
  geometry.applyMatrix4(new Matrix4().makeRotationFromEuler(rotationOf(part)));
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
  const fits = contacts.every((contact) => {
    const { x, y, z, radius, direction, diameter, bottom, shanks } = contact;
    if (contact.below) return clearsSupport(geometry, part);
    if (contact.dowel)
      return (
        [[0, 0], ...ring(1.47)].every(([dx, dz]) => !hits(x + dx, y - 4.8, z + dz, up, 4.9)) &&
        // The second locating hole can be a 3.3 × 3 mm slot along X.
        [-1, 1].every(
          (side) =>
            hits(x + 1.7 * side, y - 0.1, z, up, 0.2) && hits(x, y - 0.1, z + 1.55 * side, up, 0.2),
        )
      );
    if (contact.rim) {
      const r = contact.rim / Math.SQRT2;
      return [-r, r].every((x) => [-r, r].every((z) => hits(x, -0.05, z, up, 0.1)));
    }
    if (contact.projection) {
      const shoulder = part.sockets[0].x;
      const v = geometry.getAttribute('position');
      geometry.computeBoundingBox();
      for (let i = 0; i < v.count; i++) {
        if (shoulder - v.getX(i) > 2.922 && Math.hypot(v.getY(i), v.getZ(i)) > 11.82) return false;
      }
      return Math.abs(shoulder - geometry.boundingBox.min.x - contact.projection) < 0.01;
    }
    if (shanks) {
      // The supplied screws pass through the seat. Only their shanks may project below it.
      const positions = geometry.getAttribute('position');
      const found = new Set();
      for (let i = 0; i < positions.count; i++) {
        if (positions.getY(i) >= -0.01) continue;
        const j = shanks.findIndex(
          ([u, v]) =>
            Math.hypot(positions.getX(i) - u, positions.getZ(i) - v) <= diameter / 2 + 0.01,
        );
        if (j < 0) return false;
        found.add(j);
      }
      return (
        found.size === shanks.length &&
        shanks.every(([u, v]) => ring(6).some(([dx, dz]) => hits(u + dx, -0.3, v + dz, up, 0.6)))
      );
    }
    if (bottom !== undefined) {
      geometry.computeBoundingBox();
      return Math.abs(geometry.boundingBox.min.y - bottom) <= 0.3;
    }
    if (contact.pad) return hits(x, -0.05, z, up, 0.1);
    if (contact.recessed) {
      return (
        [[0, 0], ...ring(diameter / 2 - 0.01)].every(
          ([dx, dz]) => !hits(x + dx, -0.05, z + dz, up, 6.4),
        ) &&
        ring(4).filter(
          ([dx, dz]) => hits(x + dx, 0.585, z + dz, up, 0.1) && hits(x + dx, 6.3, z + dz, up, 0.1),
        ).length >= 3
      );
    }
    if (radius) {
      const blocked = ([dy, dz]) => hits(x - 0.4, y + dy, z + dz, alongRod, -2 * x + 0.8);
      return ![[0, 0], ...ring(radius - 0.2)].some(blocked) && ring(radius + 0.8).some(blocked);
    }
    if (y === undefined) {
      return (
        [[0, 0], ...ring(diameter / 2 - 0.1)].every(
          ([dx, dz]) => !hits(x + dx, -0.5, z + dz, up, 2.5),
        ) && [4, 6, 8].some((r) => ring(r).some(([dx, dz]) => hits(x + dx, -0.3, z + dz, up, 0.6)))
      );
    }
    const normal = new Vector3(0, direction, 0);
    if (contact.thread?.diameter <= 3) {
      const { bores, diameter } = contact.thread;
      const open = [[0, 0], ...ring(bores[0] / 2 - 0.15)];
      return (
        open.every(([dx, dz]) => !hits(x + dx, y + 0.1, z + dz, normal, 2)) &&
        ring(diameter / 2 + 0.3).every(([dx, dz]) => hits(x + dx, y + 0.1, z + dz, normal, 0.2))
      );
    }
    return [2.5, 3.5, 4.5, 5.5].some(
      (r) =>
        ring(r).filter(([dx, dz]) => hits(x + dx, y - direction * 0.2, z + dz, normal, 0.4))
          .length >= 3,
    );
  });
  source.geometry.dispose();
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
  for (const code of codes) {
    if (inventory.has(code)) throw Error('Duplicate catalog entry ' + code);
    inventory.set(code, status);
  }
}

const reviewed = new Map();
const decisions = readFileSync(
  new URL('../test/fixtures/catalog-interfaces.tsv', import.meta.url),
  'utf8',
);
const placements = new Set(['deck', 'parent', 'platform']);
const gaps = new Set(['oversize', 'accessory', 'blocked', 'unsupported', 'uncertain']);
for (const line of decisions.trimEnd().split('\n').slice(1)) {
  const [skus, placement, example, expected, reason] = line.split('\t');
  if (
    !reason ||
    !example ||
    !expected ||
    (expected === '-' ? !gaps.has(placement) : !placements.has(placement))
  ) {
    throw Error('Incomplete catalog decision for ' + skus);
  }
  for (const code of skus.split(' ')) {
    if (inventory.has(code)) throw Error('Duplicate catalog entry ' + code);
    inventory.set(code, expected === '-' ? placement : expected);
    reviewed.set(code, { placement, example: example === '-' ? [] : example.split(' '), reason });
  }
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
      if (gaps.has(status) || status === 'no-candidate') {
        if (
          part ||
          cubeTaps.has(code) ||
          catalog.get(code)?.illustrated ||
          (info && catalogTap({ info }))
        ) {
          problems.set(code, 'stale missing mount entry');
        } else if (info && !!faceBores(info).length !== gaps.has(status)) {
          problems.set(code, 'candidate bores changed, review the mounting interface');
        } else unresolved.set(code, status);
        continue;
      }
      if (reviewed.has(code) && !part) {
        problems.set(code, 'missing reviewed mount');
        continue;
      }
      if (!file && !part && !catalog.has(code) && status === 'inferred') continue;
      const contacts = [];
      const issue = checkMount(code, part, info, contacts);
      if (!issue) continue;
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
  return { count: codes.size, problems, unresolved, reviewed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const dir = args.find((arg) => arg !== '--reviewed') ?? process.env.THORLABS_MODELS;
  const { count, problems, unresolved } = await audit(dir);
  for (const [code, issue] of problems) console.error(code + '\t' + issue);
  if (args.includes('--reviewed')) {
    for (const [code, { placement, example, reason }] of [...reviewed].sort()) {
      console.log([code, placement, example.join(' '), reason].join('\t'));
    }
  } else {
    for (const [code, status] of unresolved) {
      console.log([code, status, reviewed.get(code)?.reason].filter(Boolean).join('\t'));
    }
  }
  console.error(
    count + ' checked, ' + unresolved.size + ' unresolved, ' + problems.size + ' regressions',
  );
  process.exitCode = problems.size ? 1 : 0;
}
