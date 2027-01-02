// The course of CINDER PULSE (활화산 지대), as it was laid out by hand (meadowLine.js has what each of these means). The place is its own (cinderLand.js); tools/racer-map-bake.mjs
// lays the way into it and writes cinderData.js. No three.js here.
//
//   the ash plain → in between the lava, to and fro, with hardly room for two → up the steep of the cone → over the rim and
//   down → across the burning river, and again → home past the vents, which blow on the beat
export const DS = 7, HALF = 21, WIDE = -1, BEND = 36;
export const CTRL = [
  [-1060, 540, 24], [-920, 660, 24], [-740, 650, 23], [-600, 540, 21], [-470, 480, 20], [-340, 530, 20], [-210, 560, 19], [-110, 470, 17], [-160, 340, 15],
  [-290, 260, 15], [-290, 130, 16], [-170, 50, 17], [-70, -50, 17], [-90, -190, 16], [-10, -300, 17], [130, -320, 19], [260, -390, 21], [400, -450, 21],
  [560, -470, 22], [720, -560, 23], [900, -560, 23], [1000, -430, 21], [960, -280, 20], [1010, -140, 20], [1130, -50, 20], [1170, 90, 20], [1080, 220, 19],
  [950, 260, 18], [870, 360, 18], [880, 500, 20], [790, 620, 21], [640, 650, 21], [520, 730, 20], [460, 860, 20], [330, 940, 20], [180, 910, 21],
  [30, 860, 22], [-110, 890, 22], [-210, 1000, 21], [-350, 1070, 21], [-500, 1030, 21], [-630, 930, 21], [-780, 920, 22], [-910, 1000, 22], [-1070, 1000, 22],
  [-1190, 870, 23], [-1180, 680, 24],
];
export const LIE = { beside: 30, slope: 0.26, smooth: 70 };
export const JUMPS = [[1000, -165, 5, 44, 4], [85, 876, 6, 44, 4], [480, -460, 4, 44, 12], [600, 670, 5, 44, 4]];
/** x, z by the way; which side of its middle; how big; what (1: rock, 3: a stem) */
export const EDGE = 0.78, ROCKS = [
  [-598, 539, -1, 2, 1, 0.4], [-386, 510, 1, 2, 1], [-197, 556, -1, 1.9, 1, 0.4], [-14, -298, -1, 2, 1, 0.42], [949, -522, -1, 2, 1, 0.4], [875, -569, -1, 2, 1], [990, -372, 1, 1.9, 1, 0.45], [476, 835, 1, 2, 1, 0.45],
  [-570, 973, -1, 2, 1, 0.45], [-1085, 993, 1, 2.2, 1], [-304, 208, 1, 1.9, 1, 0.45], [-186, 976, -1, 2, 1, 0.5],
];
/** vents: x, z by the way, how far left of its middle, and when in the beat each blows (s) */
export const JETS = [[-470,480,5,0],[-280,120,-4,1.6],[320,-420,6,0.8],[1060,-100,-6,2.4],[790,620,6,1.2],[330,940,-6,0],[-430,1060,6,2],[-780,920,-6,3]];
// What makes it hard (traps.js). NARROW: where it is drawn in: x, z, so many m either way, how wide to either side there
export const NARROW = [[-114, 6, 60, 10], [894, 314, 60, 11]];
/** alleys: from here to there on the inside of a bend (side: 1 the left); m of land between; half as wide as; the mire: from and to, how far along (0..1), and how fast one must be (km/h); strips and stones in it: how far along, and for a stone m off its middle and how big */
export const ALLEYS = [{ from: [1071, -95], to: [961, 254], side: -1, gap: 26, wide: 7, ramp: 190, pool: [0.72,0.79,570], strips: [0.44,0.62], stones: [] },
  { from: [-866, 976], to: [-1167, 651], side: -1, gap: 32, wide: 6.6, ramp: 215, pool: [0.67,0.74,590], strips: [0.34,0.52], stones: [[0.44,-3.8,1.4]] }];
/** what moves: an arm that turns ('spin') or a log that swings ('swing'): x, z by the way, m left of its middle, how far it reaches, s it takes, where it begins, how many arms */
export const MOVERS = [['spin', 73, -313, 0, 12, 4.2, 0], ['spin', 193, 914, 0, 12.5, 5.4, 1, 3]];
/** strips that lead up to something: x, z by the way, m left of its middle; so many m on it stands; how big, and what */
export const BAIT = [[-966, 625, -8, 200, 2.2], [795, 617, 7, 200, 2.2]];
export const SLIP = 0.18;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'ASH FLATS', tint: 0x6fe0ff }, { at: 0.1, name: 'BURNING BANK', tint: 0xff6bd6 }, { at: 0.28, name: 'THE STEEP', tint: 0x8fb4ff }, { at: 0.4, name: 'RIM DROP', tint: 0xff6bd6 }, { at: 0.52, name: 'FIRE RIVER', tint: 0x6fe0ff }, { at: 0.66, name: 'SMOKE ROW', tint: 0x8fb4ff }, { at: 0.8, name: 'VENT LINE', tint: 0xff6bd6 },
];
export const LOOK = { arrow: [1.7,1.25,0.25], byDay: true, dust: 0x3c3438, mire: 'lava', cut: 0x8dffb0, spin: 0x6fd8ff };
