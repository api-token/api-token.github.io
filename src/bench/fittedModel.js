import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Path, Shape } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The standalone ELL7/10 exports stop at the PCB. Use the kit's 5 mm
// bracket in the same STEP frame, including the relief under the electronics.
function withBracket(geometry, { bracket: { center, pitch, slotLength }, origin }) {
  const metric = pitch === 25;
  const seat = metric ? 3 : 2.5;
  const layers = [geometry];
  function strip(left, right, start, end, y, depth, holes = []) {
    const shape = new Shape();
    shape.moveTo(left, start);
    shape.lineTo(right, start);
    shape.lineTo(right, end);
    shape.lineTo(left, end);
    shape.closePath();
    shape.holes = holes;
    const layer = new ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    layer.deleteAttribute('uv');
    if (!geometry.hasAttribute('normal')) layer.deleteAttribute('normal');
    layers.push(layer.rotateX(-Math.PI / 2).translate(center, origin[1] + y, 0));
  }
  function slot(z, radius, halfSpan) {
    const path = new Path();
    path.absarc(-halfSpan, z, radius, -Math.PI / 2, Math.PI / 2, true);
    path.absarc(halfSpan, z, radius, Math.PI / 2, -Math.PI / 2, true);
    path.closePath();
    return path;
  }
  const opening = new Path();
  opening.moveTo(-9, -slotLength / 2);
  opening.lineTo(9, -slotLength / 2);
  opening.lineTo(9, slotLength / 2);
  opening.lineTo(-9, slotLength / 2);
  opening.closePath();
  strip(-21.75, 21.75, -20, 20, 0.3, 3.2, [opening]);
  for (const side of [-1, 1]) {
    const screws = [-1, 1].map((sign) => {
      const hole = new Path();
      hole.absarc(sign * pitch * 0.75, side * pitch, metric ? 1.25 : 1.13, 0, 2 * Math.PI, true);
      return hole;
    });
    strip(-21.75, 21.75, side * 20, side * 31.5, 0, seat, [
      ...screws,
      slot(side * pitch, 3.3, 2.2),
    ]);
    for (const sign of [-1, 1])
      strip(sign * 7.5, sign * 21.75, side * 22.5, side * 31.5, seat, 5 - seat, [
        screws[sign < 0 ? 0 : 1],
      ]);
  }
  return mergeGeometries(layers);
}

// The converter writes complete STEP solids in order. The first solid ends
// at the seating plane. The screws after the seats project through that plane.
function seatsOnly({ geometry, info }, { origin, rotateX }) {
  const side = rotateX ? -1 : 1;
  const plane = origin[1];
  const board = info.bodies[0];
  if (Math.abs((rotateX ? board.min : board.max)[1] - plane) > 0.001)
    throw Error('Unexpected reference board in ' + info.code);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    if ((positions.getY(i) - plane) * side <= 0.001) continue;
    const first = Math.floor(i / 3) * 9;
    const seats = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes))
      seats.setAttribute(name, new BufferAttribute(attribute.array.subarray(first), 3));
    return seats;
  }
  throw Error('Missing kinematic seats in ' + info.code);
}

// The SM1D25 export has its leaves at one fixed opening. The housing and
// rings come first and stay outside the Ø25 mm bore around the Z axis.
function withoutLeaves({ geometry, info }, { origin: [x, y] }) {
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    if (Math.hypot(positions.getX(i) - x, positions.getY(i) - y) >= 12.4) continue;
    const end = Math.floor(i / 3) * 9;
    const housing = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes))
      housing.setAttribute(name, new BufferAttribute(attribute.array.subarray(0, end), 3));
    return housing;
  }
  throw Error('Missing iris leaves in ' + info.code);
}

export function fittedModel(model, part) {
  if (!part?.bracket && !part?.referenceBoard && part?.head !== 'iris') return;
  const geometry = part.bracket
    ? withBracket(model.geometry, part)
    : part.referenceBoard
      ? seatsOnly(model, part)
      : withoutLeaves(model, part);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const info = { ...model.info, min: min.toArray(), max: max.toArray() };
  model.geometry.addEventListener('dispose', () => geometry.dispose());
  return { geometry, info, origin: part.origin };
}
