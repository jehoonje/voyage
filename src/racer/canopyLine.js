// The course of CANOPY SPLIT (숲과 정글), as it was laid out by hand (meadowLine.js has what each of these means). The place is its own (canopyLand.js); tools/racer-map-bake.mjs
// lays the way into it and writes canopyData.js. No three.js here.
//
//   under the great trees, bend after bend to one beat → the first split, short and narrow or round about → the lake's loop →
//   the second → leaps over the brook and the cove → the third, and home
export const DS = 7, HALF = 23, WIDE = 7, BEND = 58;
export const CTRL = [
  [-822, 324, 25], [-649, 281, 25], [-487, 346, 24], [-335, 422, 23], [-184, 357, 22], [-43, 270, 22], [97, 335, 22], [238, 411, 23], [379, 335, 32],
  [519, 254, 38], [679, 303, 32], [768, 428, 27], [763, 617, 24], [799, 784, 23], [909, 854, 24], [1049, 757, 24], [1049, 584, 22], [973, 433, 20],
  [1017, 270, 20], [1136, 141, 22], [1146, -22, 24], [1049, -151, 22], [1038, -314, 24], [1125, -454, 32], [1146, -627, 38], [1027, -779, 34], [854, -844, 24],
  [692, -779, 20], [541, -779, 20], [411, -876, 21], [260, -898, 22], [130, -811, 20], [-11, -779, 20], [-130, -865, 22], [-270, -898, 24], [-400, -800, 22],
  [-487, -660, 20], [-638, -616, 22], [-790, -692, 32], [-952, -692, 38], [-1060, -562, 32], [-1027, -400, 22], [-919, -281, 20], [-930, -130, 20], [-1049, -22, 20],
  [-1082, 141, 22], [-973, 281, 25],
];
export const LIE = { beside: 26, slope: 0.18, smooth: 60, cap: 34 };
export const JUMPS = [[-433, -746, 4, 44, 3], [1082, -103, 4, 44, 3]];
/** x, z by the way; which side of its middle; how big; what (1: rock, 3: a stem) */
export const EDGE = 0.8, ROCKS = [
  [-690, 286, -1, 1.9, 3], [-484, 347, 1, 1.9, 3], [-259, 399, -1, 1.9, 3], [8, 283, 1, 1.9, 3], [251, 410, 1, 1.9, 3], [885, 851, -1, 1.9, 3], [771, 695, 1, 1.9, 3], [1061, 719, -1, 1.9, 3], [764, 807, -1, 1.9, 3],
  [990, 346, 1, 1.7, 3], [1155, 37, -1, 1.9, 3], [997, -799, -1, 1.9, 3], [779, -817, -1, 1.9, 3], [541, -779, 1, 1.7, 3], [238, -890, -1, 1.9, 3], [-305, -884, -1, 1.9, 3], [-573, -622, 1, 1.7, 3], [-913, -187, 1, 1.7, 3],
  [-1081, 65, 1, 1.7, 3],
];
/** what parts the way in two: from here to there; from so far left of the middle to so far (m); which side the quick line takes (1: the left); and how high that side climbs */
export const ISLES = [{ from: [303, 387], to: [512, 255], lo: -8, hi: 6, main: -1 },
  { from: [1098, -411], to: [1006, -795], lo: -7, hi: 7, main: -1 },
  { from: [-768, -681], to: [-1065, -541], lo: -6, hi: 8, main: 1 }];
export const SLIP = 0.3;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'FIRST BEAT', tint: 0xb6ff5c }, { at: 0.16, name: 'FIG SPLIT', tint: 0xf0ff9a }, { at: 0.25, name: 'LAKE LOOP', tint: 0x5cffb0 }, { at: 0.44, name: 'ROOT SPLIT', tint: 0xf0ff9a }, { at: 0.53, name: 'SECOND BEAT', tint: 0xb6ff5c }, { at: 0.73, name: 'MOSS SPLIT', tint: 0xf0ff9a }, { at: 0.85, name: 'FERN HOLLOW', tint: 0x5cffb0 },
];
export const LOOK = { arrow: [1.6,0.4,1.1], byDay: true, dust: 0x6f7f4a };
