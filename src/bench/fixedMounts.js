export const fixedMounts = {};

for (const suffix of ['', '/M']) {
  const thread = suffix ? 'M6' : '1/4-20';
  const pitch = suffix ? 25 : 25.4;
  const narrow = suffix ? 19 : 19.05;

  fixedMounts['FMB1' + suffix] = {
    kind: 'adapter',
    name: 'Fixed mount rotation baseplate',
    origin: [0, 0, 0],
    pattern: {
      thread,
      offsets: [
        [0, 0],
        [pitch, -pitch],
      ],
      label: 'Pivot and arc slot',
    },
    sockets: [
      [narrow, -14.224],
      [pitch, -20.574],
    ].flatMap(([spacing, z]) =>
      [-1, 1].map((side) => ({
        x: (side * spacing) / 2,
        y: 9.525,
        z,
        type: thread,
        label: spacing + ' mm · ' + (side < 0 ? 'left' : 'right'),
      })),
    ),
  };

  for (const [code, spacing, centerX, y, z] of [
    ['FCPM16', narrow, 0, -26.67, -3.6195],
    ['FCPM30', narrow, 0, 0, 12.827],
    ['FDM12', narrow, 0, 0, 3.6195],
    ['FDM20', narrow, 0, 0, 3.6195],
    ['FDM25', pitch, 0, 0, 12.827],
    ['FDM36', pitch, 0, 0, 12.827],
    ['FLM05', narrow, 15.875, 0, -13.462],
    ['FLM05T', narrow, 15.875, 0, -17.018],
    ['FLM1', narrow, 19.05, 0, -17.399],
    ['FLM1T', narrow, 19.05, 0, -22.352],
    ['FLM2', pitch, 31.75, 0, -20.193],
    ['FLM2T', pitch, 31.75, 0, -24.13],
    ['FLTM1', narrow, 0, -26.67, -5.08],
    ['FMM05F', narrow, 0, -19.05, -3.6195],
    ['FMM05R', narrow, 15.875, 0, -15.494],
    ['FMM1F', narrow, 0, -26.67, -3.6195],
    ['FMM1R', narrow, 19.05, 0, -15.494],
    ['FMM15F', pitch, 0, 0, -12.827],
    ['FMM15R', pitch, 25.4, 0, -22.098],
    ['FMM2F', pitch, 0, 0, -12.827],
    ['FMM2R', pitch, 31.75, 0, -22.098],
    ['FMMP1', narrow, 0, 0, -14.224],
    ['FPM1', narrow, 0, 0, -14.224],
    ['FRM05', narrow, 0, -19.05, -3.6195],
    ['FRM1', narrow, 0, -26.67, -2.04408],
    ['KVM2', pitch, 0, 0, 0.1905],
  ]) {
    fixedMounts[code + suffix] = {
      kind: 'mount',
      name: 'OEM fixed mount',
      origin: [centerX - spacing / 2, y, z],
      rotationXYZ: [0, 0, 0],
      pattern: {
        thread,
        offsets: [
          [0, 0],
          [spacing, 0],
        ],
        label: '2 holes · ' + spacing + ' mm apart',
      },
      sockets: [],
    };
  }
}
