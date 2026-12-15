import { controls } from './layout.js';
import { boardPattern, mounts, rotatedPort, stack, tapAt } from './mounts.js';
import { motions } from './travel.js';

export function stagePosition(original, index, axis, value) {
  const travel = original.travel?.slice() ?? Array(original.codes.length).fill(null);
  const own = { ...travel[index] };
  if (value) own[axis] = value;
  else delete own[axis];
  travel[index] = Object.keys(own).length ? own : null;
  const { travel: _, ...cad } = original;
  return travel.some(Boolean) ? { ...cad, travel } : cad;
}

export function insertionPosition(original, items, index, value) {
  const { depth, ...cad } = original;
  const depths = items
    .slice(1)
    .map((part) => (part.index === index ? value : (part.insertion?.depth ?? null)));
  return { ...cad, depths };
}

// R turns the nearest joint under the selection that makes a full turn in its
// own steps, so a mirror on a stage keeps 45° and stage-on-stage keeps 90°.
export function rotationControl({ cad, angle }, index) {
  if (index > 0) {
    const { items } = stack(cad);
    for (let item = items[index]; item.index > 0; item = items[item.parentIndex]) {
      const joint = jointRotation(cad, items, item);
      if (joint && fullTurn(joint))
        return {
          key: 'joint',
          value: joint.value,
          step: joint.step,
          change: (v) => ({ cad: joint.turn(v) }),
        };
    }
  }
  const step = boardPattern(cad) || mounts[cad.codes[0]]?.pattern ? 90 : 45;
  return { key: 'angle', value: angle, step, change: (v) => ({ angle: v }) };
}

const fullTurn = ({ angles, step }) =>
  Array.from({ length: 360 / step }, (_, i) => i * step - 180).every((v) => angles.includes(v));

export function jointRotation(cad, items, item) {
  const { index, pair, part } = item;
  if (!pair || pair.locked) return;
  if (!(
    part?.kind === 'stage' ||
    part?.slot ||
    (part?.base && part.kind !== 'mount' && !item.insertion) ||
    (part?.kind === 'mount' && (part.center == null || item !== items.at(-1))) ||
    tapAt(cad, index)?.point
  ))
    return;
  const parent = items[item.parentIndex];
  const step = pair.holes ? 90 : 45;
  const angles = Array.from({ length: 360 / step + 1 }, (_, i) => i * step - 180).filter(
    (v) => rotatedPort(parent, item, v) !== -1,
  );
  const i = index - 1;
  const value = cad.turns?.[i] ?? 0;
  if (!angles.includes(value)) angles.push(value);
  function turn(angle) {
    const turns = cad.turns?.slice() ?? Array(cad.codes.length - 1).fill(0);
    turns[i] = angle;
    const port = rotatedPort(parent, item, angle);
    if (port === item.port) return { ...cad, turns };
    const ports = cad.ports?.slice() ?? Array(cad.codes.length - 1).fill(0);
    ports[i] = port;
    return { ...cad, turns, ports };
  }
  return { value, angles, step, turn };
}

export function stageAxes(code) {
  const axes = motions(code);
  const names = {
    tip: 'Tip',
    tilt: 'Tilt',
    yaw: 'Rotation',
    pitch: 'Pitch',
    roll: 'Roll',
    y: 'Lift',
  };
  const planar = axes.some((m) => m.axis === 'x') && axes.some((m) => m.axis === 'z');
  return axes.map(({ axis, min, max }) => ({
    key: axis,
    min,
    max,
    label: names[axis] ?? (planar ? (axis === 'x' ? 'X travel' : 'Y travel') : 'Travel'),
    unit: ['x', 'y', 'z'].includes(axis) ? 'mm' : '°',
    step: ['pitch', 'roll', 'yaw'].includes(axis) ? 0.1 : 0.01,
  }));
}

export function adjustments(p, index) {
  const { cad } = p;
  const { items, top, opening } = stack(cad);
  const item = items[index];
  const axes = item === top && p.type === 'mirror' ? [] : stageAxes(item.code);
  const list = axes.map((axis) => ({
    ...axis,
    value: item.travel?.[axis.key] ?? 0,
    change: (v) => ({ cad: stagePosition(cad, index, axis.key, v) }),
  }));
  if (item.insertion) {
    const { minimum, maximum, depth, label } = item.insertion;
    list.push({
      key: 'depth',
      label: label?.replace(' (mm)', '') ?? 'Insertion',
      unit: 'mm',
      min: minimum,
      max: maximum,
      value: depth,
      reverse: !item.pair.slide,
      change: (v) => ({ cad: insertionPosition(cad, items, index, v) }),
    });
  }
  const joint = jointRotation(cad, items, item);
  if (joint && joint.angles.length > 1) {
    list.push({
      key: 'joint',
      label: 'Joint',
      unit: '°',
      value: joint.value,
      angles: joint.angles,
      change: (v) => ({ cad: joint.turn(v) }),
    });
  }
  if (item === top && opening && index > 0) {
    if (!item.pair.locked)
      list.push({
        key: 'mount',
        label: 'Mount',
        unit: '°',
        min: -180,
        max: 180,
        value: cad.yaw ?? 0,
        change: (yaw) => ({ cad: { ...cad, yaw } }),
      });
    for (const key of ['tip', 'tilt', 'axis', 'opening']) {
      if (!(key in p)) continue;
      const [title, unit, min, max, step] = controls[key];
      list.push({
        key,
        label: key === 'axis' && p.type === 'laser' ? 'Polarization' : title.split(' ')[0],
        unit,
        min,
        max: key === 'opening' ? Math.min(max, Math.floor(opening)) : max,
        value: p[key],
        step,
        change: (v) => ({ [key]: v }),
      });
    }
  }
  list.push({
    key: 'angle',
    label: 'Base',
    unit: '°',
    min: -180,
    max: 180,
    value: p.angle,
    step: boardPattern(cad) ? 90 : 1,
    change: (angle) => ({ angle }),
  });
  return list;
}

export function dragValue(control, pixels) {
  const { min, max, value, angles, unit, step = unit === '°' ? 0.1 : 0.01 } = control;
  if (angles) {
    const target = value + pixels * 2;
    return angles.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  }
  const speed = ['tip', 'tilt'].includes(control.key) ? step : (max - min) / 240;
  const delta = Math.round((pixels * speed) / step) * step;
  const next = value + (control.reverse ? -delta : delta);
  return Math.min(max, Math.max(min, Number(next.toFixed(5))));
}
