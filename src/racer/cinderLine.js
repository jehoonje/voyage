// The course of CINDER PULSE (활화산 지대), as it was laid out by hand (meadowLine.js has what each of these means). The place is its own (cinderLand.js); tools/racer-map-bake.mjs
// lays the way into it and writes cinderData.js. No three.js here.
//
//   the ash plain → in between the lava, to and fro, with hardly room for two → up the steep of the cone → over the rim and
//   down → across the burning river, and again → home past the vents, which blow on the beat
export const DS = 7, HALF = 21, WIDE = 2.5, BEND = 36;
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
  [-920, 660, 1, 2.4, 1], [-600, 540, -1, 2, 1], [-400, 505, 1, 2, 1], [-210, 560, -1, 2, 1], [-120, 0, -1, 1.8, 1], [130, -320, 1, 2, 1], [857, -572, -1, 2.4, 1], [980, -360, 1, 2.2, 1], [1160, 20, -1, 2, 1],
  [875, 430, 1, 2, 1], [466, 853, 1, 2, 1], [-192, 984, 1, 2.2, 1], [-570, 980, -1, 2.2, 1], [-1070, 1000, 1, 2.4, 1],
];
/** vents: x, z by the way, how far left of its middle, and when in the beat each blows (s) */
export const JETS = [[-470,480,5,0],[-280,120,-4,1.6],[320,-420,6,0.8],[1060,-100,-6,2.4],[790,620,6,1.2],[330,940,-6,0],[-430,1060,6,2],[-780,920,-6,3]];
export const SLIP = 0.18;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'ASH FLATS', tint: 0x6fe0ff }, { at: 0.1, name: 'BURNING BANK', tint: 0xff6bd6 }, { at: 0.28, name: 'THE STEEP', tint: 0x8fb4ff }, { at: 0.4, name: 'RIM DROP', tint: 0xff6bd6 }, { at: 0.52, name: 'FIRE RIVER', tint: 0x6fe0ff }, { at: 0.66, name: 'SMOKE ROW', tint: 0x8fb4ff }, { at: 0.8, name: 'VENT LINE', tint: 0xff6bd6 },
];
export const LOOK = { arrow: [1.7,1.25,0.25], byDay: true, dust: 0x3c3438 };
