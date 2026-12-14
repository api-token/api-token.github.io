import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { Euler, Vector3 } from 'three';
import { benchCatalog } from '../src/bench/models.js';
import { mounts, deckCode } from '../src/bench/mounts.js';
import { cubeTaps } from '../src/bench/postMounts.js';
import { catalogTap, matchesModel } from '../src/bench/mountingPoints.js';
import { datum, faceBores, mountingFrame } from '../src/mechanics/cad.js';
import { threads } from '../src/mechanics/joints.js';
import { indexModels } from './optomech.js';

export async function header(file) {
  const stream = createReadStream(file);
  const gzip = stream.pipe(createGunzip());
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

export function checkMount(code, part, info) {
  if (code === deckCode) return;
  if (!part) {
    const model = { info };
    const tap = cubeTaps.get(code) ?? (info && catalogTap(model));
    if (!tap) return 'missing mount';
    mountingFrame(tap, tap.exit);
    if (info && !matchesModel(model, tap)) return 'tap does not match CAD';
    return;
  }
  const { kind, pattern, sockets, base } = part;
  if (base && !threads[base]) return 'unknown thread';
  if (
    !base &&
    !part.slot &&
    !part.clearance &&
    !part.pedestal &&
    !pattern &&
    !part.cage &&
    !['breadboard', 'holder', 'carrier', 'tube', 'rod'].includes(kind)
  )
    return 'missing base or bolt pattern';
  if (!sockets?.length && ['stage', 'rail', 'breadboard', 'holder', 'tube'].includes(kind))
    return 'missing sockets';
  if (sockets.some(({ x, y, z, type }) => !type || ![x, y, z].every(Number.isFinite)))
    return 'invalid socket';
  let bolts = part.deckHoles;
  if (pattern) {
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
  if (!info) return;
  const origin = datum(part, info);
  if (origin.some((n, i) => n < info.min[i] - 0.1 || n > info.max[i] + 0.1))
    return 'origin outside CAD';
  if (!bolts) return;
  const angles = part.rotationXYZ ?? [part.rotateX ?? 0, 0, 0];
  const rotation = new Euler(...angles.map((n) => (n * Math.PI) / 180));
  const local = (p) => new Vector3(...p).sub(new Vector3(...origin)).applyEuler(rotation);
  const bores = info.bores.filter((b) => b.d >= 5).map((b) => [local(b.a), local(b.b)]);
  const missing = bolts.filter(
    ([x, z]) =>
      !bores.some(
        ([a, b]) =>
          Math.hypot(a.x - x, a.z - z) < 0.45 &&
          Math.hypot(b.x - x, b.z - z) < 0.45 &&
          Math.min(a.y, b.y) < 1.2,
      ),
  );
  if (missing.length) return 'check bolt face or spacing ' + missing.length + '/' + bolts.length;
}

export async function audit(dir) {
  const files = dir ? await indexModels(dir) : new Map();
  if (dir && !files.size) throw Error('No .optomech models in ' + dir);
  const codes = new Set([
    ...benchCatalog().keys(),
    ...Object.keys(mounts),
    ...cubeTaps.keys(),
    ...files.keys(),
  ]);
  const problems = new Map();
  for (const code of [...codes].sort()) {
    try {
      const info = files.has(code) && (await header(files.get(code)));
      const issue = checkMount(code, mounts[code], info);
      if (issue)
        problems.set(
          code,
          [issue, info ? faceBores(info).length : '', info?.title?.replace(/\s+/g, ' ')].join('\t'),
        );
    } catch (error) {
      problems.set(code, error.message);
    }
  }
  return { count: codes.size, problems };
}

if (import.meta.main) {
  const { count, problems } = await audit(process.argv[2] ?? process.env.THORLABS_MODELS);
  for (const [code, issue] of problems) console.log(code + '\t' + issue);
  console.error(count + ' checked, ' + problems.size + ' flagged');
  process.exitCode = problems.size ? 1 : 0;
}
