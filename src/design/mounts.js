import { sag, pivots, sourceX } from './optics.js';
import { positions } from './prescriptions.js';
import { installed, modules, dial } from './stages.js';

export const pitch = 25;
export const carrierWidth = 21;

function stack(parts, target, pivot) {
  const stages = installed(parts);
  const p = parts[0];
  return {
    target,
    pivot,
    stages,
    tip: p.tip ?? 0,
    tilt: p.tilt ?? 0,
    shiftY: p.shiftY ?? 0,
    shiftZ: p.shiftZ ?? 0,
    dials: Object.fromEntries(stages.map((k) => [k, dial(p, k)])),
    rise: stages.reduce((sum, k) => sum + modules[k].height, 0),
  };
}

export function mountingPlan(elements, result, design = {}) {
  const vertices = positions(elements);
  const centers = pivots(elements);
  const beamRadius =
    design.aperture !== undefined
      ? design.aperture / 2
      : Math.max(...result.rays.map((ray) => Math.hypot(...ray.points[0].slice(1))));
  const radius = Math.max(17, beamRadius, ...elements.map((e) => e.diameter / 2));
  const height = radius + 83;
  const source = sourceX(elements);
  const screen = result.length + result.plane;
  const stations = [
    {
      kind: 'source',
      ...stack([design.emitter ?? {}], 'emitter', source),
      x: source - 34,
      r: Math.max(14, beamRadius + 3.5),
    },
  ];
  elements.forEach((e, i) => {
    const members = elements.filter((_, j) => centers[j] === centers[i]);
    const stage = installed(members).length > 0 || members.some((m) => m.seat);
    if (stage && centers[i] === centers[i - 1]) return;
    const r = stage ? Math.max(...members.map((m) => m.diameter)) / 2 : e.diameter / 2;
    const front = vertices[i] + sag(e.r1, e.diameter / 2);
    const back = vertices[i] + e.thickness + sag(e.r2, e.diameter / 2);

    const lens = {
      kind: 'lens',
      ...stack(members, i, centers[i]),
      i,
      x: (front + back) / 2,
      r: r + 3,
      depth: Math.max(2.5, Math.min(9, back - front + 4)),
    };
    if (stage) lens.x = centers[i];
    const prev = stations.at(-1);
    if (prev.kind === 'lens') {
      const clearance = lens.x - prev.x - 0.32;
      if ((prev.depth + lens.depth) / 2 > clearance) {
        prev.depth = Math.min(prev.depth, Math.max(0.4, clearance));
        lens.depth = Math.min(lens.depth, Math.max(0.4, clearance));
      }
    }
    stations.push(lens);
  });
  if (result.plane <= Math.max(250, radius * 8)) {
    stations.push({
      kind: 'screen',
      ...stack([design.screen ?? {}], 'screen', screen),
      x: screen + 2,
      r: radius * 0.72 + 2,
    });
  }
  const groups = [];
  for (const station of stations) {
    let group = groups.at(-1);
    const previous = group?.parts.at(-1);
    const cemented =
      previous?.kind === 'lens' && station.kind === 'lens' && centers[station.i] === centers[previous.i];
    if (!group || (!cemented && station.x - previous.x >= carrierWidth + 1)) {
      group = { parts: [], drop: 0 };
      groups.push(group);
    }
    group.parts.push(station);
    group.x = (group.parts[0].x + station.x) / 2;
    group.drop = Math.max(group.drop, station.r + station.rise + 8);
  }
  const left = Math.floor((stations[0].x - 30) / pitch) * pitch;
  const right = Math.ceil((stations.at(-1).x + 18) / pitch) * pitch;
  return { centers, height, source, screen, beamRadius, radius, groups, left, right };
}
