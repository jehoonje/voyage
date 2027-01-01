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
