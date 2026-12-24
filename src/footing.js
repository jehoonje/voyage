// Setting big stones and lying wood down on sloping ground (chunks.js places them).
import { sample } from './world.js';

/* Where a big stone or a lying trunk meets sloping ground, set at the middle's height it would hang in the air on the
   downhill side. These are set down to the lowest ground under them instead (the uphill side sinks in, as a boulder
   does into a hillside), and left out where the ground falls away more than they could cover. A log is checked at
   both its ends, along the way it lies (turned by rr as it is drawn). */
export const FOOTED = { charlog: [2.6], charred: [0.5, 0.75, 0.6, 1.2], charred2: [0.5, 0.75, 0.6, 1.2], charred3: [0.5, 0.75, 0.6, 1.2], crag: [3.3, 0.8, 0.6, 1.8], stump: [0.6, 0.75, 0.6, 0.7], snowstump: [0.6, 0.75, 0.6, 0.7], snag: [0.5, 0.8, 0.5, 0.8], log: [3.2], snowlog: [3.2], driftwood: [2.2] };
export function footY(t, x, z, h, rr) {
  const F = FOOTED[t];
  if (F.length === 1) {
    const sc = 0.75 + rr * 0.6, a = rr * 6.283, dx = Math.cos(a) * F[0] * sc, dz = -Math.sin(a) * F[0] * sc;
    const h1 = sample(x + dx, z + dz).h, h2 = sample(x - dx, z - dz).h, lo = Math.min(h1, h2, h);
    if (Math.max(h1, h2, h) - lo > 0.7) return null; // (too steep along its length: it would not lie there)
    return lo - 0.08;
  }
  const sc = F[1] + rr * F[2], R = F[0] * sc;
  let lo = h;
  for (let k = 0; k < 8; k++) { const a = k * 0.785; lo = Math.min(lo, sample(x + Math.cos(a) * R, z + Math.sin(a) * R).h); }
  if (h - lo > F[3] * sc) return null;
  return lo - 0.15;
}
