// The course of GREEN SWELL (파도치는 초원), as it was laid out by hand (meadowLine.js has what each of these means): MIRROR MEADOW's harder sister. Another of the
// great meadows, and one whose land heaves all the while as they do by day (leaHeave.js): in long waves here, for who goes over them at six
// hundred kilometres an hour. tools/racer-map-bake.mjs lays the way into it and writes swellData.js. No three.js here.
//
//   round the foot of the lone tree's hill, where the land lies still → out on the swell, up along the river → the wood's
//   edge → the cross sea, waves from the side through an S → down the long rollers, from crest to crest → home
export const DS = 7, HALF = 23, WIDE = -3, BEND = 56;
export const CTRL = [
  [-560, 400, 26], [-330, 410, 26], [-110, 350, 25], [110, 300, 24], [280, 190, 23], [340, 20, 22], [280, -160, 22], [120, -290, 22], [-70, -360, 22], [-240, -460, 21], [-330, -620, 21],
  [-240, -780, 22], [-50, -850, 23], [150, -790, 23], [310, -660, 23], [490, -590, 23], [700, -580, 24], [900, -500, 24], [1060, -350, 23], [1110, -150, 22], [1020, 40, 21], [1040, 230, 21], [1160, 390, 22],
  [1160, 580, 22], [1010, 720, 22], [810, 700, 21], [630, 600, 21], [450, 640, 21], [360, 800, 21], [190, 880, 21], [10, 800, 21], [-170, 730, 22], [-340, 810, 22], [-470, 960, 23], [-660, 1030, 23],
  [-860, 950, 23], [-970, 780, 22], [-1090, 600, 22], [-1100, 390, 22], [-960, 250, 23], [-760, 280, 25],
];
export const LIE = { beside: 70, slope: 0.17, smooth: 80 };
export const JUMPS = [];
export const EDGE = 0.84, ROCKS = [
  [300, -200, 1, 2.2, 1], [-294, -718, -1, 2.2, 1], [1072, -328, 1, 2.4, 1], [1110, -201, 1, 2.2, 1], [912, 725, -1, 2.2, 1], [544, 602, 1, 2.2, 1], [-28, 782, 1, 2.2, 1], [-958, 800, -1, 2.4, 1],
];
/** the waves: how long (m), how high (m, from the middle up), how long one takes to go by (s), how far turned from the wind's way (radians). way: the wind's. still: where
 *  they do not reach: round the tree's hill, and about the grid: x, z, m: there none, from there on all of it */
export const SWELL = { waves: [[196, 4.9, 9, 0], [118, 2.3, 6.2, 0.5], [71, 0.55, 4.4, -0.6]], way: [-0.42, 0.907], still: [[0, 0, 200, 420], [-500, 405, 120, 420]], pull: 95 };
export const SLIP = 0.55;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'STILL GREEN', tint: 0x38f5d0 }, { at: 0.07, name: 'LONE TREE', tint: 0xb6ff8a }, { at: 0.19, name: 'RIVER REACH', tint: 0x7ad8ff }, { at: 0.36, name: 'WOODSIDE', tint: 0xb6ff8a }, { at: 0.5, name: 'CROSS SEA', tint: 0xffe27a }, { at: 0.68, name: 'LONG ROLLERS', tint: 0x7ad8ff }, { at: 0.86, name: 'LAST CREST', tint: 0xffe27a },
];
export const LOOK = { arrow: [1.6, 0.6, 0.9], byDay: true, dust: 0x9db36a };
