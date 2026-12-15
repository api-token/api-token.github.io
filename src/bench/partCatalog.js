import { categories } from './categories.js';
import { kit, mounts, synthetic } from './mounts.js';
import { makePart, mountedOptic, parts } from './layout.js';
import { opticalReference } from './opticalHeads.js';

const kits = ['KM100', 'LMR1/M'];

const featured = [
  'TR30/M',
  'KM100',
  'LX20/M',
  'PH40/M',
  'optic:mirror',
  'DTS25/M',
  'optic:lens',
  'LMR1/M',
  'optic:laser',
  'CPS635R',
  'AD11F',
  'optic:detector',
  'optic:splitter',
  'RP01/M',
  'MS1/M',
  'kit:KM100',
  'kit:LMR1/M',
  'RP005/M',
  'LMR2/M',
  'KS1',
  'KCB1/M',
  'POLARIS-K1',
  'BS013',
  'BSH1/M',
];

const priority = new Map(featured.map((id, i) => [id, i]));

const optics = {
  laser: ['Emits a beam of light.', 'light source red'],
  lens: ['Focuses or spreads a beam.', 'focus optic'],
  mirror: ['Reflects a beam.', 'reflector optic'],
  splitter: ['Splits a beam into two arms.', 'beamsplitter cube'],
  phase: ['Delays one arm to move the fringes.', 'modulator delay'],
  polarizer: ['Passes one polarization.', 'polariser linear'],
  detector: ['Measures the power that reaches it.', 'sensor photodiode power meter'],
  pbs: ['Splits a beam by polarization.', 'polarizing beamsplitter cube'],
  quarter: ['Can convert linear to circular polarization.', 'waveplate wave plate retarder qwp'],
  half: ['Rotates linear polarization.', 'waveplate wave plate retarder hwp'],
  iris: ['Clips a beam to an adjustable opening.', 'aperture diaphragm'],
  stop: ['Blocks a beam.', 'block dump'],
};

const purposes = [
  [/laser diode/i, 'Emits a collimated red beam.'],
  [/for Ø11 mm/i, 'Clamps a Ø11 mm laser module in an SM1 thread.'],
  [/beamsplitter platform/i, 'Holds a beamsplitter cube or prism on a post.'],
  [/polarizing beamsplitter cube/i, 'Splits a beam by polarization.'],
  [/beamsplitter cube/i, 'Splits a beam into two arms.'],
  [/fixed mirror mount/i, 'Holds a mirror without adjusters.'],
  [/mirror mount|kinematic mount/i, 'Tilts a mirror to steer a beam.'],
  [/lens mount/i, 'Holds a round optic with a retaining ring.'],
  [/slip ring/i, 'Clamps a lens tube onto a post.'],
  [/cage adapter/i, 'Joins cages of two sizes.'],
  [/cage plate/i, 'Connects rods to build an optical cage.'],
  [/cage rods?/i, 'Spaces cage plates along the beam.'],
  [/tube adapter/i, 'Joins lens tubes with different threads.'],
  [/empty tube/i, 'Encloses threaded optics along the beam.'],
  [/thread adapter/i, 'Converts one thread size to another.'],
  [/pedestal base adapter/i, 'Seats a pillar post on a clamp.'],
  [/clamping fork/i, 'Clamps a pillar post to the board.'],
  [/mounting base/i, 'Slotted base that positions a post holder.'],
  [/dovetail rail$/i, 'Rail for sliding carriers along the beam.'],
  [/rail carrier/i, 'Slides along a dovetail rail.'],
  [/post holder/i, 'Secures a post to the board.'],
  [/pillar post|polaris post/i, 'Raises a mount on a rigid pedestal.'],
  [/\bpost$/i, 'Supports a mount above the board.'],
  [/breadboard/i, 'Small grid of threaded holes for a subassembly.'],
  [
    /stage adapter|height adapter|NanoMax to|base plate|accessory plate/i,
    'Adapts the mounting pattern for a stage.',
  ],
  [/tip, tilt/i, 'Tips, tilts and turns a platform.'],
  [/goniometer/i, 'Tilts a platform along an arc.'],
  [/XY translation and rotation/i, 'Moves a platform along two axes and turns it.'],
  [/\bXY\b/i, 'Moves a platform along two axes.'],
  [/rotation/i, 'Turns a platform about its axis.'],
  [/vertical/i, 'Raises and lowers a platform.'],
  [/translation stage$/i, 'Moves a platform along one axis.'],
];

const aliases = {
  post: 'optical rod',
  holder: 'post holder pedestal',
  stage: 'positioner motion',
  riser: 'pedestal riser',
  base: 'clamp',
  rail: 'dovetail',
  carrier: 'slide dovetail',
  tube: 'lens tube',
  rod: 'cage',
  adapter: 'thread',
  breadboard: 'board',
  mount: 'holder',
};

const entities = {
  Oslash: 'Ø',
  micro: 'µ',
  mu: 'μ',
  amp: '&',
  nbsp: ' ',
  ge: '≥',
  deg: '°',
  reg: '®',
  plusmn: '±',
  Omega: 'Ω',
  lt: '<',
  trade: '™',
  quot: '"',
  gt: '>',
  Aring: 'Å',
  epsilon: 'ε',
  le: '≤',
  Delta: 'Δ',
  middot: '·',
};

export function plainTitle(title) {
  if (typeof title !== 'string') return '';
  return title
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d{1,5});/g, (_, code) => String.fromCharCode(code))
    .replace(/&(\w+);/g, (match, key) => (Object.hasOwn(entities, key) ? entities[key] : match))
    .replace(/\s+/g, ' ')
    .trim();
}

function normalize(text) {
  return text
    .toLowerCase()
    .replaceAll('½', '0.5')
    .replace(
      /(\d+)\/(\d+)\s*(?:"|″|”|-?\s*inch(?:es)?\b)/g,
      (_, a, b) => +(a / b).toFixed(2) + 'in',
    )
    .replace(/(\d+(?:\.\d+)?)\s*(?:"|″|”|-?\s*inch(?:es)?\b|in\b)/g, '$1in')
    .replace(/\bassemblies\b/g, 'assembly')
    .replace(/\blenses\b/g, 'lens')
    .replace(/\b(mirror|stage|detector|source|kit|post|mount|holder|optic|laser|plate)s\b/g, '$1');
}
function inches(text) {
  const sizes = [];
  for (const [, mm] of text.matchAll(/(\d+(?:\.\d+)?)\s*mm/g)) {
    const value = mm / 25.4;
    if (value >= 0.25 && Math.abs(value * 4 - Math.round(value * 4)) < 0.005)
      sizes.push(+value.toFixed(2) + 'in');
  }
  return sizes;
}
const words = (text) =>
  normalize(text)
    .split(/[^a-z0-9.]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);

function entry({ codes, extra = '', ...item }) {
  const name = words(item.name);
  const terms = [...words(item.description), ...words(extra), ...inches(extra), ...item.keywords];
  return {
    ...item,
    sku: codes.join(' · '),
    terms: { codes: codes.map((c) => c.toUpperCase()), name, other: terms },
  };
}

function hardware(code, info) {
  const part = mounts[code];
  const title = plainTitle(info.title);
  const [head, ...tail] = title.split(', ');
  const label = categories.find((c) => c.id === info.category)?.label ?? 'Other';
  const name = part?.name || head || 'Imported model';
  const purpose = part && purposes.find(([pattern]) => pattern.test(name))?.[1];
  return entry({
    id: code,
    kind: 'hardware',
    code,
    name,
    codes: [code],
    category: info.category,
    illustrated: info.illustrated,
    description: purpose || (part ? title : tail.join(', ')) || label,
    keywords: [
      ...words(part?.head ? optics[part.head][1] : aliases[part?.kind] || (!title ? label : name)),
      ...inches(name),
    ],
    extra: title,
  });
}

function optic(type) {
  const assembly = mountedOptic(makePart(0, type, 0, 0));
  const mount = assembly.cad.codes.at(-1);
  const [use, terms] = optics[type] ?? ['', ''];
  const mountName = mounts[mount]?.name ?? '';
  // List the optic, then the hardware that holds it above the post.
  const held = assembly.cad.codes
    .filter((code) => !synthetic(code) && !['holder', 'post'].includes(mounts[code]?.kind))
    .reverse();
  // A detector or trap is its own mount. A thread adapter is not a mount.
  const bare = held.every((code) => mounts[code].head || mounts[code].kind === 'adapter');
  return entry({
    id: 'optic:' + type,
    kind: 'optic',
    type,
    part: assembly,
    name: 'Mounted ' + parts[type].name.toLowerCase(),
    codes: [...new Set([opticalReference(assembly), ...held])],
    category: 'optics',
    description: [use, bare ? 'Includes a post and holder.' : 'Includes a mount, post and holder.']
      .join(' ')
      .trim(),
    keywords: ['assembly', 'optic', ...words(terms), ...inches(mountName)],
  });
}

function mountKit(code) {
  const [holder, post] = kit(code).codes;
  const { name } = mounts[code];
  return entry({
    id: 'kit:' + code,
    kind: 'kit',
    code,
    part: makePart(0, 'hardware', 0, 0, { cad: kit(code) }),
    name: name + ' on a post',
    codes: [code, post, holder],
    category: 'optics',
    description: `Empty mount on a ${mounts[post].name} and ${mounts[holder].name}. Add the optic later.`,
    keywords: ['empty', 'kit', 'assembly', ...inches(name)],
  });
}

export function partEntries(catalog) {
  const list = [
    ...Object.keys(parts).map(optic),
    ...kits.filter((code) => kit(code).codes.every((c) => catalog.has(c))).map(mountKit),
    ...Array.from(catalog, ([code, info]) => hardware(code, info)),
  ];
  const rank = (item) => priority.get(item.id) ?? featured.length;
  return list.sort((a, b) => rank(a) - rank(b));
}

function score(item, tokens, query) {
  const { codes, name, other } = item.terms;
  if (codes[0] === query) return 100;
  if (codes.includes(query)) return 90;
  if (codes[0].startsWith(query)) return 80;
  let matches = 0;
  for (const token of tokens) {
    if (name.includes(token)) matches += 2;
    else if (name.some((word) => word.startsWith(token))) matches++;
    else if (
      !other.some((word) => word.startsWith(token)) &&
      !codes.some((code) => code.includes(token.toUpperCase()))
    )
      return 0;
  }
  return 1 + matches + (priority.has(item.id) ? 3 : 0);
}

export function findParts(entries, query = '', category = 'all') {
  const tokens = words(query);
  let found = entries;
  if (tokens.length) {
    const upper = query.trim().toUpperCase();
    found = entries
      .map((e) => ({ e, s: score(e, tokens, upper) }))
      .filter(({ s }) => s > 0)
      .sort((a, b) => b.s - a.s)
      .map(({ e }) => e);
  }
  const counts = { all: found.length };
  for (const e of found) counts[e.category] = (counts[e.category] ?? 0) + 1;
  return {
    results: category === 'all' ? found : found.filter((e) => e.category === category),
    counts,
  };
}
