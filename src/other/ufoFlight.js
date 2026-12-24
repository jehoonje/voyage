// How the UFO flies (UFO 비행): anywhere over the land, and never into it, nor into the sea. No three.js here (the tests
// fly it into everything).
//
// The stick is the way to go, over the ground; Up and Down take it up and down; and going ahead looking steeply up or
// down does too. Let go of all of it and it hangs where it is. It keeps its belly CLEAR of the ground, or of the
// water; it rides up over a slope, and what is too steep for that is a wall, which it slides along.
import { RUN } from '../physics.js';

export const UFO_LVL = 30;
/** m/s: ten times what one runs at there (side.js FLEET), whoever one is */
export const UFO_TIMES = 10;
export const speedOf = (fleet) => RUN * fleet * UFO_TIMES;
export const CLEAR = 1.75; // m from the ground (or the sea) to the rider's own feet, at the lowest: the hull hangs a metre below them
export const ROOF = 900; // m over the sea: no higher
const CLIMB = 46, STEP = 1.1, RAMP = 1.6, WIDE = 1.4; // m/s up and down; m between two looks ahead; the steepest it rides up; half its breadth

/** o: { x, y, z, vx, vy, vz }; want: { x, z (−1..1, the way over the ground), up (−1..1) }; world: { groundAt(x, z, y),
 *  ceilingAt(x, z, y) }; top: m/s. Returns how hard it has just struck something, m/s (0: nothing) */
export function flyUfo(o, dt, want, world, top) {
  const go = Math.hypot(want.x, want.z), k = 1 - Math.exp(-dt * (go > 0.05 ? 1.35 : 2.1)), kv = 1 - Math.exp(-dt * 3.2);
  o.vx += (want.x * top - o.vx) * k; o.vz += (want.z * top - o.vz) * k; o.vy += (want.up * CLIMB - o.vy) * kv;
  const lowest = (x, z, y) => Math.max(world.groundAt(x, z, y), world.sea ? world.sea(x, z) : 0) + CLEAR;
  /** the least height its whole breadth can be at here */
  const under = (x, z, y) => { let h = lowest(x, z, y); for (let a = 0; a < 4; a++) h = Math.max(h, lowest(x + (a & 1 ? 0 : a - 1) * WIDE, z + (a & 1 ? a - 2 : 0) * WIDE, y) - 0.5); return h; };
  const n = Math.min(24, Math.max(1, Math.ceil((Math.hypot(o.vx, o.vz) * dt) / STEP))); let hit = 0;
  for (let i = 0; i < n; i++) {
    const dx = (o.vx * dt) / n, dz = (o.vz * dt) / n, l = Math.hypot(dx, dz), nx = o.x + dx, nz = o.z + dz, y = under(nx, nz, o.y);
    if (y <= o.y + RAMP * l + 0.02) { o.x = nx; o.z = nz; if (y > o.y) o.y = y; continue; }
    // a wall: away from where it stands highest, and on along it
    let ax = 0, az = 0; for (let a = 0; a < 8; a++) { const c = Math.cos(a * 0.7854), s = Math.sin(a * 0.7854), up = Math.min(6, Math.max(0, lowest(nx + c * 2.2, nz + s * 2.2, o.y) - o.y)); ax -= c * up; az -= s * up; }
    const al = Math.hypot(ax, az); if (al > 1e-6) { ax /= al; az /= al; } else { ax = -dx / (l || 1); az = -dz / (l || 1); }
    const into = o.vx * ax + o.vz * az; if (into < 0) { hit = Math.max(hit, -into); o.vx -= into * ax * 1.02; o.vz -= into * az * 1.02; } else { o.vx *= 0.5; o.vz *= 0.5; }
    o.vx *= 0.985; o.vz *= 0.985;
  }
  const y0 = o.y; o.y += o.vy * dt;
  if (o.vy > 0 && world.ceilingAt) { const c = world.ceilingAt(o.x, o.z, y0); if (o.y + 1.9 > c) { o.y = Math.max(y0, c - 1.9); o.vy = 0; } }
  const least = under(o.x, o.z, Math.min(y0, o.y) - 0.01); if (o.y < least) { o.y = o.y < least - 3 ? Math.min(least, o.y + 60 * dt + 3) : least; if (o.vy < 0) o.vy = 0; }
  if (o.y > ROOF) { o.y = ROOF; if (o.vy > 0) o.vy = 0; }
  return hit;
}
