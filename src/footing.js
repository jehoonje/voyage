// Setting big stones and lying wood down on sloping ground (chunks.js places them).
import { sample } from './world.js';

/* Where a big stone or a lying trunk meets sloping ground, set at the middle's height it would hang in the air on the
   downhill side. These are set down to the lowest ground under them instead (the uphill side sinks in, as a boulder
   does into a hillside), and left out where the ground falls away more than they could cover. A log is checked at
   both its ends, along the way it lies (turned by rr as it is drawn). */
export const FOOTED = { charlog: [2.6], charred: [0.5, 0.75, 0.6, 1.2], charred2: [0.5, 0.75, 0.6, 1.2], charred3: [0.5, 0.75, 0.6, 1.2], crag: [3.3, 0.8, 0.6, 1.8], stump: [0.6, 0.75, 0.6, 0.7], snowstump: [0.6, 0.75, 0.6, 0.7], snag: [0.5, 0.8, 0.5, 0.8], log: [3.2], snowlog: [3.2], driftwood: [2.2] };
/** how a lying trunk is turned (rad about the vertical, as chunks.js draws it): driftwood lies along the shore, as the
 *  sea leaves it, parallel to the waterline (across the slope) give or take; a log in the woods any way */
export function deadYaw(t, x, z, rr) {
  if (t !== 'driftwood') return rr * 6.283;
  const gx = sample(x + 1.5, z).h - sample(x - 1.5, z).h, gz = sample(x, z + 1.5).h - sample(x, z - 1.5).h;
  if (Math.hypot(gx, gz) < 0.04) return rr * 6.283;
  return Math.atan2(-gx, -gz) + (((rr * 4.91) % 1) - 0.5) * 0.7; // (its length (cos a, -sin a) across the slope)
}
export function footY(t, x, z, h, rr) {
  const F = FOOTED[t];
  if (F.length === 1) {
    const sc = 0.75 + rr * 0.6, a = rr * 6.283, dx = Math.cos(a) * F[0] * sc, dz = -Math.sin(a) * F[0] * sc;
    const h1 = sample(x + dx, z + dz).h, h2 = sample(x - dx, z - dz).h;
    if (Math.max(h1, h2, h) - Math.min(h1, h2, h) > 0.7) return null; // (too steep along its length: it would not lie there)
    if (t !== 'driftwood') return Math.min(h1, h2, h) - 0.08;
    // (driftwood, turned along the shore: which pieces there are judged as before, but it is set down at its own ends)
    const b = deadYaw(t, x, z, rr), ex = Math.cos(b) * F[0] * sc, ez = -Math.sin(b) * F[0] * sc;
    return Math.min(sample(x + ex, z + ez).h, sample(x - ex, z - ez).h, h) - 0.08;
  }
  const sc = F[1] + rr * F[2], R = F[0] * sc;
  let lo = h;
  for (let k = 0; k < 8; k++) { const a = k * 0.785; lo = Math.min(lo, sample(x + Math.cos(a) * R, z + Math.sin(a) * R).h); }
  if (h - lo > F[3] * sc) return null;
  return lo - 0.15;
}
