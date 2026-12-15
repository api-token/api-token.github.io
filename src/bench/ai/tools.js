import { trace } from '../../physics.js';
import { BEAM_HEIGHT } from './agent.js';
import { controls, fits, limits, nearbyCopy, parts, pitch } from '../layout.js';
import {
  boardPattern,
  looseOnly,
  onBoard,
  opticalLayout,
  splitComponent,
  stack,
} from '../mounts.js';

// validLayout in layout.js caps a board at 48 assemblies.
const MAX_PARTS = 48;
const MAX_SEGMENTS = 40;
const MAX_MATCHES = 10;
const holes = { x: [pitch - limits.x, limits.x], y: [pitch - limits.y, limits.y] };
const settable = Object.keys(controls).filter((key) => key !== 'angle');
const mirrorZeros = ['tip', 'tilt', 'piston'];

class Invalid extends Error {}
const fail = (message) => {
  throw new Invalid(message);
};
const round = (n, digits = 1) => Number(n.toFixed(digits));
// Summaries are for people. Errors keep plain digits the model can copy into a call.
const show = (n) => String(round(n)).replace('-', '−');
const point = (x, y) => `(${show(x)}, ${show(y)}) mm`;
const hole = (x, y) => `(${x}, ${y})`;
const clip = (text, max) => (text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const normal = (optic) => round(180 - ((((180 - optic.angle) % 360) + 360) % 360), 3);
const angleBetween = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

function pose(p, optic) {
  const at = [p.x, p.y, p.angle];
  if (!optic) return { at };
  const face = [round(optic.x), round(optic.y), normal(optic)];
  const off =
    Math.abs(face[0] - p.x) > 0.05 ||
    Math.abs(face[1] - p.y) > 0.05 ||
    angleBetween(face[2], p.angle) > 0.05;
  return off ? { at, face } : { at };
}
const poseOf = (p) => pose(p, opticalLayout([p])[0]);

function number(args, key, { integer = false, optional = false } = {}) {
  let value = args?.[key];
  if (value === undefined || value === null || value === '') {
    if (optional) return undefined;
    fail(`Missing ${key}.`);
  }
  if (typeof value === 'string') value = Number(value);
  if (!Number.isFinite(value)) fail(`${key} must be a number.`);
  if (integer && !Number.isInteger(value)) fail(`${key} must be a whole number.`);
  return value;
}

function compactReadings({ detectors = [], totals, settled, warning }) {
  return {
    detectors: detectors.map((d) => ({
      id: d.id,
      label: d.label,
      mW: d.power_mW ?? null,
      ...(d.power_mW == null && d.detected_mW != null && { ray_mW: d.detected_mW }),
    })),
    ...(totals && { in_mW: totals.input_mW, det_mW: totals.detected_mW }),
    ...(totals?.absorbed_mW > 0 && { abs_mW: totals.absorbed_mW }),
    ...(totals?.escaped_mW > 0 && { esc_mW: totals.escaped_mW }),
    ...(settled === false && { settled: false }),
    ...(warning && { warning }),
  };
}

export function createDesignTools({ board, catalog }) {
  const read = () => structuredClone(board.layout());
  const nextId = (layout) => Math.max(0, ...layout.map((p) => p.id)) + 1;
  const name = (p) =>
    parts[p.type]?.name ?? catalog.entry(p.cad.codes.at(-1))?.name ?? p.cad.codes.at(-1);
  const label = (p) => `${name(p)} #${p.id}`;

  function find(layout, args, key = 'id') {
    const id = number(args, key, { integer: true });
    const p = layout.find((q) => q.id === id);
    if (!p) fail(`No assembly #${id}. Call read_design to list the ids on the board.`);
    return p;
  }
  function entry(args) {
    const id = args?.entry_id;
    const found = typeof id === 'string' && catalog.entry(id);
    if (!found) fail(`Unknown entry_id ${JSON.stringify(id)}. Use an id from search_parts.`);
    return found;
  }
  function apply(layout, id) {
    if (!board.apply(layout, id))
      fail(
        'The board rejected this layout. Check the mounting points, orientation and free board holes, then try another position or angle.',
      );
  }
  function mount(found, template = catalog.template(found)) {
    if (found.kind === 'optic' || found.kind === 'kit') return found.kind;
    return onBoard(template.cad) ? 'board' : looseOnly(template.cad) ? 'loose' : 'attach';
  }

  // The base rotation inputs take whole degrees.
  function baseAngle(args, fallback) {
    const angle = number(args, 'angle', { optional: fallback !== undefined }) ?? fallback;
    if (!Number.isInteger(angle) || angle < -180 || angle > 180)
      fail('angle must be a whole number of degrees from -180 to 180.');
    return angle;
  }

  function validateProperty(p, key, args, field) {
    const keys = settable.filter((k) => k in p);
    if (!keys.includes(key))
      fail(
        keys.length
          ? `${label(p)} has no property ${JSON.stringify(key)}. Settable: ${keys.join(', ')}.`
          : `${label(p)} is bare hardware with no optical properties.`,
      );
    const value = number(args, field);
    const [title, unit, min, limit] = controls[key];
    const max =
      key === 'width' || key === 'opening'
        ? Math.min(limit, Math.floor(stack(p.cad).opening))
        : limit;
    const size = key === 'focal' ? Math.abs(value) : value;
    if (size < min || size > max)
      fail(
        `${title} must be from ${min} to ${max} ${unit}` +
          (key === 'focal' ? ' in magnitude; use a negative value for a diverging lens.' : '.'),
      );
    return value;
  }
  const described = (key, value) =>
    `${controls[key][0].toLowerCase()} ${show(value)} ${controls[key][1]}`;

  // Explains why fits() refused p, in terms the model can act on.
  function position(layout, p) {
    if (p.x % pitch || p.y % pitch) {
      const snap = (v) => Math.round(v / pitch) * pitch;
      fail(
        `x and y must be multiples of ${pitch} mm (the M6 hole pitch). Nearest hole: ${hole(snap(p.x), snap(p.y))}.`,
      );
    }
    if (boardPattern(p.cad) && p.angle % 90)
      fail(
        'This assembly bolts down through several holes, so its angle must be a multiple of 90°.',
      );
    if (fits(layout, p)) return;
    if (!fits([], p))
      fail(
        `${hole(p.x, p.y)} puts part of this assembly off the board. Base holes run x ${holes.x.join(' to ')} and y ${holes.y.join(' to ')} mm.`,
      );
    const blocking = layout.filter((q) => q.id !== p.id && !fits([q], p)).map((q) => '#' + q.id);
    const free = nearbyCopy(layout, p, p.id);
    fail(
      `${hole(p.x, p.y)} overlaps ${blocking.join(', ')}. Choose a free hole` +
        (free ? `; the nearest is ${hole(free.x, free.y)}.` : '.'),
    );
  }

  function chiefRay(optics) {
    // A zero-width beam follows the centre of each laser aperture.
    const centred = optics.map((p) => (p.type === 'laser' ? { ...p, width: 0 } : p));
    const seen = new Set();
    const segments = [];
    for (const s of trace(centred, limits, 2).segments) {
      const from = [Math.round(s.x1), Math.round(s.y1)];
      const to = [Math.round(s.x2), Math.round(s.y2)];
      const key = [...from, ...to].join();
      if (seen.has(key)) continue;
      seen.add(key);
      const hit = optics.find(
        (o) => Math.hypot(o.x - s.x2, o.y - s.y2) <= (o.outerDiameter ?? o.clearDiameter) / 2 + 0.5,
      );
      segments.push({ from, to, mW: round(s.brightness, 4), hit });
    }
    const starts = new Set(segments.map((s) => s.from.join()));
    const lines = segments.map(({ from, to, mW, hit }) => {
      // The beam should go on from anything but a detector or a stop.
      const stops =
        hit && !['detector', 'stop'].includes(hit.type) && !starts.has(to.join()) ? ' STOP' : '';
      return `${from}->${to} ${hit ? '#' + hit.id : 'edge'} ${mW}mW${stops}`;
    });
    const extra = lines.length - MAX_SEGMENTS;
    return extra > 0 ? [...lines.slice(0, MAX_SEGMENTS), `+${extra} more`] : lines;
  }

  function describe(p, optic, rays, full) {
    const props = Object.fromEntries(
      settable
        .filter((k) => k in p && (full || !(mirrorZeros.includes(k) && p[k] === 0)))
        .map((k) => [k, p[k]]),
    );
    return {
      id: p.id,
      type: p.type,
      ...(p.type === 'hardware' && { name: name(p) }),
      ...pose(p, optic),
      ...((p.type === 'hardware' || full) && { components: p.cad.codes }),
      ...(optic && Math.abs(optic.height - BEAM_HEIGHT) > 0.15 && { h: round(optic.height) }),
      ...(optic && { clear: round(optic.clearDiameter) }),
      ...(Object.keys(props).length && { props }),
      ...(optic && p.type !== 'laser' && { in_mW: round(rays.get(p.id).incident, 4) }),
    };
  }

  let lastRead = null;
  async function readDesign(args) {
    const full = args?.full === true;
    const layout = read();
    const optics = opticalLayout(layout);
    const { readings: rays } = trace(optics, limits);
    const view = (all) =>
      layout.map((p) => describe(p, optics.find((o) => o.id === p.id), rays, all));
    const list = view(false);
    const chief_ray = chiefRay(optics);
    const readings = compactReadings(await board.readings());
    const meters = readings.detectors
      .map((d) => `${d.label} ${d.mW == null ? '…' : round(d.mW, 3) + ' mW'}`)
      .join(', ');
    const summary =
      `Read ${layout.length} ${layout.length === 1 ? 'assembly' : 'assemblies'}` +
      (meters ? ` · ${meters}` : '');
    const previous = lastRead;
    lastRead = { parts: list, chief_ray, readings };

    if (previous && !full) {
      const before = new Map(previous.parts.map((p) => [p.id, p]));
      const ids = new Set(list.map((p) => p.id));
      const added = list.filter((p) => !before.has(p.id));
      const changed = list.filter((p) => before.has(p.id) && !same(before.get(p.id), p));
      const removed = previous.parts.filter((p) => !ids.has(p.id)).map((p) => p.id);
      const edits = added.length + changed.length + removed.length;
      const rayChanged = !same(previous.chief_ray, chief_ray);
      const readingsChanged = !same(previous.readings, readings);
      if (edits <= Math.max(4, Math.floor(list.length / 2)))
        return {
          ok: true,
          summary,
          diff: true,
          count: list.length,
          ...(added.length && { added }),
          ...(changed.length && { changed }),
          ...(removed.length && { removed }),
          ...(rayChanged && { chief_ray }),
          ...(readingsChanged && { readings }),
          ...(!edits && !rayChanged && !readingsChanged && { unchanged: true }),
        };
    }
    return {
      ok: true,
      summary,
      count: list.length,
      parts: full ? view(true) : list,
      chief_ray,
      readings,
    };
  }

  const int = { type: 'integer' };
  const num = { type: 'number' };
  const str = { type: 'string' };
  const object = (properties, required = []) => ({
    type: 'object',
    properties,
    ...(required.length && { required }),
  });

  const tools = {
    search_parts: {
      description:
        'Find catalog entries by use, name or part number (limit 5, max 10). mount: optic = mounted optic on a post, kit = empty mount on a post, board or loose = hardware for place_part, attach = hardware for mount_part.',
      parameters: object({ query: str, limit: int }, ['query']),
      mutates: false,
      run(args) {
        const query = typeof args?.query === 'string' ? args.query.trim() : '';
        const limit = Math.min(
          MAX_MATCHES,
          Math.max(1, number(args, 'limit', { integer: true, optional: true }) ?? 5),
        );
        const upper = query.toUpperCase();
        const isExact = (e) =>
          upper !== '' && (e.id.toUpperCase() === upper || e.code?.toUpperCase() === upper);
        let found = catalog.find(query, Math.max(limit + 1, 12));
        if (!found.length && query) {
          const words = [...new Set(query.split(/[^a-z0-9/.-]+/i).filter((w) => w.length >= 2))];
          if (words.length > 1) {
            const hits = new Map();
            for (const word of words) {
              for (const e of catalog.find(word, Math.max(limit + 1, 12))) {
                const slot = hits.get(e.id) ?? { e, n: 0, order: hits.size };
                slot.n++;
                hits.set(e.id, slot);
              }
            }
            found = [...hits.values()]
              .sort((a, b) => b.n - a.n || (b.e.kind === 'optic') - (a.e.kind === 'optic') || a.order - b.order)
              .map(({ e }) => e);
          }
        } else if (query && !found.some(isExact)) {
          const optics = found.filter((e) => e.kind === 'optic');
          if (optics.length) found = [...optics, ...found.filter((e) => e.kind !== 'optic')];
        }
        const results = found.slice(0, limit).map((e) => ({
          id: e.id,
          name: clip(e.name, 48),
          purpose: clip(
            e.description
              .replace(/\s*(Includes a (mount, )?post and holder|Add the optic later)\.$/, '')
              .trim(),
            72,
          ),
          mount: mount(e),
        }));
        return {
          ok: true,
          summary: `Found ${results.length} ${results.length === 1 ? 'part' : 'parts'} for “${query}”`,
          results,
          ...(found.length > limit && { more: true }),
        };
      },
    },
    get_part_details: {
      description: 'Full details of one catalog entry.',
      parameters: object({ entry_id: str }, ['entry_id']),
      mutates: false,
      run(args) {
        const found = entry(args);
        const template = catalog.template(found);
        const optic = opticalLayout([template])[0];
        const properties = Object.fromEntries(
          settable.filter((k) => k in template).map((k) => [k, template[k]]),
        );
        return {
          ok: true,
          summary: `Details of ${found.name}`,
          id: found.id,
          kind: found.kind,
          name: found.name,
          sku: found.sku,
          category: found.category,
          mount: mount(found, template),
          description: found.description,
          components: template.cad.codes,
          default_angle: template.angle,
          ...(Object.keys(properties).length && { properties }),
          ...(optic && {
            optic: {
              type: template.type,
              face: [round(optic.x - template.x), round(optic.y - template.y), normal(optic)],
              h: round(optic.height),
              clear: round(optic.clearDiameter),
            },
          }),
        };
      },
    },
    place_part: {
      description:
        'Bolt a catalog entry to a free hole as a new assembly. angle defaults to the entry’s; properties as in set_property, e.g. {"focal":250}.',
      parameters: object(
        {
          entry_id: str,
          x: num,
          y: num,
          angle: num,
          properties: { type: 'object' },
        },
        ['entry_id', 'x', 'y'],
      ),
      mutates: true,
      run(args) {
        const layout = read();
        const found = entry(args);
        const template = catalog.template(found);
        const p = {
          ...template,
          id: nextId(layout),
          x: number(args, 'x'),
          y: number(args, 'y'),
          angle: baseAngle(args, template.angle),
        };
        if (!looseOnly(p.cad) && !onBoard(p.cad))
          fail(
            `needs mount_part: ${found.name} can't bolt to the board. Attach it to an assembly with mount_part, or place a holder first.`,
          );
        if (layout.length >= MAX_PARTS)
          fail(
            `The board holds at most ${MAX_PARTS} assemblies. Remove one first with remove_part.`,
          );
        const props = args.properties ?? {};
        if (typeof props !== 'object' || Array.isArray(props))
          fail('properties must be an object such as {"focal": 250}.');
        for (const key of Object.keys(props)) p[key] = validateProperty(p, key, props, key);
        position(layout, p);
        apply([...layout, p], p.id);
        const set = Object.keys(props).map((key) => described(key, p[key]));
        return {
          ok: true,
          summary:
            `Placed ${found.name} #${p.id} at ${point(p.x, p.y)}, ${show(p.angle)}°` +
            (set.length ? `, ${set.join(', ')}` : ''),
          id: p.id,
          ...poseOf(p),
          ...(p.type === 'hardware' && { components: p.cad.codes }),
        };
      },
    },
    mount_part: {
      description:
        'Attach a catalog entry to bare hardware, e.g. an optic onto a post holder, at component index (0 = bottom; default: topmost that fits).',
      parameters: object({ entry_id: str, base_id: int, index: int }, ['entry_id', 'base_id']),
      mutates: true,
      run(args) {
        const layout = read();
        const found = entry(args);
        const base = find(layout, args, 'base_id');
        const { codes } = base.cad;
        const index = number(args, 'index', { integer: true, optional: true });
        if (index !== undefined && (index < 0 || index >= codes.length))
          fail(`index must be from 0 to ${codes.length - 1} for #${base.id}.`);
        if (base.type !== 'hardware')
          fail(
            `#${base.id} already holds a ${name(base).toLowerCase()}. mount_part only adds to bare hardware. Remove its top component with remove_part, or use another assembly.`,
          );
        const candidates = index === undefined ? codes.map((_, i) => i).reverse() : [index];
        let next = null;
        let at;
        for (const i of candidates) {
          next = catalog.fitFor(found, base, i);
          if (next) {
            at = i;
            break;
          }
        }
        if (!next)
          fail(
            `${found.name} does not fit ${index === undefined ? 'any free socket on' : `component ${index} of`} #${base.id} (${codes.join(' · ')}). Try another assembly, or search for an adapter.`,
          );
        apply(
          layout.map((q) => (q.id === base.id ? next : q)),
          next.id,
        );
        return {
          ok: true,
          summary: `Attached ${found.name} to #${base.id} at ${codes[at]}`,
          id: next.id,
          type: next.type,
          ...poseOf(next),
          components: next.cad.codes,
        };
      },
    },
    move_part: {
      description: 'Move an assembly to another hole, keeping its angle.',
      parameters: object({ id: int, x: num, y: num }, ['id', 'x', 'y']),
      mutates: true,
      run(args) {
        const layout = read();
        const p = { ...find(layout, args), x: number(args, 'x'), y: number(args, 'y') };
        position(layout, p);
        apply(
          layout.map((q) => (q.id === p.id ? p : q)),
          p.id,
        );
        return {
          ok: true,
          summary: `Moved ${label(p)} to ${point(p.x, p.y)}`,
          id: p.id,
          ...poseOf(p),
        };
      },
    },
    rotate_part: {
      description:
        'Set an assembly’s base angle. The face normal can differ; turn by the difference.',
      parameters: object({ id: int, angle: num }, ['id', 'angle']),
      mutates: true,
      run(args) {
        const layout = read();
        const p = { ...find(layout, args), angle: baseAngle(args) };
        position(layout, p);
        apply(
          layout.map((q) => (q.id === p.id ? p : q)),
          p.id,
        );
        return {
          ok: true,
          summary: `Turned ${label(p)} to ${show(p.angle)}°`,
          id: p.id,
          ...poseOf(p),
        };
      },
    },
    set_property: {
      description:
        'Set an optical property: ' +
        settable
          .map((k) => `${k} ${controls[k][2]}…${controls[k][3]}${controls[k][1]}`)
          .join(', ') +
        '. Negative focal diverges; width and opening are capped by the aperture.',
      parameters: object({ id: int, key: str, value: num }, ['id', 'key', 'value']),
      mutates: true,
      run(args) {
        const layout = read();
        const p = find(layout, args);
        const key = args?.key;
        const value = validateProperty(p, key, args, 'value');
        apply(
          layout.map((q) => (q.id === p.id ? { ...p, [key]: value } : q)),
          p.id,
        );
        return {
          ok: true,
          summary: `Set ${label(p)} ${described(key, value)}`,
          id: p.id,
          key,
          value,
        };
      },
    },
    remove_part: {
      description:
        'Remove an assembly, or its component at index (0 = bottom) and all above it.',
      parameters: object({ id: int, component: int }, ['id']),
      mutates: true,
      run(args) {
        const layout = read();
        const p = find(layout, args);
        const component = number(args, 'component', { integer: true, optional: true });
        const { codes } = p.cad;
        if (component !== undefined && (component < 0 || component >= codes.length))
          fail(`component must be from 0 to ${codes.length - 1} for #${p.id}.`);
        const remaining = component === undefined ? null : splitComponent(p, component).remaining;
        if (!remaining) {
          apply(layout.filter((q) => q.id !== p.id));
          return { ok: true, summary: `Removed ${label(p)}`, id: p.id };
        }
        apply(
          layout.map((q) => (q.id === p.id ? remaining : q)),
          p.id,
        );
        return {
          ok: true,
          summary: `Removed ${codes[component]} from #${p.id}; ${remaining.cad.codes.join(' · ')} remains`,
          id: p.id,
          components: remaining.cad.codes,
        };
      },
    },
    read_design: {
      description:
        'Parts (at, face, h, clear aperture, props, in_mW incident), chief_ray segments per laser (STOP: blocked by a mount, mirror back or absorber) and detector readings. Repeat reads return only changes; full: true returns all, with components.',
      parameters: object({ full: { type: 'boolean' } }),
      mutates: false,
      run: readDesign,
      onTurnStart() {
        lastRead = null;
      },
    },
  };

  for (const tool of Object.values(tools)) {
    const run = tool.run;
    tool.run = async (args) => {
      try {
        return await run(args);
      } catch (error) {
        if (error instanceof Invalid) return { ok: false, error: error.message };
        return { ok: false, error: 'The tool failed: ' + (error?.message ?? String(error)) };
      }
    };
  }
  return tools;
}
