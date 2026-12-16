// The sea floor's fields: continuous noise over the whole sea, the same for everyone (about 0..1). The ground
// (world.js: the reefs' rock heaves up where the reef field runs high) and what grows on it (seaFlora.js) both
// read them, so they live here, apart from either.
import { fbm, vnoise, sstep } from './noise.js';

/** where reefs are: high in their hearts, low in the sand channels between them (~30 m patches, ragged edges) */
export const reefField = (x, z) => fbm(x * 0.03 + 11.3, z * 0.03 - 7.7, 3) * 0.55 + 0.5 + vnoise(x * 0.13 - 3, z * 0.13 + 9) * 0.06;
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
