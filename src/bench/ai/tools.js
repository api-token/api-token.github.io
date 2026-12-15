import { trace } from '../../physics.js';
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
const holes = { x: [pitch - limits.x, limits.x], y: [pitch - limits.y, limits.y] };
const settable = Object.keys(controls).filter((key) => key !== 'angle');

class Invalid extends Error {}
const fail = (message) => {
  throw new Invalid(message);
};
const round = (n, digits = 1) => Number(n.toFixed(digits));
// Summaries are for people. Errors keep plain digits the model can copy into a call.
const show = (n) => String(round(n)).replace('-', '−');
const point = (x, y) => `(${show(x)}, ${show(y)}) mm`;
const hole = (x, y) => `(${x}, ${y})`;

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

  // The base rotation inputs take whole degrees.
  function baseAngle(args, fallback) {
    const angle = number(args, 'angle', { optional: fallback !== undefined }) ?? fallback;
    if (!Number.isInteger(angle) || angle < -180 || angle > 180)
      fail('angle must be a whole number of degrees from -180 to 180.');
    return angle;
  }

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
    return segments.map(({ hit, ...s }) => ({
      ...s,
      ends: hit ? '#' + hit.id : 'edge',
      // The beam should go on from anything but a detector or a stop.
      ...(hit &&
        !['detector', 'stop'].includes(hit.type) &&
        !starts.has(s.to.join()) && { stops: true }),
    }));
  }

  async function readDesign() {
    const layout = read();
    const optics = opticalLayout(layout);
    const { readings: rays } = trace(optics, limits);
    const segments = chiefRay(optics);
    const list = layout.map((p) => {
      const optic = optics.find((o) => o.id === p.id);
      const properties = Object.fromEntries(settable.filter((k) => k in p).map((k) => [k, p[k]]));
      return {
        id: p.id,
        type: p.type,
        name: name(p),
        x: p.x,
        y: p.y,
        angle: p.angle,
        components: p.cad.codes,
        ...(Object.keys(properties).length && { properties }),
        ...(optic && {
          optic: {
            x: round(optic.x),
            y: round(optic.y),
            normal: round(180 - ((((180 - optic.angle) % 360) + 360) % 360), 3),
            height: round(optic.height),
            clear_mm: round(optic.clearDiameter),
          },
          ...(p.type !== 'laser' && { incident_mW: round(rays.get(p.id).incident, 4) }),
        }),
      };
    });
    const readings = await board.readings();
    const meters = (readings.detectors ?? [])
      .map((d) => `${d.label} ${d.power_mW == null ? '…' : round(d.power_mW, 3) + ' mW'}`)
      .join(', ');
    return {
      ok: true,
      summary:
        `Read ${layout.length} ${layout.length === 1 ? 'assembly' : 'assemblies'}` +
        (meters ? ` · ${meters}` : ''),
      board: {
        units: 'mm, degrees, mW',
        axes: '+x right, +y up; angles counterclockwise from +x',
        hole_pitch: pitch,
        holes_x: holes.x,
        holes_y: holes.y,
        assemblies: layout.length,
        max_assemblies: MAX_PARTS,
      },
      parts: list,
      chief_ray: segments.slice(0, MAX_SEGMENTS),
      ...(segments.length > MAX_SEGMENTS && { chief_ray_omitted: segments.length - MAX_SEGMENTS }),
      readings,
    };
  }

  const id = { type: 'integer', description: 'Assembly id from read_design.' };
  const coordinate = (axis) => ({
    type: 'number',
    description: `Base hole ${axis} in mm, a multiple of ${pitch} from ${holes[axis].join(' to ')}.`,
  });
  const angle = {
    type: 'number',
    description: 'Whole degrees from -180 to 180, counterclockwise from +x.',
  };
  const object = (properties, required = []) => ({
    type: 'object',
    properties,
    required,
    additionalProperties: false,
  });

  const tools = {
    search_parts: {
      description:
        'Search the parts catalog by purpose, name or part number. Returns entry ids for place_part and mount_part. kind "optic" is a complete mounted optic, "kit" an empty mount on a post, "hardware" a single component.',
      parameters: object(
        {
          query: {
            type: 'string',
            description: 'For example "mirror", "detector", "post holder" or "KM100".',
          },
          limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Default 8.' },
        },
        ['query'],
      ),
      mutates: false,
      run(args) {
        const query = typeof args?.query === 'string' ? args.query : '';
        const limit = Math.min(
          25,
          Math.max(1, number(args, 'limit', { integer: true, optional: true }) ?? 8),
        );
        const results = catalog.find(query, limit).map((e) => ({
          id: e.id,
          kind: e.kind,
          name: e.name,
          sku: e.sku,
          description: e.description,
          category: e.category,
        }));
        return {
          ok: true,
          summary: `Found ${results.length} ${results.length === 1 ? 'part' : 'parts'} for “${query}”`,
          results,
        };
      },
    },
    place_part: {
      description:
        'Place a catalog entry as a new assembly bolted to a free board hole. Use mount_part instead for parts that cannot bolt to the board.',
      parameters: object(
        {
          entry_id: { type: 'string', description: 'Entry id from search_parts.' },
          x: coordinate('x'),
          y: coordinate('y'),
          angle: {
            ...angle,
            description: angle.description + ' Defaults to the entry’s usual angle.',
          },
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
        position(layout, p);
        apply([...layout, p], p.id);
        return {
          ok: true,
          summary: `Placed ${found.name} #${p.id} at ${point(p.x, p.y)}, ${show(p.angle)}°`,
          id: p.id,
          x: p.x,
          y: p.y,
          angle: p.angle,
          components: p.cad.codes,
        };
      },
    },
    mount_part: {
      description:
        'Attach a catalog entry to an existing bare hardware assembly, for example an optic onto a post holder. Without index, tries each component from the top down.',
      parameters: object(
        {
          entry_id: { type: 'string', description: 'Entry id from search_parts.' },
          base_id: { ...id, description: 'Assembly to attach to.' },
          index: {
            type: 'integer',
            description: 'Component index in the base’s components list to attach to, 0 = bottom.',
          },
        },
        ['entry_id', 'base_id'],
      ),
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
          components: next.cad.codes,
        };
      },
    },
    move_part: {
      description: 'Move a whole assembly to another base hole. Its angle stays the same.',
      parameters: object({ id, x: coordinate('x'), y: coordinate('y') }, ['id', 'x', 'y']),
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
          x: p.x,
          y: p.y,
        };
      },
    },
    rotate_part: {
      description:
        'Set the base angle of a whole assembly. The optic turns with it, but its normal can differ from the base angle when the mount is turned on its post: read the optic normal with read_design and turn by the difference.',
      parameters: object({ id, angle }, ['id', 'angle']),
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
          angle: p.angle,
        };
      },
    },
    set_property: {
      description:
        'Set an optical property of an assembly. Ranges: ' +
        settable
          .map((k) => `${k} ${controls[k][2]}…${controls[k][3]} ${controls[k][1]}`)
          .join(', ') +
        '. A negative focal length makes a diverging lens. width and opening are also capped by the mount’s clear aperture.',
      parameters: object(
        { id, key: { type: 'string', enum: settable }, value: { type: 'number' } },
        ['id', 'key', 'value'],
      ),
      mutates: true,
      run(args) {
        const layout = read();
        const p = find(layout, args);
        const key = args?.key;
        const keys = settable.filter((k) => k in p);
        if (!keys.includes(key))
          fail(
            keys.length
              ? `${label(p)} has no property ${JSON.stringify(key)}. Settable: ${keys.join(', ')}.`
              : `${label(p)} is bare hardware with no optical properties.`,
          );
        const value = number(args, 'value');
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
        apply(
          layout.map((q) => (q.id === p.id ? { ...p, [key]: value } : q)),
          p.id,
        );
        return {
          ok: true,
          summary: `Set ${label(p)} ${title.toLowerCase()} to ${show(value)} ${unit}`,
          id: p.id,
          key,
          value,
        };
      },
    },
    remove_part: {
      description:
        'Remove a whole assembly. With component, remove only that component and anything attached above it, keeping the support below.',
      parameters: object(
        { id, component: { type: 'integer', description: 'Component index, 0 = bottom.' } },
        ['id'],
      ),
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
        'Read the board: every assembly with its id, base hole, angle, components and optical properties; each optic’s actual face position, normal and beam height; the chief ray path from each laser (ends names the part hit, or edge; stops means the beam ends there because it hit the mount outside the clear aperture, struck the back of a mirror, or was absorbed); and detector readings from the wave simulation.',
      parameters: object({}),
      mutates: false,
      run: readDesign,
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
