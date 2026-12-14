import { pivots, sag } from './optics.js';
import { positions } from './prescriptions.js';

export function profile(e) {
  const points = [];
  for (const reverse of [false, true]) {
    for (let j = -24; j <= 24; j++) {
      const y = ((reverse ? -j : j) * e.diameter) / 48;
      const x = reverse ? e.thickness + sag(e.r2, y) : sag(e.r1, y);
      points.push([x, y]);
    }
  }
  return points;
}

export function thumbnail(e) {
  const outline = profile(e),
    xs = outline.map((p) => p[0]),
    left = Math.min(...xs),
    width = Math.max(...xs) - left;
  return `<svg viewBox="${left - 1} ${-e.diameter / 2 - 1} ${width + 2} ${e.diameter + 2}" aria-hidden="true"><polygon points="${outline.join(' ')}" fill="currentColor" fill-opacity=".23" stroke="currentColor" vector-effect="non-scaling-stroke"/></svg>`;
}

export function section(svg, elements, result, selected, screen = {}) {
  const width = svg.clientWidth,
    height = svg.clientHeight;
  if (!width || !height) return;
  const x = positions(elements);
  const centers = pivots(elements);
  const diameter = Math.max(...elements.map((e) => e.diameter + 2 * Math.abs(e.shiftY ?? 0)));
  const first = Math.min(result.rays[0].points[0][0], -diameter * 0.45);
  const last = Math.min(result.length + result.plane, result.length + diameter * 3);
  const scale = Math.min((width - 40) / (last - first), (height - 20) / diameter);
  svg.dataset.scale = scale;
  const start = (width - (last - first) * scale) / 2 - first * scale;
  const line = (x, y, u, v, cls) => `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" class="${cls}"/>`;
  const center = height / 2;
  let drawing = line(0, center, width, center, 'axis');
  const interval = 10 ** Math.ceil(Math.log10(6 / scale));
  for (let j = 0; j < width / scale / interval + 1; j++) {
    const u = start + interval * scale * (j - Math.floor(start / (scale * interval)));
    drawing += line(u, center - 3, u, center + 3, 'tick');
  }
  drawing += `<g transform="translate(${start} ${center}) scale(${scale})">`;
  for (const [i, e] of elements.entries()) {
    const pivot = centers[i] - x[i];
    drawing += `<polygon transform="translate(${x[i] + pivot} ${e.shiftY ?? 0}) rotate(${e.tip ?? 0}) scale(${Math.cos(((e.tilt ?? 0) * Math.PI) / 180)} 1) translate(${-pivot} 0)"  class="outline ${selected === i ? 'chosen' : ''}" data-lens="${i}" points="${profile(e).join(' ')}"/>`;
  }
  for (const [k, ray] of result.rays.entries()) {
    if (result.spots ? k % 8 : k % 2) continue;
    for (const sign of result.spots || k === 0 ? [1] : [1, -1]) {
      drawing += `<polyline class="trace" points="${ray.points.map(([x, y]) => [x, sign * y]).join(' ')}"/>`;
    }
  }
  const plane = result.length + result.plane;
  drawing +=
    line(
      plane,
      (screen.shiftY ?? 0) - diameter * 0.32,
      plane,
      (screen.shiftY ?? 0) + diameter * 0.32,
      'image-plane',
    ) + '</g>';
  const unit = interval * scale > 30 ? interval : interval * 5;
  drawing += line(8, height - 8, 8 + unit * scale, height - 8, 'image-plane');
  drawing += `<text x="8" y="${height - 14}">${unit} mm</text>`;
  svg.innerHTML = drawing;
}

export function spot(svg, result, target = false) {
  const [cy, cz] = target ? [0, 0] : (result.centroid ?? [0, 0]);
  const points = result.spots
    ? result.spots.map(([y, z]) => [1000 * (z - cz), 1000 * (cy - y)])
    : result.spotRadii.map((r, i) => [
        1000 * r * Math.cos(i * 2.399963),
        1000 * r * Math.sin(i * 2.399963),
      ]);
  const radii = points.map(([x, y]) => Math.hypot(x, y));
  const maximum = Math.max(1, ...radii);
  const unit = 10 ** Math.floor(Math.log10(maximum));
  const limit = Math.ceil(maximum / unit) * unit;
  let marks =
    '<path d="M-55 0H55M0 -55V55" class="axis"/><circle r="50" class="ring"/><circle r="25" class="ring"/>';
  if (target) marks += `<circle r="${(45 * 80) / limit}" stroke="#8ef1ca" opacity=".8" fill="none"/>`;
  const dots = points.map(([x, y]) => 'M' + (45 * x) / limit + ' ' + (45 * y) / limit + 'h.01').join('');
  svg.innerHTML =
    marks +
    `<path d="${dots}" stroke="var(--laser)" stroke-width="1.4" stroke-linecap="round" opacity=".87"/>`;
  return radii.length ? (limit >= 1000 ? limit / 1000 + ' mm' : limit + ' µm') : 'No rays';
}
