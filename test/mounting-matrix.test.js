import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePart } from '../src/bench/layout.js';
import { attach, forBoard, mounts, onBoard, validMount } from '../src/bench/mounts.js';
import { cubeTaps } from '../src/bench/postMounts.js';

// Each row is a pairing a person used to a Thorlabs table would try, with the
// answer the hardware gives. Rows that fail today carry the finding ID as `todo`.
const part = (code, angle = 0) => {
  const cad = { codes: [code] };
  if (cubeTaps.has(code)) cad.taps = [cubeTaps.get(code)];
  return makePart(1, 'hardware', 0, 0, { angle, cad });
};

function build(codes) {
  let p = part(codes[0]);
  for (const code of codes.slice(1)) {
    p = attach(p, part(code));
    assert.ok(p, 'host ' + codes.join(' > ') + ' fails at ' + code);
  }
  return p;
}

// Two-bolt and rectangular stages can need a quarter turn, as in the picker.
function fits(host, code) {
  const base = build(host);
  for (const angle of mounts[code]?.pattern ? [0, 90, -90, 180] : [0]) {
    const next = attach(base, part(code, angle));
    if (next) return validMount(next);
  }
  return false;
}

const board = [
  ['PH40/M', true, 'M6 tapped base'],
  ['TR30/M', true, 'M6 tap under the post'],
  ['BA1S/M', true, 'M6 slot'],
  ['CF125', true, 'M6 / 1/4-20 slot'],
  ['CF125C/M', true, 'captive M6 screw'],
  ['DTS25/M', true, 'four M6 counterbores on a 50 mm square'],
  ['RLA300/M', true, 'M6 counterbores on 25 mm'],
  ['MB1515/M', true, 'M6 corner counterbores on the 25 mm grid'],
  ['KCB1/M', true, 'M6 tap on the cube face'],
  ['PH2', false, '1/4-20 tap does not take an M6 screw'],
  ['CF125C', false, 'captive 1/4-20 screw'],
  ['KM100', false, '#8 / M4 counterbore is too small for M6'],
  ['RLA1200', false, '1/4-20 counterbores on a 1 in pitch'],
  ['PH2E/M', false, 'pedestal base needs a clamping fork'],
  ['MB12', false, 'imperial counterbores on a 1 in pitch'],
];

for (const [code, expected, why] of board)
  test(`board · ${code} · ${expected ? 'fits' : 'rejects'} (${why})`, () => {
    assert.equal(onBoard(forBoard(part(code).cad)), expected);
  });

// [host stack, child, expected, why, todo]
const rows = [
  // Ø12.7 mm TR posts in post holders, metric and imperial alike.
  [['PH40/M'], 'TR30/M', true, 'Ø12.7 post in Ø12.7 clamp'],
  [['PH40/M'], 'TR2', true, 'imperial Ø1/2 in post holder'],
  [['PH2'], 'TR30/M', true, 'metric post in imperial holder'],
  [['PH2E/M'], 'TR30/M', true, 'pedestal post holder'],
  [['UPH2/M'], 'TR30/M', true, 'universal post holder'],
  [['PH40/M'], 'RS50/M', false, 'Ø25 pillar shaft'],
  [['PH40/M'], 'MS2R/M', false, 'Ø6 mini post'],
  [['RSH2/M'], 'RS2', true, 'Ø1 pillar in pillar holder'],
  [['RSH2/M'], 'TR30/M', false, 'Ø12.7 post in Ø25 bore'],
  [['MPH25'], 'MS2R/M', true, 'Ø6 mini post in mini holder'],

  // TR post studs: M4 on metric posts, 8-32 on imperial posts.
  [['TR30/M'], 'LMR1/M', true, 'M4 tapped mount on M4 stud'],
  [['TR30/M'], 'FMP1/M', true, 'M4 tapped mount on M4 stud'],
  [['TR30/M'], 'CP33/M', true, 'cage plate M4 tap'],
  [['TR30/M'], 'MS1/M', true, 'stage M4 tap'],
  [['TR30/M'], 'KM100', true, 'cap screw through #8 / M4 counterbore'],
  [['TR30/M'], 'KM100B/M', true, 'platform counterbore on a Ø1/2 post'],
  [['TR30/M'], 'LMR1', false, '8-32 tap on an M4 stud'],
  [['TR30/M'], 'PH40/M', false, 'M6 tap on an M4 stud'],
  [['TR2'], 'LMR1', true, '8-32 tap on 8-32 stud'],
  [['TR2'], 'LMR1/M', false, 'M4 tap on 8-32 stud'],
  [['TR2'], 'KM100', true, 'cap screw through #8 / M4 counterbore'],
  [['TR30/M', 'AS4M8E'], 'LMR1', true, 'AS4M8E turns the M4 stud into 8-32'],

  // Pillar posts and tapped spacers.
  [['RS2P4M'], 'KM100', true, 'M4 tap on the pillar'],
  [['RS50/M'], 'PH40/M', true, 'M6 tap on the pillar'],
  [['RS50/M'], 'LMR1/M', false, 'M4 tap on an M6 tap'],

  // Stages and bases.
  [['DTS25/M'], 'PH40/M', true, 'M6 tap on the stage'],
  [['DTS25/M'], 'DTS25/M', true, 'XY stack on the 50 mm square'],
  [['DTS25/M'], 'KM100', false, 'stage top has only M6 taps'],
  [['DTS25/M'], 'BA1S/M', true, 'M6 screw through the slot'],
  [['MS1/M'], 'LMR1/M', true, 'M4 tap on the stage'],
  [['BA1S/M'], 'PH40/M', true, 'M6 cap screw from below'],
  [['BA1S/M'], 'TR30/M', true, 'M6 cap screw into the post'],
  [['BA1S/M'], 'PH2', true, '1/4-20 cap screw through the counterbore'],

  // Clamping forks hold a pedestal against any M6 or 1/4-20 tapped surface.
  [['CF125'], 'PH2E/M', true, 'CF fork on CF pedestal'],
  [['CF125'], 'RSH2/M', false, 'PF pedestal in a CF fork'],
  [['PF175'], 'RSH2/M', true, 'PF fork on PF pedestal'],
  [['MB1015/M'], 'CF125', true, 'fork slot on a breadboard tap'],
  [['DTS25/M'], 'CF125', true, 'fork slot on the stage M6 tap', 'a4'],
  [['DTS25/M'], 'CF125C/M', true, 'captive M6 fork on the stage M6 tap', 'a4'],
  [['KM200B/M'], 'CF125', true, 'fork slot on the platform M6 tap', 'a4'],

  // Dovetail rails and carriers.
  [['RLA300/M'], 'RC1', true, 'carrier on the dovetail'],
  [['RC1'], 'PH40/M', true, 'M6 counterbore from below'],
  [['RC1'], 'LMR1/M', false, 'M4 tap on an M6 counterbore'],

  // 30 mm cage: Ø6 ER rods, 30 mm plates. Ø4 SR rods are 16 mm cage.
  [['CP33/M'], 'ER2', true, 'ER rod in 30 mm plate'],
  [['CP33/M'], 'SR2', false, '16 mm cage rod'],
  [['CP33/M', 'ER2-P4'], 'CP33/M', true, 'plate on rods'],
  [['CP33/M', 'ER2-P4'], 'LCP02/M', true, '30 mm side of the 30–60 adapter'],
  [['CP33/M', 'ER2-P4'], 'SP02', false, '16 mm plate on 30 mm rods'],
  [['PH40/M', 'TR30/M', 'KC1-T/M'], 'ER2', true, '30 mm cage-compatible kinematic mount', 'a2'],
  [['CP33/M', 'ER2-P4'], 'KC1-T/M', true, 'cage mount slides on rods', 'a2'],
  [['CP33/M', 'ER2-P4'], 'CRM1T/M', true, '30 mm cage rotation mount', 'a2'],
  [['CP33/M', 'ER2-P4'], 'CFW6/M', true, '30 mm cage filter wheel', 'a2'],
  [['PH40/M', 'TR30/M', 'KCB1C/M'], 'ER2', true, '30 mm cage cube rod bores', 'a2'],

  // SM lens tube threads.
  [['LMR1/M'], 'SM1L10', true, 'SM1 external into SM1 internal'],
  [['LMR1/M'], 'SM05L10', false, 'SM05 tube in SM1 bore'],
  [['LMR1/M'], 'SM1M10', false, 'internal on both ends'],
  [['SM1L10'], 'SM1L10', true, 'tube to tube'],
  [['PH40/M', 'TR30/M', 'KM100T'], 'SM1L10', true, 'SM1-threaded kinematic mount', 'a1'],
  [['PH40/M', 'TR30/M', 'KS1T'], 'SM1L05', true, 'SM1-threaded precision mount', 'a1'],
  [['PH40/M', 'TR30/M', 'POLARIS-K1T'], 'SM1L10', true, 'SM1-threaded Polaris mount', 'a1'],
  [['PH40/M', 'TR30/M', 'KM05T/M'], 'SM05L10', true, 'SM05-threaded kinematic mount', 'a1'],
  [['PH40/M', 'TR30/M', 'KC1-T/M'], 'SM1L10', true, 'SM1-threaded cage mount', 'a1'],

  // Post-to-post clamps.
  [['PH40/M', 'TR75/M'], 'RA90/M', true, 'right-angle clamp on a Ø1/2 post', 'a3'],
  [['PH40/M', 'TR75/M'], 'SWC/M', true, 'rotating clamp on a Ø1/2 post', 'a3'],
];

for (const [host, child, expected, why, todo] of rows)
  test(
    `${host.join(' > ')} + ${child} · ${expected ? 'fits' : 'rejects'} (${why})`,
    todo ? { todo } : {},
    () => {
      assert.equal(fits(host, child), expected);
    },
  );
