// Groups Thorlabs catalog entries into the part picker tabs.
// Order of evidence: the Thorlabs category path (served by the dev
// catalog), title keywords, then the part number alone (models chosen from a folder).

export const categories = [
  { id: 'all', label: 'All parts' },
  { id: 'optics', label: 'Optical assemblies' },
  { id: 'mounts', label: 'Mounts' },
  { id: 'posts', label: 'Posts, holders & rails' },
  { id: 'cage', label: 'Cage & tubes' },
  { id: 'apertures', label: 'Apertures' },
  { id: 'stages', label: 'Stages' },
  { id: 'boards', label: 'Breadboards' },
  { id: 'fiber', label: 'Fiber' },
  { id: 'other', label: 'Other' },
];

// Thorlabs category path segments. The first segment found, from the root down, wins.
const sections = {
  'Motion Control': 'stages',
  'Lab Platforms': 'stages',
  'Optical Tables, Breadboards, and Supports': 'boards',
  Fiber: 'fiber',
  'Fiber Optomechanics': 'fiber',
  'Fiber Lab Supplies': 'fiber',
  'Optical Cage Systems': 'cage',
  'Lens Tube Systems': 'cage',
  'Irises / Apertures': 'apertures',
  'Lockable Irises for OEM Applications': 'apertures',
  'Optomechanical Mounts': 'mounts',
  Adapters: 'mounts',
  'Optical Post Assemblies': 'posts',
  'Optical Rails': 'posts',
  'Mounting / Angle Brackets': 'posts',
  'Polaris® Line': 'posts',
};
// Catalog roots whose remaining sections (lab supplies, vacuum, devices) belong in Other.
const roots = new Set(['Optomechanics', 'Motion Control', 'Fiber']);

const words = [
  ['fiber', /fib(er|re)|ferrule|SMA905|FC\/(PC|APC)|collimator/i],
  ['boards', /breadboard|optical table|support frame|isolat|sciencedesk|workstation/i],
  ['mounts', /lens mount|mirror mount|optical mount/i],
  ['cage', /cage|lens tube|retaining ring|spanner|C-mount/i],
  ['apertures', /iris|pinhole|aperture|\bslits?\b/i],
  [
    'stages',
    /stage|actuator|micrometer|piezo|controller|goniomet|lab jack|positioner|motori[sz]ed/i,
  ],
  ['posts', /\bposts?\b|pedestal|\bbases?\b|clamp|\brails?\b|bracket|carrier/i],
  ['mounts', /mount|holder|adapter/i],
];

// Part number fallbacks for bare folder files. Ordered so specific families come first.
const skus = [
  [
    'fiber',
    /^(PAF|FB[CRTP]|FTS|FT-|PSCLB|MSB-|PM20-|S1\d0-|FS2\d\d|S05(FC|SMA)|SM\d+F[CS]|S1F|D50-|B[13]0\d{3}[A-Z]|P\d-|\d{5}[A-Z])/,
  ],
  ['mounts', /^(SM\d+A[\dBD]|ELL[0-9](\D|$)|RSP|POLARIS-(B|\d)|C\d+(\.\d)?[RT]C)/],
  [
    'stages',
    /^(F\d{1,2}[A-Z]{2,3}\d|\d{3}-\d{3}|ELL\d\d|XRN?\d+[A-Z]?$|POLARIS-(LN|P\d)|VC1|PR0|Q?RP0|MVS|MDT|T\d{2}[A-Z]|M30|RB\d|LT\d)/,
  ],
  [
    'cage',
    /^(SM\d|SM[RTV]|CP\d|LCP|KCB|KC\d|CCM|ST1|KT\d|ER\d|SPW|SP\d|SR\d|CM\d|CT\d|CRM|SPT|CFH|C[34]W|LCF|CXY|B\dC)/,
  ],
  ['apertures', /^(P\d+[A-Z]+|S\d+[A-Z]*K|S\d+R|ID\d|SM1D|D\d+S|R\d+CA)/],
  [
    'boards',
    /^(PB[GHI]|PT[AMQR]|PS[XY]|PF[AHLPR]|PWA|MS?B\d|AHB|LPC|LFE|PSH|M45B|TF\d|TFL|NBH|B\d{4,}|AV\d)/,
  ],
  [
    'posts',
    /^(TR|RS|PH|BA|RLA|RC[124]|PF\d|MSC2|MSL|XT|XE|XRN?\d+[A-Z]?-R|PLS|AM\d|UPH|CL\d|C\d{4}|CH\d|DP\d|AB\d|AP\d|RA\d|PS\d|RM\d|APM|MLH|MPH|MSP|BE\d|MK\d|MAB|KBM|KL\d|SB\d|NX\d|CF\d|P\d+(\.5)?(\/M)?$|POLARIS-(CA|MA))/,
  ],
  [
    'stages',
    /^(MAX|AMA|LNR|PK|PA[ASZ]?\d|PD|NF|DRV|PT\d|Z\d|GNL|MT[S\d]|NR|HCS|MBT|PY|PDX|APT|DDS|XR|LX|HFB|PAA|CR\d|KDC|KST|BSC|TDC|LTS|MS\d|DT|PC\d)/,
  ],
  ['mounts', /^(POLARIS|KM|LM|KS|AD|KA|FMP|PRM|K\d|FMM|BSH|FLM|KB\d|PM\d|LMR|VM|FH|H45|LH\d|CFS)/],
];

export function categorize(code, entry = {}) {
  const path = Array.isArray(entry.path) ? entry.path.filter((s) => typeof s === 'string') : [];
  for (const segment of path) if (Object.hasOwn(sections, segment)) return sections[segment];
  if (roots.has(path[0])) return 'other';
  const text = [...path, typeof entry.title === 'string' ? entry.title : ''].join(' ');
  for (const [id, pattern] of words) if (pattern.test(text)) return id;
  const sku = code.toUpperCase().replace(/~\d+$/, '');
  for (const [id, pattern] of skus) if (pattern.test(sku)) return id;
  return 'other';
}
