// The course of CANOPY SPLIT (숲과 정글), as it was laid out by hand (meadowLine.js has what each of these means). The place is its own (canopyLand.js); tools/racer-map-bake.mjs
// lays the way into it and writes canopyData.js. No three.js here.
//
//   under the great trees, bend after bend to one beat → the first split, short and narrow or round about → the lake's loop →
//   the second → leaps over the brook and the cove → the third, and home
export const DS = 7, HALF = 23, WIDE = 7, BEND = 58;
export const CTRL = [
  [-840, 331, 25], [-663, 287, 25], [-498, 354, 24], [-342, 431, 23], [-188, 365, 22], [-44, 276, 22], [99, 342, 22], [243, 420, 23], [387, 342, 32],
  [530, 260, 38], [694, 310, 32], [785, 437, 27], [780, 631, 24], [817, 801, 23], [929, 873, 24], [1072, 774, 24], [1072, 597, 22], [994, 443, 20],
  [1039, 276, 20], [1161, 144, 22], [1171, -22, 24], [1072, -154, 22], [1061, -321, 24], [1150, -464, 32], [1171, -641, 38], [1050, -796, 34], [873, -863, 24],
  [707, -796, 20], [553, -796, 20], [420, -895, 21], [266, -918, 22], [133, -829, 20], [-11, -796, 20], [-133, -884, 22], [-276, -918, 24], [-409, -818, 22],
  [-498, -675, 20], [-652, -630, 22], [-807, -707, 32], [-973, -707, 38], [-1083, -574, 32], [-1050, -409, 22], [-939, -287, 20], [-950, -133, 20], [-1072, -22, 20],
  [-1106, 144, 22], [-994, 287, 25],
];
export const LIE = { beside: 26, slope: 0.18, smooth: 60, cap: 34 };
export const JUMPS = [[-443, -762, 4, 44, 3], [1106, -105, 4, 44, 3]];
/** x, z by the way; which side of its middle; how big; what (1: rock, 3: a stem) */
export const EDGE = 0.8, ROCKS = [
  [-705, 292, -1, 1.9, 3], [-510, 348, 1, 1.9, 3], [-265, 408, -1, 1.9, 3], [8, 289, 1, 1.9, 3], [257, 419, 1, 1.9, 3], [1077, 621, -1, 1.9, 3], [788, 710, 1, 1.9, 3], [1086, 704, -1, 1.9, 3], [781, 825, -1, 1.9, 3],
  [1012, 354, 1, 1.7, 3], [1180, 38, -1, 1.9, 3], [1019, -817, -1, 1.9, 3], [805, -842, -1, 1.9, 3], [553, -796, 1, 1.7, 3], [243, -910, -1, 1.9, 3], [-312, -903, -1, 1.9, 3], [-586, -636, 1, 1.7, 3], [-933, -191, 1, 1.7, 3],
  [-1107, 79, 1, 1.7, 3],
];
/** what parts the way in two: from here to there; from so far left of the middle to so far (m); which side the quick line takes (1: the left); and how high that side climbs */
export const ISLES = [{ from: [310, 396], to: [523, 261], lo: -8, hi: 6, main: -1 },
  { from: [1122, -420], to: [1028, -812], lo: -7, hi: 7, main: -1 },
  { from: [-785, -696], to: [-1088, -553], lo: -6, hi: 8, main: 1 }];
export const SLIP = 0.3;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'FIRST BEAT', tint: 0xb6ff5c }, { at: 0.16, name: 'FIG SPLIT', tint: 0xf0ff9a }, { at: 0.25, name: 'LAKE LOOP', tint: 0x5cffb0 }, { at: 0.44, name: 'ROOT SPLIT', tint: 0xf0ff9a }, { at: 0.53, name: 'SECOND BEAT', tint: 0xb6ff5c }, { at: 0.73, name: 'MOSS SPLIT', tint: 0xf0ff9a }, { at: 0.85, name: 'FERN HOLLOW', tint: 0x5cffb0 },
];
export const LOOK = { arrow: [1.6,0.4,1.1], byDay: true, dust: 0x6f7f4a };
