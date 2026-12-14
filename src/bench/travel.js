// Carriage motion in each stage's mounting frame: millimetres along x, y
// (up) and z, and degrees about y. The travel axes follow the bearing rails
// and actuators in the Thorlabs CAD. Linear stages are modeled at mid travel.
// Vertical stages are modeled at their lowest position.
const slide = (axis, travel) => ({ axis, min: -travel / 2, max: travel / 2 });
const turn = (range = 360) => ({ axis: 'yaw', min: -range / 2, max: range / 2 });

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
];

// DT25 is posed differently in the metric and imperial exports.
const exceptions = { DT25: [slide('x', 25)] };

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
