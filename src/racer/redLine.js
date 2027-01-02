// The course of REDSTEP (사막과 메사), as it was laid out by hand (meadowLine.js has what each of these means). The place is its own (redLand.js); tools/racer-map-bake.mjs
// lays the way into it and writes redData.js. No three.js here.
//
//   the open desert → into the cleft, winding between its walls → out past the needles, under the arches → the long
//   way round the mesas' feet → and the step: up along the ledge, shorter and narrow, or round beneath it, wide
export const DS = 7, HALF = 27, WIDE = 1.5, BEND = 47;
export const CTRL = [
  [-930, 220, 30], [-800, 20, 30], [-640, -190, 28], [-570, -450, 26], [-600, -700, 28], [-560, -930, 26], [-420, -1060, 23], [-270, -1010, 19], [-170, -880, 17],
  [-150, -720, 16], [-60, -590, 16], [90, -580, 18], [190, -690, 17], [250, -850, 16], [370, -930, 17], [500, -860, 19], [590, -700, 24], [720, -560, 28],
  [930, -560, 28], [1080, -690, 26], [1230, -800, 24], [1390, -740, 23], [1440, -560, 24], [1330, -400, 26], [1180, -250, 27], [1120, -40, 26], [1210, 170, 24],
  [1190, 370, 24], [1040, 500, 24], [985, 690, 24], [1060, 880, 25], [1010, 1080, 26], [820, 1180, 27], [580, 1130, 26], [380, 1010, 25], [180, 960, 26],
  [-30, 1000, 27], [-240, 950, 32], [-430, 890, 48], [-620, 790, 54], [-800, 620, 54], [-890, 430, 42],
];
export const LIE = { foot: 3.5, beside: 15, slope: 0.22, smooth: 70, cap: 24 };
export const JUMPS = [[-610, -620, 5, 50, 4], [1120, -60, 6, 50, 4]];
/** x, z by the way; which side of its middle; how big; what (1: rock, 3: a stem) */
export const EDGE = 0.84, ROCKS = [
  [-640, -190, 1, 3, 1], [-592, -616, -1, 2.8, 1], [860, -560, -1, 3, 1], [1410, -690, 1, 2.8, 1], [1241, -318, 1, 3, 1], [1210, 170, 1, 2.8, 1], [1000, 620, -1, 2.8, 1],
  [1040, 1000, 1, 2.8, 1], [480, 1070, -1, 2.8, 1], [60, 980, 1, 2.8, 1],
];
/** what parts the way in two: from here to there; from so far left of the middle to so far (m); which side the quick line takes (1: the left); and how high that side climbs */
export const ISLES = [{ from: [-400,895], to: [-885,440], lo: -14, hi: 6, main: 1, high: 15 }];
/** rock arches over it: x, z */
export const ARCHES = [[-780,0],[1060,-670],[1195,340],[600,1135]];
export const SLIP = 0.1;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'RED FLATS', tint: 0x45f0ff }, { at: 0.12, name: 'THE CLEFT', tint: 0xff9a5c }, { at: 0.37, name: 'NEEDLE EYE', tint: 0xffd86b }, { at: 0.55, name: 'LONG SHADOW', tint: 0x45f0ff }, { at: 0.72, name: 'WIND GATE', tint: 0xffd86b }, { at: 0.84, name: 'THE STEP', tint: 0xff9a5c },
];
export const LOOK = { arrow: [0.3,1.5,1.6], byDay: true, dust: 0xc9875a };
