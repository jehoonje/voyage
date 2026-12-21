// The sea floor's fields: continuous noise over the whole sea, the same for everyone (about 0..1). The ground
// (world.js: the reefs' rock heaves up where the reef field runs high) and what grows on it (seaFlora.js) both
// read them, so they live here, apart from either.
import { fbm, vnoise, sstep } from './noise.js';
import { swampCountry } from './swamp.js';

/** how warm and clear the sea is here (0..1), as where coral grows in the real world: the tropics' seas, off hot dry
 *  coasts (the desert's: a Red Sea) and the jungle's — and never off a swamp's muddy, fresh-water-fed shore, nor off
 *  the temperate meadows, forests and mountains. The climate fields are the land's own (world.js sample: t, m),
 *  ~1.5 km across, so the coast beside a reef is the same warm country. */
export function reefWarmth(x, z) {
  // the warmth here and on every side ~200 m off (the least of them): so the country along the shore is warm too
  // (and swamp country nowhere among them)
  let w = warmAt(x, z) * (1 - swampCountry(x, z));
  for (let k = 0; k < 4 && w > 0; k++) w = Math.min(w, warmAt(x + OFF[k][0], z + OFF[k][1]) * (1 - swampCountry(x + OFF[k][0], z + OFF[k][1])));
  return w;
}
const OFF = [[200, 0], [-200, 0], [0, 200], [0, -200]];
function warmAt(x, z) {
  const t = fbm(x * 0.0007 + 50, z * 0.0007 - 80, 3), m = fbm(x * 0.0009 - 200, z * 0.0009 + 130, 3);
  const dry = sstep(0.06, 0.18, t) * sstep(-0.02, -0.12, m); // (world.js weights: the desert's, a little inside it)
  const wet = sstep(0.04, 0.16, t) * sstep(0.06, 0.18, m); // (the jungle's, a little inside it)
  if (dry + wet <= 0) return 0;
  // (and not where the land's climate leans to meadow: neither desert nor jungle nor forest — world.js weights)
  const meadow = (1 - sstep(0.06, 0.22, t) * sstep(0, -0.12, m)) * (1 - sstep(0.02, 0.18, t) * sstep(0.04, 0.2, m)) * (1 - sstep(-0.16, 0, m));
  return Math.max(dry, wet) * (1 - sstep(0.05, 0.3, meadow));
}

/** where reefs are: high in their hearts, low in the sand channels between them (~30 m patches, ragged edges);
 *  only in warm seas (reefWarmth): elsewhere the field stays under the reefs' edge, so no rock heaves up, no coral */
export const reefField = (x, z) => {
  const w = reefWarmth(x, z);
  const f = fbm(x * 0.03 + 11.3, z * 0.03 - 7.7, 3) * 0.55 + 0.5 + vnoise(x * 0.13 - 3, z * 0.13 + 9) * 0.06;
  return f + 0.16 * w - (1 - w) * 0.6; // (in the warm seas, a little more of it: the reefs gathered where they belong)
};
/** seagrass meadows of their own (apart from the reefs' fringes) */
export const meadowField = (x, z) => fbm(x * 0.022 - 41, z * 0.022 + 17, 2) * 0.6 + 0.5;
/** kelp forests */
export const kelpField = (x, z) => fbm(x * 0.018 + 73, z * 0.018 - 29, 2) * 0.6 + 0.5;
/** boulder fields */
export const boulderField = (x, z) => fbm(x * 0.025 - 13, z * 0.025 + 55, 2) * 0.6 + 0.5;
/** anemone beds: where they carpet the reef's rock, crowded together (as in the shallows of a real reef) */
export const anemoneField = (x, z) => fbm(x * 0.07 + 91, z * 0.07 - 37, 2) * 0.6 + 0.5;
/** how much reef can grow at depth d (m): from the shallows down to where the light fails */
export const reefDepth = (d) => sstep(1.3, 3, d) * (1 - sstep(24, 34, d));
export const REEF_AT = 0.56; // the reef field's edge
