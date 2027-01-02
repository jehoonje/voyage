// The course of CANOPY SPLIT (숲과 정글), as it was laid out by hand (meadowLine.js has what each of these means). The place is its own (canopyLand.js); tools/racer-map-bake.mjs
// lays the way into it and writes canopyData.js. No three.js here.
//
//   under the great trees, bend after bend to one beat → the first split, short and narrow or round about → the lake's loop →
//   the second → leaps over the brook and the cove → the third, and home
export const DS = 7, HALF = 23, WIDE = 3, BEND = 58;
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
  [-328, 430, 1, 1.9, 3, 0.4], [267, 416, 1, 1.9, 3, 0.45], [624, 274, 1, 1.9, 3, 0.45], [788, 713, 1, 1.9, 3, 0.4], [864, 849, -1, 1.9, 3], [1176, -616, -1, 1.9, 3, 0.45], [-933, -192, 1, 1.9, 3], [-1107, 81, 1, 1.9, 3, 0.5],
];
/** what parts the way in two: from here to there; from so far left of the middle to so far (m); which side the quick line takes (1: the left); and how high that side climbs */
export const ISLES = [{ from: [310, 396], to: [523, 261], lo: -8, hi: 6, main: -1 },
  { from: [-785, -696], to: [-1088, -553], lo: -6, hi: 8, main: 1 }];
// What makes it hard (traps.js). NARROW: where it is drawn in: x, z, so many m either way, how wide to either side there
export const NARROW = [[1119, -731, 330, 17], [-33, 276, 60, 13], [995, 400, 60, 13], [595, -787, 60, 13], [304, -922, 60, 13]];
/** alleys: from here to there on the inside of a bend (side: 1 the left); m of land between; half as wide as; the mire: from and to, how far along (0..1), and how fast one must be (km/h); strips and stones in it: how far along, and for a stone m off its middle and how big */
export const ALLEYS = [{ from: [1098, -385], to: [774, -825], side: 1, gap: 40, wide: 8, ramp: 235, pool: [0.68,0.74,640], strips: [0.36,0.57], stones: [], what: 3 }];
/** what moves: an arm that turns ('spin') or a log that swings ('swing'): x, z by the way, m left of its middle, how far it reaches, s it takes, where it begins, how many arms */
export const MOVERS = [['swing', -33, 276, 0, 9.5, 3.6, 0], ['swing', 995, 400, 0, 9.5, 3.4, 1], ['swing', 595, -787, 0, 9.5, 3.2, 3], ['swing', 304, -922, 0, 9.5, 3.5, 2]];
/** strips that lead up to something: x, z by the way, m left of its middle; so many m on it stands; how big, and what */
export const BAIT = [[-730, 300, 7, 190, 1.9, 3], [1067, 241, -7, 200, 1.9, 3]];
export const SLIP = 0.3;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'FIRST BEAT', tint: 0xb6ff5c }, { at: 0.16, name: 'FIG SPLIT', tint: 0xf0ff9a }, { at: 0.25, name: 'LAKE LOOP', tint: 0x5cffb0 }, { at: 0.44, name: 'ROOT SPLIT', tint: 0xf0ff9a }, { at: 0.53, name: 'SECOND BEAT', tint: 0xb6ff5c }, { at: 0.73, name: 'MOSS SPLIT', tint: 0xf0ff9a }, { at: 0.85, name: 'FERN HOLLOW', tint: 0x5cffb0 },
];
export const LOOK = { arrow: [1.6,0.4,1.1], byDay: true, dust: 0x6f7f4a, mire: 'bog', cut: 0xffc04a, spin: 0xffb02e };
