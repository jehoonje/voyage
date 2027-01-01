// The twenty craft of ECHO RACER (우주선 스무 대): what each is called, what it can do, and the one thing only it does. How they
// look and move is craft.js; what the numbers come to at speed is drive.js. No three.js here.
//
//   stats   1 … 10 each, in the order of STATS. They all come to much the same altogether (racer-test.mjs holds them to it): what one has more
//           of in one it has less of in another
//   trait   its own trick: the key drive.js knows it by, and what it does, in a line (Korean: i18n/ko.js)
//   hue     the colour of its light: [the light itself, its warm side] ; size: how big it is beside the others; seat: where its rider sits (craft.js)
export const STATS = ['Grip', 'Handling', 'Acceleration', 'Top speed', 'Braking', 'Cooling', 'Hull'];
export const SUM = [40, 43]; // what the seven may come to

export const SHIPS = [
  { id: 'echo1', name: 'ECHO ONE', hue: [0x8ff7e6, 0xb9a5ff], stats: [6, 6, 6, 6, 6, 6, 6], trait: ['lap', 'Each lap cools the engine and repairs the hull'] },
  { id: 'triplex', name: 'TRIPLEX', hue: [0xffb45e, 0xff6a5e], stats: [5, 4, 6, 10, 4, 6, 6], trait: ['stage', 'Long boosts get even faster'] },
  { id: 'cask', name: 'CASK-9', hue: [0xff7a6b, 0xffc66b], stats: [7, 4, 5, 7, 5, 5, 10], trait: ['heavy', 'Rivals and walls barely slow it'] },
  { id: 'glass', name: 'LAST MINUTE', hue: [0xffe08a, 0xffa4c8], stats: [6, 6, 6, 5, 6, 7, 5], trait: ['last', '+9% top speed on the final lap'] },
  { id: 'caltrop', name: 'CALTROP', hue: [0x7df0a8, 0xd6ff8a], stats: [10, 7, 5, 4, 8, 4, 4], trait: ['feet', 'Drifts through the tightest turns'] },
  { id: 'gemini', name: 'GEMINI LINE', hue: [0x7ec8ff, 0xc4f0ff], stats: [7, 8, 6, 6, 5, 5, 4], trait: ['split', 'Steers just as sharply while boosting'] },
  { id: 'tear', name: 'TEARAWAY', hue: [0x6ff0ff, 0x8aa4ff], stats: [5, 6, 7, 8, 4, 7, 4], trait: ['slick', 'Slipstreams pull it twice as hard'] },
  { id: 'cross', name: 'CROSSWIND', hue: [0xff8ad8, 0xffd0a8], stats: [5, 7, 7, 5, 8, 5, 5], trait: ['mill', 'Drifts charge 60% faster'] },
  { id: 'spore', name: 'CAPSHOT', hue: [0x9dffcf, 0xffc08a], stats: [6, 7, 6, 5, 6, 6, 6], trait: ['cap', 'Bounces off mushrooms unharmed'] },
  { id: 'hexjack', name: 'HEXJACK', hue: [0xc9a4ff, 0x8ff7e6], stats: [7, 7, 6, 4, 6, 5, 7], trait: ['anyway', 'Takes half damage and respawns at once'] },
  { id: 'lean', name: 'LEAN MACHINE', hue: [0xff9ab0, 0xffe0a0], stats: [6, 9, 6, 5, 6, 5, 5], trait: ['lean', 'The sharper it turns, the faster it goes'] },
  { id: 'fold', name: 'HYPERFOLD', hue: [0xa8c8ff, 0xffb0f0], stats: [5, 8, 7, 6, 5, 7, 3], trait: ['glide', 'Long jumps, and faster in the air'] },
  { id: 'horn', name: 'EVENT HORN', hue: [0xb48aff, 0x6ff0ff], stats: [5, 5, 6, 8, 5, 8, 5], trait: ['pull', 'Reaches pickups from twice as far'] },
  { id: 'sine', name: 'SINEWAVE', hue: [0x8affea, 0x8a9dff], stats: [6, 6, 7, 6, 5, 6, 5], trait: ['pulse', 'A free burst every 6 seconds'] },
  { id: 'skip', name: 'SKIPSTONE', hue: [0xd0e4ff, 0x8ff7e6], stats: [5, 7, 6, 7, 6, 5, 5], trait: ['skip', 'Faster over water and after every landing'] },
  { id: 'eight', name: 'FIGURE 8', hue: [0xffd86b, 0xff8ad8], stats: [6, 10, 6, 4, 7, 5, 4], trait: ['sway', 'Quick swings left and right speed it up'] },
  { id: 'six', name: 'SIXPENCE', hue: [0x8fd0ff, 0xd8fff4], stats: [6, 5, 7, 6, 4, 10, 4], trait: ['sinks', 'Cools almost twice as fast'] },
  { id: 'round', name: 'REULEAUX', hue: [0xffa88a, 0xc4a4ff], stats: [8, 5, 7, 6, 6, 4, 6], trait: ['width', 'Boost strips last 60% longer'] },
  { id: 'gyron', name: 'GYRON', hue: [0x6bffd8, 0xffe08a], stats: [8, 8, 5, 5, 7, 4, 5], trait: ['axes', 'Loses no speed in turns'] },
  { id: 'meander', name: 'MEANDER', hue: [0xf0a4ff, 0x7ec8ff], stats: [6, 7, 6, 6, 6, 5, 5], trait: ['both', 'Up to 8% faster when behind'] },
];
export const SHIP = Object.fromEntries(SHIPS.map((s, i) => [s.id, { ...s, n: i }]));
export const shipOf = (id) => SHIP[id] || SHIP.echo1;

/** the chip the winner takes: put in before a race, used up by it; each one 10% faster, and so many at once */
export const CHIP = { name: 'VX-9 OVERCLOCK', k: 0.1, most: 3 };
