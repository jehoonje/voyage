// The great falls' cliffs as something solid (wonders.js shapes them, wondersView.js draws the rock's face).
//
// The rim's drop is ~30 m of rock across 3–10 m of ground: far too steep for the walker's own ground (physics.js asks how
// high the land is under your feet, and sets you on it), which let you run or jump into the face and come out up on it;
// and the rock you see stands a little out from the ground's own fall (the face drawn over it), so even at the foot of
// it you stood inside the rock. So here, in one place for everything that moves:
//
//   · SKIN: the face as it is drawn — how far out from the ground's fall each part of it stands. wondersView.js lays
//     the rock by it, and skinGround gives its height, so that one stands on, and stops at, the rock one sees;
//   · offCliff: whoever is pressed into the face is put back outside it (walker, swimmer, diver, a jump, a fall, the wing);
//   · rockBetween: whether the rock is in the way of a straight line (the grapple's wire).
//
// The same for all six falls. Away from their rims every one of these says no at once.
import { sample } from './world.js';
import { fallsOf, rimEdge, rimS, cliffW } from './wonders.js';

/** the face, row by row down it: [where over the drop (in cliff widths: -1 the rim, 0 the foot), how far out it stands (m)].
 *  Its first and last rows lie on the ground itself, so it grows out of it above and below */
export const SKIN = [[-1.22, 0], [-1.03, 0.45], [-0.75, 0.9], [-0.55, 0.9], [-0.37, 0.9], [-0.2, 0.9], [-0.05, 0.5], [0.15, 0]];
/** the face is drawn this far along the cliffs either side of the middle (m) */
export const SKIN_HALF = 56 + 160;
const REACH_T = 340; // m: beyond this along the rim there is no cliff any more

/** the way out from the rim at t (square to it, in the falls' own frame: [along s, along t]), eased over the
 *  horseshoe's corners */
export function rimOut(t) {
  const k = (rimS(t + 2) - rimS(t - 2)) / 4, l = Math.hypot(1, k);
  return [1 / l, -k / l];
}
const at = { G: null, s: 0, t: 0, u: 0, cw: 0 };
/** is (x, z) by a rim (from a little back on the top to a little out from the foot)? fills at */
function byRim(x, z) {
  const G = fallsOf(x, z), ox = x - G.x, oz = z - G.z;
  if (Math.abs(ox) > REACH_T + 40 || Math.abs(oz) > REACH_T + 40) return false;
  const s = ox * G.dx + oz * G.dz, t = -ox * G.dz + oz * G.dx;
  if (s < -G.hs - 22 || s > 12 || Math.abs(t) > REACH_T) return false;
  const u = s - rimEdge(t), cw = cliffW(t);
  if (u < -cw * 1.3 - 4 || u > cw * 0.4 + 4) return false;
  at.G = G; at.s = s; at.t = t; at.u = u; at.cw = cw;
  return true;
}

/** the height of the rock's face as drawn over (x, z), or -Infinity where it isn't */
export function skinGround(x, z) {
  if (!byRim(x, z) || Math.abs(at.t) > SKIN_HALF) return -Infinity;
  const { G, s, t } = at;
  // which point of the ground's own fall is the face's point here drawn out from? (its rows, each a straight step on
  // from the last; the way out turns with the rim, so once more from where that lands)
  let t0 = t, s0 = s;
  for (let k = 0; k < 3; k++) {
    const n = rimOut(t0), e = rimEdge(t0), cw = cliffW(t0), u = s - e;
    let a = SKIN[0], ua = a[0] * cw, i = 1;
    if (u <= ua) return -Infinity;
    for (; i < SKIN.length; i++) {
      const b = SKIN[i], ub = b[0] * cw + b[1] * n[0];
      if (u <= ub) { const f = (u - ua) / Math.max(1e-6, ub - ua); s0 = e + (a[0] + (b[0] - a[0]) * f) * cw; t0 = t - (a[1] + (b[1] - a[1]) * f) * n[1]; break; }
      a = b; ua = ub;
    }
    if (i === SKIN.length) return -Infinity;
  }
  return sample(G.x + G.dx * s0 - G.dz * t0, G.z + G.dz * s0 + G.dx * t0).h;
}

export const BODY_R = 0.35;   // m: a body's half width (physics.js RADIUS)
export const STEP_OVER = 0.77; // m: ground this much higher a body's width in still counts as slope (the steepest a boot
                               // holds on: grade 2.2, physics.js); any higher is a wall

const n2 = [0, 0];
/** the way out from the cliff at the point byRim last looked at, in the world: into n2 */
function outward() {
  const { G, t } = at, k = (rimEdge(t + 1.5) - rimEdge(t - 1.5)) / 3, l = Math.hypot(1, k), a = 1 / l, b = -k / l;
  n2[0] = G.dx * a - G.dz * b; n2[1] = G.dz * a + G.dx * b;
}

/**
 * Pressed into the face? P ({ x, z, y (its feet), vx, vz }) is moved straight out from it, just far enough that the rock
 * a body's width further in is no more than a step above its feet, and the part of its speed into the rock is taken
 * off (it slides along it). ground(x, z): the height of the land as it is seen (physics.js). Returns the way out it was
 * put ([x, z], unit), or null if it wasn't.
 */
export function offCliff(P, ground, r = BODY_R, step = STEP_OVER) {
  if (!byRim(P.x, P.z)) return null;
  outward();
  const nx = n2[0], nz = n2[1], top = P.y + step;
  if (ground(P.x - nx * r, P.z - nz * r) <= top) return null;
  let d = 0;
  for (d = 0.12; d < 16; d += d < 1 ? 0.12 : 0.3) if (ground(P.x + nx * (d - r), P.z + nz * (d - r)) <= top) break;
  P.x += nx * d; P.z += nz * d;
  const vn = P.vx * nx + P.vz * nz;
  if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; }
  return [nx, nz];
}

/** is the falls' rock in the way of the straight line from (ax, ay, az) to (bx, by, bz)? (over m of it above the line: a
 *  wire just brushing the rim goes on) */
export function rockBetween(ax, ay, az, bx, by, bz, ground, over = 1) {
  const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 0.8);
  if (!n) return false;
  const G = fallsOf(ax, az); // (far from any falls: nothing to look at)
  if (Math.hypot(ax - G.x, az - G.z) > REACH_T + 60 + len) return false;
  for (let k = 1; k < n; k++) {
    const f = k / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f;
    if (byRim(x, z) && ground(x, z) > ay + (by - ay) * f + over) return true;
  }
  return false;
}
