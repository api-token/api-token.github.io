const symbols = {
  hardware: 'M4 7L16 2L28 7V17L16 22L4 17ZM4 7L16 12L28 7M16 12V22',
  laser: 'M2 6h16v12H2zM18 10h3v4h-3m3-2h10M5 9v6m3-6v6',
  lens: 'M16 2Q5 12 16 22Q27 12 16 2ZM2 12h28',
  mirror: 'M6 21L25 2M9 22L28 3M2 11h14V2m-3 3 3-3 3 3',
  phase: 'M2 12Q5 1 8 12T14 12M14 3V21M18 3V21M18 12Q21 23 24 12T30 12',
  splitter: 'M6 21L25 2M2 12h28M16 12V2m-3 3 3-3 3 3M27 9l3 3-3 3',
  polarizer: 'M16 2a10 10 0 1 0 .01 0M6 13l11-11M8 18 22 4M12 21 25 8m-8 14 9-9',
  detector: 'M3 4h26v16H3ZM6 15l6-5 4 5 6-8 4 3',
  pbs: 'M6 2h20v20H6ZM6 22 26 2M2 12h28M16 12V2',
  quarter: 'M7 3h18v18H7ZM2 12h9q2-8 5 0t5 0h9',
  half: 'M7 3h18v18H7ZM2 12q3-12 7 0t7 0q3-12 7 0t7 0',
  iris: 'M16 2a10 10 0 1 0 .01 0M16 8a4 4 0 1 0 .01 0M6 12l10-4 7-3m-7 11 9-4m-9 4-7 3',
  stop: 'M19 3h7v18h-7ZM2 12h16m-5-5 5 5-5 5',
};

export const icon = (type) =>
  `<svg width="32" height="24" viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[type]}"/></svg>`;
