// The course of TIDEFALL (폭포와 바다), as it was laid out by hand (meadowLine.js has what each of these means). The place is its own (tideLand.js); tools/racer-map-bake.mjs
// lays the way into it and writes tideData.js. No three.js here.
//
//   the cliff-top → down beside the great falls, and off the edge, out over the sea → the long glide round the rocks →
//   along the sands, an S to slide through → under the wood, and up again
export const DS = 8, HALF = 30, WIDE = 0, BEND = 68;
export const CTRL = [
  [-650, -680], [-330, -660], [-60, -560, 28], [100, -380, 25], [175, -200, 23], [300, -95, 22], [430, -95, 22], [560, -160, 30], [760, -330, 34],
  [1010, -500, 34], [1320, -440, 32], [1500, -190, 30], [1400, 100, 25], [1200, 270, 21], [950, 300, 21], [740, 350, 23], [590, 480, 28], [420, 590, 28],
  [230, 500, 24], [30, 430, 23], [-130, 550, 25], [-90, 760, 28], [130, 890, 32], [200, 1140, 34], [-10, 1395, 34], [-310, 1480, 34], [-620, 1370, 34],
  [-760, 1090, 32], [-650, 800, 30], [-760, 590, 28], [-940, 440, 25], [-1020, 250, 21], [-930, 60, 20], [-880, -150, 21], [-980, -380, 24], [-910, -600, 27],
];
export const LIE = { beside: 46, slope: 0.24, smooth: 60 };
/** up on the falls' tableland and down beside them: x, z, how high it lies there; and where it breaks off (the land there is no longer asked) */
export const LIFT = [[-60,-560,0],[85,-400,47],[200,-170,42],[330,-95,32],[425,-95,32]], DROP = [440,-95];
export const JUMPS = [[428, -95, 4, 60, 30], [960, 300, 6, 60, 4]];
/** x, z by the way; which side of its middle; how big; what (1: rock, 3: a stem) */
export const EDGE = 0.72, ROCKS = [
  [820, -370, 1, 5, 1], [1160, -430, -1, 5.5, 1], [1420, -250, 1, 4.5, 1], [420, 590, -1, 4, 1], [160, 1000, 1, 5, 1], [-170, 1390, -1, 5.5, 1], [-660, 1210, 1, 5, 1], [-680, 900, -1, 4, 1],
];
export const SLIP = 0.4;
/** at: how far round (0..1) */
export const SECTORS = [
  { at: 0, name: 'CLIFF WALK', tint: 0x4df3ff }, { at: 0.1, name: 'FALLS EDGE', tint: 0xb6fff0 }, { at: 0.16, name: 'OPEN WATER', tint: 0x6fa8ff }, { at: 0.34, name: 'SAND BAR', tint: 0xb6fff0 }, { at: 0.43, name: 'SHORE S', tint: 0x4df3ff }, { at: 0.56, name: 'ROCK GARDEN', tint: 0x6fa8ff }, { at: 0.74, name: 'FERN CLIMB', tint: 0xb6fff0 }, { at: 0.88, name: 'HIGH SHORE', tint: 0x4df3ff },
];
export const LOOK = { arrow: [1.6,0.55,0.3], byDay: true, dust: 0xd9c9a0 };
