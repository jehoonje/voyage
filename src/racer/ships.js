// The twenty craft of ECHO RACER (우주선 스무 대): what each is called, what it can do, and the one thing only it does. How they
// look and move is craft.js; what the numbers come to at speed is drive.js. No three.js here.
//
//   stats   1 … 10 each, in the order of STATS. They all come to much the same altogether (racer-test.mjs holds them to it): what one has more
//           of in one it has less of in another
//   trait   its own trick: the key drive.js knows it by, its name and a line about it
//   hue     the colour of its light: [the light itself, its warm side] ; size: how big it is beside the others; seat: where its rider sits (craft.js)
export const STATS = ['GRIP', 'HANDLING', 'THRUST', 'TOP SPEED', 'AIR BRAKE', 'COOLING', 'HULL'];
export const SUM = [40, 43]; // what the seven may come to

export const SHIPS = [
  { id: 'echo1', name: 'ECHO ONE', make: 'The one you already fly', kind: 'ALL-ROUNDER', hue: [0x8ff7e6, 0xb9a5ff], stats: [6, 6, 6, 6, 6, 6, 6], trait: ['lap', 'ECHO RETURN', 'Every time you cross the line your engine goes cold and your hull mends.'] },
  { id: 'triplex', name: 'TRIPLEX', make: 'Three drums, each bigger than the last', kind: 'SPRINTER', hue: [0xffb45e, 0xff6a5e], stats: [5, 4, 6, 10, 4, 6, 6], trait: ['stage', 'THIRD STAGE', 'Hold BOOST long enough and the last drum lights: even faster.'] },
  { id: 'cask', name: 'CASK-9', make: 'A barrel that leans on its heavy end', kind: 'BRUISER', hue: [0xff7a6b, 0xffc66b], stats: [7, 4, 5, 7, 5, 5, 10], trait: ['heavy', 'HEAVY ROLLER', 'Rivals bounce off it, and walls cost it little.'] },
  { id: 'glass', name: 'LAST MINUTE', make: 'An hourglass full of star sand', kind: 'CLOSER', hue: [0xffe08a, 0xffa4c8], stats: [6, 6, 6, 5, 6, 7, 5], trait: ['last', 'TURN THE GLASS', 'On the final lap the sand turns: 9% more top speed.'] },
  { id: 'caltrop', name: 'CALTROP', make: 'Four flared feet, always standing', kind: 'GRIPPER', hue: [0x7df0a8, 0xd6ff8a], stats: [10, 7, 5, 4, 8, 4, 4], trait: ['feet', 'FOUR FEET', 'Digs in when it drifts: the tightest slide of them all.'] },
  { id: 'gemini', name: 'GEMINI LINE', make: 'Twin cylinders, the rider in the groove', kind: 'PRECISION', hue: [0x7ec8ff, 0xc4f0ff], stats: [7, 8, 6, 6, 5, 5, 4], trait: ['split', 'SPLIT THRUST', 'Each side pushes for itself: it steers as sharply under BOOST as without.'] },
  { id: 'tear', name: 'TEARAWAY', make: 'A drop lying down, tail to the wind', kind: 'HUNTER', hue: [0x6ff0ff, 0x8aa4ff], stats: [5, 6, 7, 8, 4, 7, 4], trait: ['slick', 'SLIPPERY', 'Slipstreams pull it twice as hard.'] },
  { id: 'cross', name: 'CROSSWIND', make: 'Four drums in a cross', kind: 'DRIFTER', hue: [0xff8ad8, 0xffd0a8], stats: [5, 7, 7, 5, 8, 5, 5], trait: ['mill', 'WINDMILL', 'Drifts wind it up 60% faster.'] },
  { id: 'spore', name: 'CAPSHOT', make: 'A thick cap on a narrow waist', kind: 'WILD CARD', hue: [0x9dffcf, 0xffc08a], stats: [6, 7, 6, 5, 6, 6, 6], trait: ['cap', 'SPRING CAP', 'Bounces off mushrooms unhurt, and is flung on by them.'] },
  { id: 'hexjack', name: 'HEXJACK', make: 'A six-armed jack that never lands wrong', kind: 'SURVIVOR', hue: [0xc9a4ff, 0x8ff7e6], stats: [7, 7, 6, 4, 6, 5, 7], trait: ['anyway', 'ANY WAY UP', 'Knocks cost half, and after a wreck it is back at once.'] },
  { id: 'lean', name: 'LEAN MACHINE', make: 'A stack of discs that will not stand straight', kind: 'CARVER', hue: [0xff9ab0, 0xffe0a0], stats: [6, 9, 6, 5, 6, 5, 5], trait: ['lean', 'ALL THE WAY OVER', 'The harder it leans into a bend, the faster it goes.'] },
  { id: 'fold', name: 'HYPERFOLD', make: 'A saddle cut from a single sheet', kind: 'GLIDER', hue: [0xa8c8ff, 0xffb0f0], stats: [5, 8, 7, 6, 5, 7, 3], trait: ['glide', 'LONG GLIDE', 'Falls slowly off a crest, and flies faster than it drives.'] },
  { id: 'horn', name: 'EVENT HORN', make: 'A throat of night, mouth first', kind: 'COLLECTOR', hue: [0xb48aff, 0x6ff0ff], stats: [5, 5, 6, 8, 5, 8, 5], trait: ['pull', 'GRAVITY WELL', 'Draws in cells of light, and flings off strips, from twice as far.'] },
  { id: 'sine', name: 'SINEWAVE', make: 'A plate with a wave that never stops', kind: 'RHYTHM', hue: [0x8affea, 0x8a9dff], stats: [6, 6, 7, 6, 5, 6, 5], trait: ['pulse', 'RESONANCE', 'Every six seconds the wave reaches the tail: a free push.'] },
  { id: 'skip', name: 'SKIPSTONE', make: 'A pebble worn smooth by a sea of stars', kind: 'SKIMMER', hue: [0xd0e4ff, 0x8ff7e6], stats: [5, 7, 6, 7, 6, 5, 5], trait: ['skip', 'SKIP', 'Quicker over water, and every landing throws it forward.'] },
  { id: 'eight', name: 'FIGURE 8', make: 'Two spheres that share a waist', kind: 'DANCER', hue: [0xffd86b, 0xff8ad8], stats: [6, 10, 6, 4, 7, 5, 4], trait: ['sway', 'SEE-SAW', 'Swing it quickly from one side to the other and it kicks forward.'] },
  { id: 'six', name: 'SIXPENCE', make: 'A sphere with six deep dimples', kind: 'ENDURANCE', hue: [0x8fd0ff, 0xd8fff4], stats: [6, 5, 7, 6, 4, 10, 4], trait: ['sinks', 'SIX SINKS', 'Cools off almost twice as fast: boost, breathe, boost.'] },
  { id: 'round', name: 'REULEAUX', make: 'Four corners, rounded till it rolls', kind: 'STEADY', hue: [0xffa88a, 0xc4a4ff], stats: [8, 5, 7, 6, 6, 4, 6], trait: ['width', 'CONSTANT WIDTH', 'What a strip gives it lasts 60% longer.'] },
  { id: 'gyron', name: 'GYRON', make: 'Three cylinders through one another', kind: 'CORNERING', hue: [0x6bffd8, 0xffe08a], stats: [8, 8, 5, 5, 7, 4, 5], trait: ['axes', 'THREE AXES', 'Turning costs it no speed at all.'] },
  { id: 'meander', name: 'MEANDER', make: 'Two cones, one turned a quarter round', kind: 'COMEBACK', hue: [0xf0a4ff, 0x7ec8ff], stats: [6, 7, 6, 6, 6, 5, 5], trait: ['both', 'BOTH WAYS', 'The further behind, the faster: up to 8%.'] },
];
export const SHIP = Object.fromEntries(SHIPS.map((s, i) => [s.id, { ...s, n: i }]));
export const shipOf = (id) => SHIP[id] || SHIP.echo1;

/** the chip the winner takes: put in before a race, used up by it; each one 10% faster, and so many at once */
export const CHIP = { name: 'VX-9 OVERCLOCK', line: 'Burns out after one event. Each chip: +10% top speed.', k: 0.1, most: 3 };
