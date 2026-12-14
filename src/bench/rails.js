// RLA rail runs along local X. Carriers bear on the upper dovetail surface.
// Use the table counterbores, not the transverse end taps, to locate the rail.
export const rails = {};
for (const metric of [true, false]) {
  const pitch = metric ? 25 : 25.4;
  for (const size of [3, 6, 12, 18, 24]) {
    const code =
      'RLA' +
      (metric ? String(size * 25).padStart(3, '0') + '/M' : String(size).padStart(2, '0') + '00');
    const length = pitch * size;
    const offsets = Array.from({ length: size - 1 }, (_, i) => [pitch * (i + 1 - size / 2), 0]);
    const sockets = [];
    // Starting positions for picking. The actual slide is continuous.
    for (let i = 0; i < size; i++)
      for (const x of i ? [(-i * pitch) / 2, (i * pitch) / 2] : [0])
        sockets.push({
          type: 'dovetail',
          x,
          y: 9.525,
          z: 0,
          label: 'RLA · ' + +x.toFixed(2) + ' mm',
        });
    rails[code] = {
      name: length.toFixed(1) + ' mm dovetail rail',
      kind: 'rail',
      length,
      width: 19.05,
      origin: code === 'RLA1200' ? [2.06362, 12.03291, -12.49949] : [0, -5.08, 0],
      rotationXYZ: [0, 90, 0],
      sockets,
      pattern: {
        offsets,
        thread: metric ? 'M6' : '1/4-20',
        label: offsets.length + ' rail holes · ' + pitch + ' mm pitch',
      },
    };
  }
}
for (const [code, length, origin] of [
  ['RC1', 25.4, [12.7, 5.969, -18.8976]],
  ['RC2', 50.8, [0, 5.969, 12.7]],
  ['RC2/M', 50.8, [25.4, 5.969, 12.7]],
  ['RC4', 15.24, [0, -1.778, -3.0988]],
]) {
  const threads = code === 'RC4' ? ['M4', '8-32'] : ['M6', '1/4-20'];
  const sockets = [{ type: 'counterbore', threads, x: 0, y: 9.525, z: 0, label: 'Center' }];
  if (length === 50.8) {
    const pitch = code === 'RC2' ? 12.7 : 12.4968;
    for (const x of [-pitch, pitch])
      sockets.push({
        type: code === 'RC2' ? '8-32' : 'M4',
        x,
        y: 9.525,
        z: 0,
        label: x < 0 ? 'Left' : 'Right',
      });
  }
  rails[code] = {
    kind: 'carrier',
    name: 'Dovetail rail carrier',
    origin,
    length,
    rest: 5.969,
    sockets,
  };
}
for (const n of [5, 7, 9, 11]) {
  const y = n < 9 ? -16.80383 : -36.80383;
  rails['RCA' + n] = {
    kind: 'carrier',
    name: 'Dovetail rail cage plate',
    origin: [-14.44755, y, 11.9373],
    rotationXYZ: [0, 90, 0],
    length: 8.89,
    rest: 5.461,
    sockets: [],
  };
}

export function carrierJoint(parent, socket, part) {
  if (part.kind !== 'carrier') return null;
  const maximum = (parent.length - part.length) / 2;
  if (Math.abs(socket.x) > maximum) return null;
  return {
    locked: true,
    claims: [],
    span: part.length,
    screw: 'RLA dovetail clamp',
    seat: { ...socket, x: 0 },
    target: socket,
    slide: {
      axis: 'x',
      minimum: -maximum,
      maximum,
      initial: socket.x,
      label: 'Rail position (mm)',
    },
  };
}
