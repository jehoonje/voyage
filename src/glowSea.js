// The glowing sea (빛나는 바다): on dark nights, where the water is stirred — a wave breaking on the beach, the foam on
// a crest, a boat's wake, a swimmer's arms — it lights up blue. Tiny drifting creatures (dinoflagellates) make a
// flash of light when the water shears them, so only moving water shines, and only by night, when it can be seen.
// They gather in some bays more than others and drift with the season: so the glow is patchy along the coasts, a
// little everywhere and bright in some places, and some nights (a glowing tide, the same for everyone) much brighter.
// Warm seas glow more. No three.js here: the shaders read ATMOS.glow (atmos.js), set from here each frame.
import { vnoise, sstep, hash2 } from './noise.js';
import { reefWarmth } from './seaFields.js';

/** one night in five or so a glowing tide: the whole coast much brighter */
export const isGlowTide = (n) => hash2(n, 6113) < 0.2;
/** 0..1: how much the sea at (x, z) shines when stirred, on night n (meteors.js nightOf) */
export function glowAt(x, z, n) {
  const patch = sstep(-0.15, 0.55, vnoise(x * 0.0021 + n * 0.37, z * 0.0021 - n * 0.21)); // bays and stretches of coast, drifting night to night
  const warm = 0.55 + 0.45 * reefWarmth(x, z);
  const tide = isGlowTide(n) ? 1 : 0.45;
  return Math.min(1, (0.12 + 0.88 * patch) * warm * tide);
}
