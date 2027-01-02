// The course of GREEN SWELL (파도치는 초원), as it was laid out by hand (meadowLine.js has what each of these means): MIRROR MEADOW's harder sister. Another of the
// great meadows, and one whose land heaves all the while as they do by day (leaHeave.js): in long waves here, for who goes over them at six
// hundred kilometres an hour. tools/racer-map-bake.mjs lays the way into it and writes swellData.js. No three.js here.
//
//   round the foot of the lone tree's hill, where the land lies still → out on the swell, up along the river → the wood's
//   edge → the cross sea, waves from the side through an S → down the long rollers, from crest to crest → home
export const DS = 7, HALF = 23, WIDE = -6, BEND = 56;
export const CTRL = [
  [-560, 400, 26], [-330, 410, 26], [-110, 350, 25], [110, 300, 24], [280, 190, 23], [340, 20, 22], [280, -160, 22], [120, -290, 22], [-70, -360, 22], [-240, -460, 21], [-330, -620, 21],
  [-240, -780, 22], [-50, -850, 23], [150, -790, 23], [310, -660, 23], [490, -590, 23], [700, -580, 24], [900, -500, 24], [1060, -350, 23], [1110, -150, 22], [1020, 40, 21], [1040, 230, 21], [1160, 390, 22],
  [1160, 580, 22], [1010, 720, 22], [810, 700, 21], [630, 600, 21], [450, 640, 21], [360, 800, 21], [190, 880, 21], [10, 800, 21], [-170, 730, 22], [-340, 810, 22], [-470, 960, 23], [-660, 1030, 23],
  [-860, 950, 23], [-970, 780, 22], [-1090, 600, 22], [-1100, 390, 22], [-960, 250, 23], [-760, 280, 25],
];
export const LIE = { beside: 70, slope: 0.17, smooth: 80 };
export const JUMPS = [];
export const EDGE = 0.84, ROCKS = [
  [294, -138, 1, 2.2, 1], [89, -819, 1, 2.4, 1, 0.3], [1095, -271, 1, 2.4, 1, 0.5], [528, 606, 1, 2.2, 1, 0.64], [304, 842, -1, 2.2, 1, 0.3], [-1105, 405, -1, 2.4, 1, 0.62], [895, -503, -1, 2.2, 1, 0.45], [1023, 29, 1, 2.2, 1, 0.6],
  [-598, 1021, 1, 2.4, 1, 0.6],
];
/** the waves: how long (m), how high (m, from the middle up), how long one takes to go by (s), how far turned from the wind's way (radians). way: the wind's. still: where
 *  they do not reach: round the tree's hill, and about the grid: x, z, m: there none, from there on all of it */
export const SWELL = { waves: [[196, 4.9, 9, 0], [118, 2.3, 6.2, 0.5], [71, 0.55, 4.4, -0.6]], way: [-0.42, 0.907], still: [[0, 0, 200, 420], [-500, 405, 120, 420]], pull: 95 };
// What makes it hard (traps.js). NARROW: where it is drawn in: x, z, so many m either way, how wide to either side there
export const NARROW = [[13, 801, 70, 10]];
/** alleys: from here to there on the inside of a bend (side: 1 the left); m of land between; half as wide as; the mire: from and to, how far along (0..1), and how fast one must be (km/h); strips and stones in it: how far along, and for a stone m off its middle and how big */
export const ALLEYS = [{ from: [1120, 329], to: [729, 653], side: -1, gap: 40, wide: 7.5, ramp: 235, pool: [0.62,0.68,580], strips: [0.34,0.53], stones: [] }];
/** what moves: an arm that turns ('spin') or a log that swings ('swing'): x, z by the way, m left of its middle, how far it reaches, s it takes, where it begins, how many arms */
export const MOVERS = [['spin', 510, -587, 0, 11, 5, 0], ['spin', -997, 743, 0, 10.5, 4.4, 1]];
/** strips that lead up to something: x, z by the way, m left of its middle; so many m on it stands; how big, and what */
export const BAIT = [[-234, 388, 9, 200, 2.4], [97, -302, -8, 210, 2.4]];
export const SLIP = 0.55;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'STILL GREEN', tint: 0x38f5d0 }, { at: 0.07, name: 'LONE TREE', tint: 0xb6ff8a }, { at: 0.19, name: 'RIVER REACH', tint: 0x7ad8ff }, { at: 0.36, name: 'WOODSIDE', tint: 0xb6ff8a }, { at: 0.5, name: 'CROSS SEA', tint: 0xffe27a }, { at: 0.68, name: 'LONG ROLLERS', tint: 0x7ad8ff }, { at: 0.86, name: 'LAST CREST', tint: 0xffe27a },
];
export const LOOK = { arrow: [1.6, 0.6, 0.9], byDay: true, dust: 0x9db36a, mire: 'water', cut: 0xffb347, spin: 0xff4f8a };
