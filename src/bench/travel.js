// Carriage motion in each stage's mounting frame: millimetres along x, y
// (up) and z, and degrees about y (yaw), z (pitch) and x (roll).
// Linear travel follows the rails and actuators in the Thorlabs CAD.
// Linear stages start at mid travel and vertical stages at their lowest position.
const slide = (axis, travel) => ({ axis, min: -travel / 2, max: travel / 2 });
const tilt = (axis, limit) => ({ axis, min: -limit, max: limit });
const turn = (range = 360) => tilt('yaw', range / 2);

const families = [
  [/^MS1$/, [slide('z', 6.4)]],
  [/^MS1S$/, [slide('z', 6.5)]],
  [/^DT12V?$/, [slide('x', 12.7)]],
  [/^DTS25V$/, [slide('x', 25)]],
  [/^DTS?25$/, [slide('z', 25)]],
  [/^DTS50V?$/, [slide('z', 50)]],
  [/^LNR25(?:D|M|ZFS)$/, [slide('z', 25)]],
  [/^M30X$/, [slide('z', 30)]],
  [/^M30XY$/, [slide('x', 30), slide('z', 30)]],
  [/^MT1[AB]?$/, [slide('z', 12.7)]],
  [/^PT1[AB]?$/, [slide('z', 25)]],
  [/^LT1$/, [slide('z', 50)]],
  [/^LX(?:10|410V)$/, [slide('x', 25)]],
  [/^LX20$/, [slide('x', 25), slide('z', 25)]],
  [/^XRN?25[CPX]$/, [slide('x', 25)]],
  [/^XR50[CP]$/, [slide('x', 50)]],
  [/^XRNV1$/, [{ axis: 'y', min: 0, max: 9 }]],
  [/^XRV1$/, [{ axis: 'y', min: 0, max: 14 }]],
  [/^XYR1$/, [slide('x', 12.7), slide('z', 12.7), turn()]],
  [/^(?:RP01|RP005|RP03|QRP02|PR01|XRR1|XRNR1)$/, [turn()]],
  [/^PR005$/, [turn(12)]],
  // Illustrative fine travel, not manufacturer limits. Single-axis platforms
  // pitch in their mounting frame. Turn the base 90° to tip across the bench.
  [/^TTR001$/, [tilt('pitch', 2), tilt('roll', 2), tilt('yaw', 5)]],
  [/^(?:GNL10|GNL18|XRNG1|XRNG2)$/, [tilt('pitch', 5)]],
  [/^(?:GNL20|XRNG-K1)$/, [tilt('pitch', 5), tilt('roll', 5)]],
];

// DT25 is posed differently in the metric and imperial exports.
const exceptions = { DT25: [slide('x', 25)] };
for (const code of ['KM05', 'KM05/M', 'KM100', 'KM200', 'KS1', 'POLARIS-K1'])
  exceptions[code] = [tilt('tip', 3), tilt('tilt', 3)];

export function motions(code) {
  if (typeof code !== 'string') return [];
  if (Object.hasOwn(exceptions, code)) return exceptions[code];
  const family = code.replace(/\/M(?=$|-)/, '').replace(/-Z\d$/, '');
  return families.find(([pattern]) => pattern.test(family))?.[1] ?? [];
}

export function validTravel(code, travel) {
  if (travel === null) return true;
  if (!travel || typeof travel !== 'object' || Array.isArray(travel)) return false;
  const axes = motions(code);
  const keys = Object.keys(travel);
  return (
    keys.length > 0 &&
    keys.every((key) => {
      const range = axes.find((m) => m.axis === key);
      const value = travel[key];
      return range && Number.isFinite(value) && value >= range.min && value <= range.max;
    })
  );
}
