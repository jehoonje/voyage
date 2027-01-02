// The course of ECHO RACER, as it was laid out by hand on the map of the other side: the line its middle follows, round and
// round. tools/racer-course-bake.mjs feels out the land along it (how wide the way is, what stands in it) and writes
// courseData.js, which course.js reads. No three.js here.
//
//   Lens straight → Grove of the Slow Glow → Teal Bay (over the water) → the Bent Stone → the Split Tableland, up its main
//   gorge, off into the north cut → the far dunes → Lantern Wood → the Broken Crowns → Under the Great Caps → round the lens → the Long Arch
export const DS = 8; // m between two samples
export const MAX_HALF = 34; // m: as wide as the way ever is, either side of its middle
/** x, z, and how wide either side at most there (left out: MAX_HALF) */
export const CTRL = [
  [176, 60], [170, 190], [160, 330], [110, 500], [-20, 690], [-210, 850], [-420, 890], [-620, 760], [-800, 590], [-960, 390], [-1085, 210],
  [-1195, 76], [-1254, 6], [-1332, -56], [-1440, -82], [-1552, -58], [-1650, -24], [-1790, -5], [-1888, -20], [-2000, -62], [-2105, -86], [-2200, -84],
  [-2256, -98], [-2282, -130], [-2280, -185], [-2258, -250], [-2210, -316], [-2147, -376], [-2063, -426], [-1984, -488], [-1934, -580], [-1916, -680], [-1904, -762],
  [-1864, -812], [-1790, -838], [-1692, -856], [-1620, -884], [-1560, -918],
  [-1400, -880], [-1130, -745], [-890, -678], [-680, -598], [-460, -560], [-260, -520], [-130, -420], [-130, -310], [-183, -219], [-228, -120], [-210, -45], [-150, -8], [-85, -35],
  [-45, -110], [0, -210], [70, -330], [150, -430], [235, -480], [312, -452], [332, -385], [308, -310], [262, -232], [215, -110],
];
/** the stretches of it, by where they begin (m), as the board names them, and each one's light (track.js) */
export const SECTORS = [
  { at: 0, name: 'LENS STRAIGHT', tint: 'mint' }, { at: 200, name: 'GLOWCAP RUN', tint: 'mint' }, { at: 430, name: 'TEAL BAY', tint: 'mint' }, { at: 1290, name: 'BENT STONE', tint: 'violet' }, { at: 1470, name: 'DUNE SEA', tint: 'violet' },
  { at: 2230, name: 'ECHO GORGE', tint: 'amber' }, { at: 3380, name: 'THE KNUCKLE', tint: 'rose' }, { at: 3560, name: 'NORTH CUT', tint: 'amber' }, { at: 4260, name: 'THE NEEDLE', tint: 'rose' }, { at: 4680, name: 'FAR DUNES', tint: 'violet' },
  { at: 5280, name: 'LANTERN WOOD', tint: 'mint' }, { at: 5560, name: 'BROKEN CROWNS', tint: 'violet' }, { at: 6290, name: 'GREAT CAPS', tint: 'mint' }, { at: 6460, name: 'LENS LOOP', tint: 'mint' }, { at: 7440, name: 'LONG ARCH', tint: 'rose' },
];
/** strips that fling one on: [m along, m off the quick line] */
export const PADS = [[110, 0], [520, 6], [1010, -5], [1560, 8], [1760, -8], [2030, 0], [2720, 0], [3120, 3], [3620, 0], [4180, 0], [4730, 0], [4960, 9], [5190, -9], [5660, 0], [6870, 0], [7620, 0], [7760, 0]];
/** rows of cells of cold light: [m along, m off the quick line, how many (left out: 5)] */
export const CELLS = [[350, 0], [780, -7], [1210, 0, 4], [1880, 10], [2400, 0], [2900, -6], [3230, 4, 4], [3830, 0, 4], [4420, 0, 5], [5060, -10], [5480, 6, 4], [5960, 0], [6330, 0, 3], [6720, 0], [7090, 0, 4], [7460, 0, 4]];
/** arches of light, the first one the start */
export const GATES = [0, 440, 1290, 2240, 3130, 3570, 4270, 4690, 5570, 6300, 6880, 7450];
