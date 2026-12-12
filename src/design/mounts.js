import { sag, pivots } from './optics.js';
import { positions } from './prescriptions.js';

export const pitch = 25;
export const carrierWidth = 21;
export const stageAxes = { tip: 'Tip', tilt: 'Tilt', shiftY: 'Vertical · Y', shiftZ: 'Lateral · Z' };
export const hasStage = (e) => e.stage === true || Object.keys(stageAxes).some((key) => e[key]);

export function stageMembers(elements, i) {
  const centers = pivots(elements);
  return elements.filter((_, j) => centers[j] === centers[i]);
}

export function mountingPlan(elements, result) {
  const vertices = positions(elements);
  const centers = pivots(elements);
  const beamRadius = Math.max(...result.rays.map((ray) => Math.hypot(...ray.points[0].slice(1))));
  const radius = Math.max(17, beamRadius, ...elements.map((e) => e.diameter / 2));
  const height = radius + 53;
  const source = Math.min(-28, sag(elements[0].r1, elements[0].diameter / 2) - 25);
  const screen = result.length + result.plane;
  const stations = [{ kind: 'source', x: source - 34, r: Math.max(14, beamRadius + 3.5) }];
  elements.forEach((e, i) => {
    const members = elements.filter((_, j) => centers[j] === centers[i]);
    const stage = members.some(hasStage);
    if (stage && centers[i] === centers[i - 1]) return;
    const r = stage ? Math.max(...members.map((m) => m.diameter)) / 2 : e.diameter / 2;
    const front = vertices[i] + sag(e.r1, e.diameter / 2);
    const back = vertices[i] + e.thickness + sag(e.r2, e.diameter / 2);

    const lens = {
      kind: 'lens',
      i,
      x: (front + back) / 2,
      r: r + 3,
      depth: Math.max(2.5, Math.min(9, back - front + 4)),
    };
    if (stage)
      Object.assign(lens, {
        stage,
        x: centers[i],
        pivot: centers[i],
        tip: e.tip ?? 0,
        tilt: e.tilt ?? 0,
        shiftY: e.shiftY ?? 0,
        shiftZ: e.shiftZ ?? 0,
      });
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
    stations.push({ kind: 'screen', x: screen + 2, r: radius * 0.72 + 2 });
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
    group.drop = Math.max(group.drop, station.r + (station.stage ? 14 : 4));
  }
  const left = Math.floor((stations[0].x - 30) / pitch) * pitch;
  const right = Math.ceil((stations.at(-1).x + 18) / pitch) * pitch;
  return { centers, height, source, screen, beamRadius, radius, groups, left, right };
}
