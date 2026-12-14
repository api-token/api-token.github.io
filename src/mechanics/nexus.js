// The 116562 cups in the Nexus STEP assemblies are often unnamed. Only simplify
// boards with a complete bore grid and one matching cup per interior position.
export function nexusGrid(info) {
  if (typeof info.code !== 'string' || !/^B\d{4,5}[LTUN]$/.test(info.code)) return;
  const [width, top] = info.max;
  const depth = -info.min[2];
  const pitch = /[TU]$/.test(info.code) ? 25.4 : 25;
  const cols = Math.round(width / pitch);
  const rows = Math.round(depth / pitch);
  if (
    cols < 3 ||
    rows < 3 ||
    Math.abs(width - cols * pitch) > 0.001 ||
    Math.abs(depth - rows * pitch) > 0.001 ||
    info.min[0] !== 0 ||
    info.max[2] !== 0
  )
    return;
  const floor = top - 5;
  const skin = info.bodies.findIndex(
    (b) =>
      b.min[1] === floor &&
      b.max[1] === top &&
      b.min[0] === 0 &&
      b.max[0] === width &&
      b.min[2] === -depth &&
      b.max[2] === 0,
  );
  if (skin < 0) return;
  const bores = info.bores.filter((b) => b.body === skin);
  if (bores.length !== cols * rows) return;
  const radius = bores[0].d / 2;
  if (radius < 2 || radius > 3) return;
  const index = (x, z) => Math.floor(x / pitch) + cols * Math.floor(-z / pitch);
  const seen = new Set();
  for (const { a, b, d } of bores) {
    const [x, y, z] = a;
    if (
      x <= 0 ||
      x >= width ||
      z >= 0 ||
      z <= -depth ||
      Math.abs((x % pitch) - pitch / 2) > 0.001 ||
      Math.abs((-z % pitch) - pitch / 2) > 0.001 ||
      b[0] !== x ||
      b[2] !== z ||
      y !== floor ||
      b[1] < top - 1 ||
      b[1] > top ||
      d !== radius * 2
    )
      return;
    seen.add(index(x, z));
  }
  if (seen.size !== bores.length) return;

  const cups = new Map();
  for (const { min, max } of info.bodies) {
    if (
      min[1] !== floor - 23 ||
      max[1] !== floor ||
      Math.abs(max[0] - min[0] - 22) > 0.01 ||
      Math.abs(max[2] - min[2] - 15.5) > 0.01
    )
      continue;
    const i = index((min[0] + max[0]) / 2, (min[2] + max[2]) / 2);
    if (i < cols || i >= cols * (rows - 1) || i % cols === 0 || i % cols === cols - 1) return;
    if (cups.has(i)) return;
    cups.set(i, { min, max, count: 0 });
  }
  if (cups.size !== (cols - 2) * (rows - 2)) return;
  return { width, depth, pitch, top, floor, radius, cups, index };
}

function inside(v, i, { min, max }) {
  for (let j = i; j < i + 9; j += 3) {
    if (
      v[j] < min[0] - 0.001 ||
      v[j] > max[0] + 0.001 ||
      v[j + 2] < min[2] - 0.001 ||
      v[j + 2] > max[2] + 0.001
    )
      return false;
  }
  return true;
}

export function compactBoard(v, grid) {
  const { width, depth, top, floor, pitch, cups, index } = grid;
  // The exporter writes each solid contiguously. Locate the skin by its height
  // range, keeping the core and frame even where they touch its underside.
  let start = 0,
    end = 0,
    run = 0;
  for (let i = 0; i < v.length; i += 9) {
    if (Math.min(v[i + 1], v[i + 4], v[i + 7]) < floor) run = i + 9;
    else if (i + 9 - run > end - start) {
      start = run;
      end = i + 9;
    }
  }
  const omit = new Uint8Array(v.length / 9);
  let size = 0;
  const rim = new Map();
  for (let i = 0; i < v.length; i += 9) {
    if (i >= start && i < end) {
      omit[i / 9] = 1;
      for (let j = i; j < i + 9; j += 3) {
        const x = v[j],
          z = v[j + 2];
        if (v[j + 1] === top && Math.min(x, width - x, -z, depth + z) < pitch / 4)
          rim.set(x + ',' + z, [x, z]);
      }
      if (rim.size > 256) return;
      continue;
    }
    const low = Math.min(v[i + 1], v[i + 4], v[i + 7]);
    const high = Math.max(v[i + 1], v[i + 4], v[i + 7]);
    if (low >= floor - 23.001 && high <= floor + 0.001) {
      const cup = cups.get(index(v[i], v[i + 2]));
      if (cup && inside(v, i, cup)) {
        omit[i / 9] = 1;
        cup.count++;
        continue;
      }
    }
    size += 9;
  }
  const counts = new Set([...cups.values()].map((c) => c.count));
  if (counts.size !== 1 || counts.has(0) || rim.size < 4 || !size) return;

  // Reuse the convex rounded perimeter of the original skin, with solid caps.
  const angle = ([x, z]) => Math.atan2(z + depth / 2, x - width / 2);
  const points = [...rim.values()].sort((a, b) => angle(a) - angle(b));
  const result = new Float32Array(size + points.length * 36);
  let offset = 0;
  for (let i = 0; i < v.length; i += 9) {
    if (omit[i / 9]) continue;
    for (let j = i; j < i + 9; j++) result[offset++] = v[j];
  }
  for (let k = 0; k < points.length; k++) {
    const [x, z] = points[k],
      [u, w] = points[(k + 1) % points.length];
    result.set([x, top, z, width / 2, top, -depth / 2, u, top, w], offset);
    result.set([x, floor, z, u, floor, w, width / 2, floor, -depth / 2], offset + 9);
    result.set([x, top, z, u, top, w, x, floor, z], offset + 18);
    result.set([u, top, w, u, floor, w, x, floor, z], offset + 27);
    offset += 36;
  }
  return result;
}
