import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { aperturePose, mirrorAdjustment } from './mounts.js';

// The illustrations use these Thorlabs drawing references. The optical
// model still uses the selected mount's seat and clear aperture.
const references = {
  laser: 'LDM635',
  detector: 'DET36A2',
  lens: 'LA1461-A',
  mirror: 'BB1-E02',
  phase: 'EO-PM-NR-C1',
  polarizer: 'LPVISE100-A',
  quarter: 'WPQ10M-633',
  half: 'WPH10M-633',
  splitter: 'BSW10R',
  pbs: 'PBS251',
  iris: 'ID25Z/M',
  stop: 'LB1/M',
};

export function opticalReference({ type, focal, cad }) {
  if (type === 'lens' && focal < 0) return 'LC1120-A';
  if (type === 'mirror' && cad.codes.at(-1).startsWith('LMR')) return 'KM100-E02';
  return references[type];
}

const metal = (color, metalness = 0.6, roughness = 0.32) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
const black = metal(0x292f37);
const graphite = metal(0x46505b);
const matte = metal(0x0c1016, 0.12, 0.7);
const steel = metal(0xc3ced8, 0.78, 0.24);
const brass = metal(0xeeb74c, 0.67);
const red = metal(0xe63927, 0.28);
const lit = new THREE.MeshBasicMaterial({ color: 0xff4229 });
const white = new THREE.MeshBasicMaterial({ color: 0xf5f5ed });
const silver = metal(0xe4f2ff, 0.94, 0.07);
silver.emissive.setHex(0x516170);
const glass = (color, opacity) =>
  new THREE.MeshStandardMaterial({
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    roughness: 0.12,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
const clear = glass(0x9feaff, 0.3);
const film = glass(0x54ddcb, 0.36);
const edge = metal(0x94e6ef, 0.25, 0.15);
const tinted = glass(0x17263f, 0.83);
const violet = glass(0xaf92ff, 0.48);
const amber = glass(0xffcf82, 0.45);

const box = new THREE.BoxGeometry();
const rounded = new RoundedBoxGeometry(1, 1, 1, 2, 0.085);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 48);
const disc = cylinder.clone().rotateZ(-Math.PI / 2);
const plane = new THREE.PlaneGeometry();
const knobIndex = mergeGeometries([
  new THREE.BoxGeometry(0.3, 4, 1.2).translate(-5, 5, 0),
  new THREE.BoxGeometry(10, 0.4, 1.2).translate(0, 7, 0),
]);
const graduations = mergeGeometries(
  Array.from({ length: 36 }, (_, i) =>
    new THREE.BoxGeometry(0.12, 0.32, i % 3 ? 1.5 : 2.6)
      .translate(0, 0, -18.4)
      .rotateX((i * Math.PI) / 18),
  ),
);
const turn = (profile) =>
  new THREE.LatheGeometry(
    profile.map(([r, x]) => new THREE.Vector2(r, x)),
    64,
  ).rotateZ(-Math.PI / 2);
function sleeve(inner, outer) {
  // Duplicate the corners to keep the annular faces flat.
  return turn([
    [inner, -0.5],
    [outer - 0.3, -0.5],
    [outer - 0.3, -0.5],
    [outer, -0.44],
    [outer, 0.44],
    [outer - 0.3, 0.5],
    [outer - 0.3, 0.5],
    [inner, 0.5],
    [inner, 0.5],
    [inner, -0.5],
  ]);
}
const mirrorCell = sleeve(12.7, 16);
const bezel = sleeve(11.46, 15.25);
const dial = sleeve(11.46, 20);
const irisBody = sleeve(12.5, 21.85);
const bnc = sleeve(3.5, 4.8);
const port = sleeve(6.4, 13.1);
const rim = sleeve(11.46, 12.5);
const waveBands = { quarter: metal(0xb49af9), half: metal(0xf7bf63) };
const stripe = sleeve(14.8, 15.4);

// A flat back and a spherical front. Emphasize the sag so the sign is
// visible when the surface catches the room lights.
function lens(sign) {
  const profile = [
    [0, -1.5],
    [12.6, -1.5],
    [12.6, -1.5],
    [12.6, 1.5],
  ];
  for (let i = 16; i >= 0; i--) {
    const r = (12.6 * i) / 16;
    profile.push([r, 1.5 + sign * (Math.sqrt(32 ** 2 - r ** 2) - Math.sqrt(32 ** 2 - 12.6 ** 2))]);
  }
  return turn(profile);
}
const convex = lens(1);
const concave = lens(-1);

// Morph the inner edge of a continuous ring so picking follows the blades
// without introducing seams between leaves.
function diaphragm(radius) {
  const ring = new THREE.RingGeometry(radius, 13, 64, 1, Math.PI / 8);
  // Offset the two rows to give the leaf edges their characteristic slant.
  const positions = ring.attributes.position;
  for (let i = 0; i <= 64; i++) {
    const angle = (i * Math.PI) / 32;
    positions.setXY(i, radius * Math.cos(angle), radius * Math.sin(angle));
  }
  return ring.rotateY(Math.PI / 2).toNonIndexed();
}
const blades = diaphragm(0);
blades.morphAttributes.position = [diaphragm(11.4554).attributes.position];
const colors = [];
for (let i = 0; i < 8; i++) {
  const color = new THREE.Color(i % 2 ? 0x47505a : 0x343c45);
  for (let j = 0; j < 8 * 6; j++) color.toArray(colors, colors.length);
}
blades.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
const bladeFinish = metal(0xffffff);
bladeFinish.side = THREE.DoubleSide;
bladeFinish.vertexColors = true;

// Screen-printed markings share one texture per inscription, even while
// dragging a control. Geometry and picking also work without a DOM.
const inks = new Map();
function ink(text) {
  if (!inks.has(text)) {
    const canvas = document.createElement('canvas');
    canvas.width = text.length <= 3 ? 200 : 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f6f6ee';
    ctx.font = 'bold 92px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, 68, canvas.width - 10);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    inks.set(text, new THREE.MeshBasicMaterial({ map, alphaTest: 0.35 }));
  }
  return inks.get(text);
}

// Local +X is the optical normal, +Y is up and -Z is horizontal P.
// Keep the pieces as direct children like STEP meshes for picking, focus,
// ghost previews and framing the entire head in "Inspect in 3D".
export function addOpticalHead(group, part, assembly) {
  const { top, opening } = assembly;
  // Installing the glass keeps the same articulated mount and screw positions.
  const emptyMirror =
    part.type === 'hardware' && top.index > 0 && opening && ['KM100', 'KS1'].includes(top.code);
  const type = emptyMirror ? 'mirror' : part.type;
  if (!references[type]) return false;
  const pose = aperturePose(part.cad, assembly);
  // The dimensions below are in mm at the reference LMR1/M aperture.
  // Keep electronics near their catalog size even on an oversize cell.
  const scale = ['detector', 'phase', 'stop'].includes(type)
    ? Math.min(1, top.part.center / 22)
    : opening / 22.9108;
  const seat = top.part.center / scale;
  const offset = new THREE.Vector3(pose.x, pose.height, pose.z);
  const rotation = pose.rotation;
  function piece(geometry, material, x, y, z, dx = 1, dy = 1, dz = 1, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z).multiplyScalar(scale).applyQuaternion(rotation).add(offset);
    mesh.scale.set(dx, dy, dz).multiplyScalar(scale);
    mesh.rotation.set(rx, ry, rz);
    mesh.quaternion.premultiply(rotation);
    mesh.userData.index = top.index;
    mesh.userData.optic = true;
    mesh.castShadow = mesh.receiveShadow = !material.transparent;
    group.add(mesh);
    return mesh;
  }
  function handle(key, ...args) {
    piece(...args).userData.adjuster = key;
  }
  const tube = (mat, x, radius, length, y = 0, z = 0) =>
    piece(disc, mat, x, y, z, length, radius, radius);
  const upright = (mat, x, y, z, r, h) => piece(cylinder, mat, x, y, z, r, h, r);
  function mark(text, x, y, z, w, h, front = false) {
    if (typeof document === 'undefined') return;
    const m = piece(
      plane,
      ink(text),
      x,
      y,
      z,
      w,
      h,
      1,
      front ? 0 : -Math.PI / 2,
      front ? Math.PI / 2 : 0,
    );
    m.castShadow = m.receiveShadow = false;
    m.raycast = () => {};
  }
  // Integrated heads take the place of the top ring in the view. Keep the
  // contact face on the selected post, including on smaller and larger mounts.
  function foot(bottom, x = 0) {
    if (seat > bottom) upright(black, x, -(seat + bottom) / 2, 0, 6.4, seat - bottom);
  }

  switch (type) {
    case 'laser': {
      // LDM-style shutter, vent slots and power indicator. The window ends
      // precisely at x=0, where the ray tracer launches the beam.
      const on = part.power > 0;
      tube(on ? lit : matte, -0.25, Math.min(opening, part.width) / (2 * scale), 0.5);
      tube(black, -5.25, 11.7, 9.5);
      tube(graphite, -11, 17.6, 2);
      tube(red, -14, 17.8, 4);
      const end = THREE.MathUtils.clamp(128 / scale, 64, 180);
      tube(black, -(end + 16) / 2, 17.6, end - 16);
      tube(graphite, -end - 1.5, 17.7, 3);
      tube(steel, -end - 5, 5, 4, -5, 6);
      tube(matte, -end - 7, 3.6, 1, -5, 6);
      piece(cylinder, brass, -14, 0, 19, 2.3, 8, 2.3, Math.PI / 2);
      for (const x of [-22, -27, -32]) piece(rounded, matte, x, 17.1, 0, 2.5, 1.2, 13);
      mark('LASER', -46, 17.69, 0, 22, 6);
      upright(steel, -end + 5, 17.5, 0, 3.2, 1.2);
      upright(on ? lit : matte, -end + 5, 18.2, 0, 2.5, 0.8);
      if (top.part.head) {
        piece(rounded, black, 0, -(seat + 11) / 2, 0, 10, seat - 11, 12);
        piece(bezel, black, -5, 0, 0, 8);
      }
      return !!top.part.head;
    }
    case 'detector': {
      // Biased Si head, top BNC and battery cap, front sensor and side switch.
      const h = Math.min(25, seat - 5.5);
      piece(rounded, black, -11, 29.65 - h, 0, 20.3, 59.3, 49.8);
      piece(rounded, graphite, -0.8, 29.65 - h, 0, 0.6, 54, 45);
      piece(rounded, black, -0.48, 29.65 - h, 0, 0.3, 53, 44);
      piece(port, black, 0.7, 0, 0, 3);
      tube(brass, -0.2, 6.4, 0.3);
      piece(box, matte, 0, 0, 0, 0.1, 6, 6);
      mark('Si DETECTOR', -0.2, 21, 0, 32, 5, true);
      const y = 59.3 - h;
      upright(steel, -11, y, -8, 6.6, 2);
      piece(bnc, steel, -11, y + 6, -8, 11, 1, 1, 0, 0, Math.PI / 2);
      upright(brass, -11, y + 5, -8, 0.7, 9);
      upright(steel, -11, y + 3.5, 8, 6.5, 7);
      upright(graphite, -11, y + 7, 8, 5.3, 0.4);
      piece(rounded, matte, -11, 16, 25, 8, 12, 2);
      piece(rounded, red, -11, 16, 26, 5, 8, 2);
      piece(rounded, graphite, -6, -(seat + h) / 2, 0, 25, seat - h, 17);
      return true;
    }
    case 'lens':
      piece(part.focal < 0 ? concave : convex, clear, 0, 0, 0);
      return false;
    case 'mirror': {
      // Replace the static top mesh so it cannot obscure the moving plate or knobs.
      const angles = emptyMirror ? (top.travel ?? {}) : part;
      const { pivot, rotation: swing, shift } = mirrorAdjustment(angles, assembly);
      const base = 5.5 - pivot.y;
      function frame(x) {
        piece(rounded, black, x, 1, pivot.z, 7, 45, 11);
        piece(rounded, black, x, pivot.y, 0, 7, 11, 46);
      }
      frame(-13);
      // The head is relative to the reflecting face. The foot stays over
      // the post even on mounts whose face projects ahead of the seat.
      const postX = -(top.part.faceOffset ?? 0) / scale;
      piece(rounded, black, postX / 2 - 4, -base + 3, 0, 21, 6, 15);
      foot(base, postX);
      for (const [axis, y, z, arm] of [
        ['tip', 17, pivot.z, 17 - pivot.y],
        ['tilt', pivot.y, -17, pivot.z + 17],
      ]) {
        const advance = -arm * Math.tan(THREE.MathUtils.degToRad(angles[axis] ?? 0));
        const mmPerTurn = 25.4 / 80;
        const spin = (2 * Math.PI * advance) / mmPerTurn;
        for (const mesh of [
          tube(brass, -15, 3.4, 17, y, z),
          tube(graphite, -27, 7, 10, y, z),
          tube(steel, -31, 7.1, 1, y, z),
          tube(matte, -32, 3, 0.2, y, z),
          piece(knobIndex, white, -27, y, z),
        ]) {
          mesh.userData.adjuster = axis;
          mesh.translateX(advance * scale).rotateX(spin);
        }
      }

      offset.add(shift.applyQuaternion(rotation));
      rotation.multiply(swing);
      frame(-3.8);
      piece(mirrorCell, black, -3.8, 0, 0, 6.5);
      if (!emptyMirror) {
        tube(graphite, -3.3, 12.7, 6.3);
        tube(silver, -0.08, 12.6, 0.16);
      }
      return true;
    }
    case 'phase':
      piece(rounded, brass, 0, -13.1, 0, 66, 4.8, 31.8);
      piece(rounded, black, 0, 2.8, 0, 49, 27, 31.8);
      piece(rounded, brass, 0, 2, 15.95, 46, 25, 0.7);
      piece(cylinder, brass, 0, 6, 20, 3.4, 9, 3.4, Math.PI / 2);
      piece(cylinder, matte, 0, 6, 24.6, 2.5, 0.5, 2.5, Math.PI / 2);
      mark('PHASE', 0, 16.4, 0, 33, 7);
      for (const side of [-1, 1]) {
        tube(graphite, side * 24.5, 6, 0.7);
        tube(matte, side * 25, 4.7, 0.5);
        for (const z of [-10, 10]) {
          upright(matte, side * 28.6, -10.6, z, 2, 0.3);
          upright(steel, side * 17, 16.3, z, 1.2, 0.5);
        }
      }
      foot(15.5);
      return true;
    case 'polarizer':
    case 'quarter':
    case 'half': {
      const polarizer = type === 'polarizer';
      const finish = polarizer ? tinted : type === 'quarter' ? violet : amber;
      const x = (top.part.depth ?? 10) / (2 * scale);
      tube(finish, 0, 12.6, 3.3);
      handle('axis', polarizer ? dial : bezel, black, x + 5, 0, 0, 10);
      handle('axis', rim, steel, x + 10.2, 0, 0, 0.6);
      if (!polarizer) handle('axis', stripe, waveBands[type], x + 1.3, 0, 0, 1.7);
      const r = polarizer ? 20 : 15.25;
      const axis = THREE.MathUtils.degToRad(part.axis);
      for (const side of [-1, 1]) {
        const d = (side * (r + 12)) / 2;
        handle(
          'axis',
          box,
          white,
          x + 10.25,
          d * Math.sin(axis),
          -d * Math.cos(axis),
          0.3,
          1.25,
          r - 12,
          axis,
        );
      }
      if (polarizer) handle('axis', graduations, steel, x + 10.05, 0, 0);
      mark(polarizer ? 'POL' : type === 'quarter' ? 'λ/4' : 'λ/2', x + 6, r + 0.12, 0, 8, 6);
      return false;
    }
    case 'splitter':
      piece(box, film, 0, 0, 0, 1, 25, 36);
      piece(box, edge, 0, 12.5, 0, 1.1, 0.4, 36);
      for (const z of [-17.9, 17.9]) piece(box, edge, 0, 0, z, 1, 25, 0.3);
      piece(rounded, black, 0, -15, 0, 14, 7, 38);
      for (const z of [-13, 13]) tube(steel, 7, 1.5, 1.2, -15, z);
      foot(18.5);
      return true;
    case 'pbs':
      // The diagonal interface, not a cube face, is the splitting plane.
      piece(box, clear, 0, 0, 0, 25.4, 25.4, 25.4, 0, Math.PI / 4);
      piece(box, film, 0, 0, 0, 0.35, 25.4, 35.9);
      piece(box, graphite, 0, 12.73, 0, 0.55, 0.15, 35.9);
      for (const s of [-1, 1]) {
        piece(box, edge, 9 * s, 12.7, -9 * s, 0.35, 0.4, 25.4, 0, Math.PI / 4);
        piece(box, edge, 9 * s, 12.7, 9 * s, 25.4, 0.4, 0.35, 0, Math.PI / 4);
        piece(box, edge, 18 * s, 0, 0, 0.35, 25.4, 0.35);
        piece(box, edge, 0, 0, 18 * s, 0.35, 25.4, 0.35);
      }
      piece(rounded, black, 0, -15, 0, 29, 4.6, 29, 0, Math.PI / 4);
      foot(17.3);
      return true;
    case 'iris': {
      const fraction = Math.min(1, part.opening / opening);
      piece(irisBody, black, 0, 0, 0, 6.4);
      const leaves = piece(blades, bladeFinish, 0, 0, 0);
      leaves.morphTargetInfluences[0] = fraction;
      piece(rim, graphite, 3.2, 0, 0, 0.65, 1.1, 1.1);
      for (let i = 0; i < 6; i++) {
        const t = (i * Math.PI) / 3;
        tube(matte, 3.2, 1.2, 0.3, 16 * Math.sin(t), 16 * Math.cos(t));
      }
      const a = (fraction - 0.5) * 1.9;
      handle('opening', cylinder, steel, 0, 25 * Math.cos(a), 25 * Math.sin(a), 1, 11, 1, a);
      handle('opening', cylinder, graphite, 0, 31 * Math.cos(a), 31 * Math.sin(a), 1.7, 7, 1.7, a);
      foot(21.85);
      return true;
    }
    case 'stop':
      piece(box, steel, 0, 0, 0, 20, 17, 40);
      for (const side of [-1, 1]) {
        piece(box, matte, side * 10.5, 0, 0, 1.3, 17, 36);
        piece(box, black, 0, side * 9, 0, 22.9, 1.2, 43.4);
        upright(steel, 0, 9.8, side * 13, 2.8, 0.8);
      }
      mark('STOP', 0, 9.7, 0, 19, 5);
      foot(9.6);
      return true;
  }
}
