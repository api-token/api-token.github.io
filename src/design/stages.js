import { pivots } from './optics.js';

// Assembly order, from the post adapter to the optic.
export const modules = {
  shiftZ: { name: 'Lateral slide · Z', height: 8, unit: 'mm' },
  shiftY: { name: 'Vertical lift · Y', height: 13, unit: 'mm' },
  tip: { name: 'Tip cradle', height: 9, unit: '°' },
  tilt: { name: 'Tilt turntable', height: 7, unit: '°' },
};
export const axes = Object.keys(modules);
export const available = (target) => (target === 'screen' ? axes.slice(0, 2) : axes);

export function stageMembers(elements, i) {
  const centers = pivots(elements);
  return elements.filter((_, j) => centers[j] === centers[i]);
}

export function members(design, target) {
  if (typeof target === 'number') return stageMembers(design.elements, target);
  return [design[target] ?? {}];
}

export function installed(parts) {
  return axes.filter((key) =>
    parts.some((p) => (p.stages ? p.stages.includes(key) : p.stage || p[key])),
  );
}

export function checkMount(p, target) {
  const keys = available(target);
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'Use a valid mount.';
  if (p.stage !== undefined && (target !== undefined || typeof p.stage !== 'boolean'))
    return 'Invalid legacy mount.';
  if (
    p.stages !== undefined &&
    (!Array.isArray(p.stages) ||
      p.stages.length > keys.length ||
      new Set(p.stages).size !== p.stages.length ||
      p.stages.some((k) => !keys.includes(k)))
  )
    return 'Invalid stage stack.';
  if (p.seat !== undefined && (!p.seat || typeof p.seat !== 'object' || Array.isArray(p.seat)))
    return 'Invalid mounting offset.';
  for (const key of axes) {
    const value = p[key] ?? 0,
      seat = p.seat?.[key] ?? 0;
    if (
      p[key] === null ||
      p.seat?.[key] === null ||
      !Number.isFinite(value) ||
      !Number.isFinite(seat) ||
      Math.abs(value) > 5 ||
      Math.abs(seat) > 5 ||
      Math.abs(value - seat) > 5
    )
      return 'Stage travel exceeds ±5 ' + modules[key].unit + '.';
    if (!keys.includes(key) && (value || seat)) return 'The screen supports translation only.';
    if (p.stages && !p.stages.includes(key) && value !== seat)
      return 'Attach the stage before adjusting its dial.';
  }
  return null;
}

export function dial(p, key) {
  return +((p[key] ?? 0) - (p.seat?.[key] ?? 0)).toFixed(6);
}

export function adjust(design, target, key, value) {
  const parts = members(design, target);
  if (!installed(parts).includes(key)) return;
  for (const p of parts) p[key] = +(value + (p.seat?.[key] ?? 0)).toFixed(6);
}

export function toggle(design, target, key) {
  if (!available(target).includes(key)) return;
  if (typeof target === 'string') design[target] ??= {};
  const parts = members(design, target);
  const before = installed(parts);
  const after = axes.filter((k) => (k === key ? !before.includes(k) : before.includes(k)));
  for (const p of parts) {
    delete p.stage;
    p.stages = after;
    p[key] = p.seat?.[key] ?? 0;
  }
}

export const exercise = 'Alignment bench';

export function alignmentReport(design, result) {
  const lens = design.elements[0];
  const center = Math.hypot(lens.shiftY ?? 0, lens.shiftZ ?? 0);
  const angle = Math.hypot(lens.tip ?? 0, lens.tilt ?? 0);
  const offset = result.centroid ? Math.hypot(...result.centroid) : result.aligned ? 0 : Infinity;
  const focused =
    result.rms !== null && result.rms <= 0.115 && result.throughput >= 0.99 && offset <= 0.08;
  const done = center <= 0.05 && angle <= 0.05 && focused;
  const missing = installed([lens]).length < axes.length;
  let hint = 'Slide the screen to minimize the RMS spot.';
  if (done) hint = 'Aligned · beam centered and in focus';
  else if (missing) hint = 'Add the missing stages under lens 01.';
  else if (center > 0.05) hint = 'Turn the slide and lift dials to cancel the Y and Z errors.';
  else if (angle > 0.05) hint = 'Turn the angular dials to cancel tip and tilt.';
  else if (result.throughput < 0.99) hint = 'Reduce clipping to transmit at least 99% of the beam.';
  else if (offset > 0.08) hint = 'Center the beam on the screen.';
  return { center, angle, offset, focused, done, hint };
}
