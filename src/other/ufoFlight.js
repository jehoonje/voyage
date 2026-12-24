// How the UFO flies (UFO 비행): anywhere over the land, and never into it, nor into the sea. No three.js here (the tests
// fly it into everything).
//
// The stick is the way to go, over the ground, and it answers at once: the way it goes swings round to the stick's in a
// fraction of a second and keeps its speed in the turn. Up and Down take it up and down; and going ahead looking steeply up
// or down does too. Let go of all of it and it hangs where it is. Low over the land it does LOW times what it first did,
// up in the open air HIGH times.
//
// It keeps its belly CLEAR of the ground, or of the water; it feels the land ahead and lifts over a dune before it is there;
// and what is too steep for that is a wall, which it slides along.
import { RUN } from '../physics.js';
import { sstep, mix } from '../noise.js';

export const UFO_LVL = 30;
/** m/s: ten times what one runs at there (side.js FLEET), whoever one is; and that so many times over, low and high */
export const UFO_TIMES = 10, LOW = 2, HIGH = 3;
export const speedOf = (fleet) => RUN * fleet * UFO_TIMES;
/** its top speed at alt metres off the lowest it can go: base speedOf's */
export const topAt = (base, alt) => base * mix(LOW, HIGH, sstep(12, 45, alt));
export const CLEAR = 1.5; // m from the ground (or the sea) to the rider's own feet, at the lowest: the hull hangs 0.7 below them
export const ROOF = 1500; // m over the sea: no higher
export const CLIMB = 175, STEEP = 1.7; // m/s up and down; and so many times that at the most, looking steeply up or down as it goes
const STEP = 1.1, RAMP = 1.6, WIDE = 1.4; // m between two looks ahead; the steepest it rides up; half its breadth
const TURN = 7.5, GAIN = 1.7, BRAKE = 2.6; // 1/s: how quickly its way comes round to the stick's; how quickly it gathers speed, and loses it
const FEEL = 0.9, WALL = 0.95; // s ahead it feels the land; a rise steeper than this is no dune

/** o: { x, y, z, vx, vy, vz }; want: { x, z (−1..1, the way over the ground), up (−STEEP..STEEP) }; world: { groundAt(x, z, y),
 *  ceilingAt(x, z, y), sea(x, z) }; base: speedOf's. Returns how hard it has just struck something, m/s (0: nothing) */
export function flyUfo(o, dt, want, world, base) {
  const go = Math.min(1, Math.hypot(want.x, want.z)), kv = 1 - Math.exp(-dt * 10), steep = Math.min(1, Math.abs(want.up) / STEEP);
  const lowest = (x, z, y) => Math.max(world.groundAt(x, z, y), world.sea ? world.sea(x, z) : 0) + CLEAR;
  const alt = o.y - lowest(o.x, o.z, o.y), top = topAt(base, alt); let s = Math.hypot(o.vx, o.vz);
  if (go > 0.05) {
    const w = Math.atan2(want.x, want.z), a = s > 4 ? Math.atan2(o.vx, o.vz) : w; let q = w - a; q = Math.atan2(Math.sin(q), Math.cos(q));
    const b = a + q * (1 - Math.exp(-dt * TURN)), aim = top * go * (1 - 0.55 * (Math.abs(q) / Math.PI)) * (1 - 0.42 * steep * steep); // (right about: slowed for the turn)
    s += (aim - s) * (1 - Math.exp(-dt * (aim > s ? GAIN : BRAKE))); o.vx = Math.sin(b) * s; o.vz = Math.cos(b) * s;
  } else { const k = Math.exp(-dt * BRAKE); o.vx *= k; o.vz *= k; s *= k; }
  let to = Math.max(-STEEP, Math.min(STEEP, want.up)) * CLIMB, floor = o.y - alt, lift = -1e9;
  if (s > 12) { // the land ahead: the highest of it that can be ridden over is the floor it flies by, and it is up in good time for it
    let was = floor; const n = 16, d = (s * FEEL) / n, y0 = floor;
    for (let i = 1; i <= n; i++) { const t = (FEEL * i) / n, h = lowest(o.x + o.vx * t, o.z + o.vz * t, o.y); if ((h - was) / d > WALL && h - was > 3) break; was = h; floor = Math.max(floor, h - (h - y0) * 0.25 * (i / n)); lift = Math.max(lift, (h + 0.4 - o.y) / t); }
    o.floor = o.floor === undefined || floor > o.floor ? floor : o.floor + (floor - o.floor) * (1 - Math.exp(-dt * 1.1)); // (it does not forget a dune as soon as it is past)
    if (to < 0) to = Math.max(to, (o.floor + 0.4 - o.y) * 2.6); // (pressed down, it comes to lie along the tops of the dunes: it does not beat on every one)
    if (lift > 0) to = Math.max(to, Math.min(210, lift));
  } else { o.floor = undefined; if (to < 0) to = Math.max(to, -2.5 - alt * 5); }
  o.vy += (to - o.vy) * (to > o.vy && lift > 0 ? 1 - Math.exp(-dt * 16) : kv);
  /** the least height its whole breadth can be at here */
  const under = (x, z, y) => { let h = lowest(x, z, y); for (let a = 0; a < 4; a++) h = Math.max(h, lowest(x + (a & 1 ? 0 : a - 1) * WIDE, z + (a & 1 ? a - 2 : 0) * WIDE, y) - 0.5); return h; };
  const n = Math.min(32, Math.max(1, Math.ceil((s * dt) / STEP))); let hit = 0;
  for (let i = 0; i < n; i++) {
    const dx = (o.vx * dt) / n, dz = (o.vz * dt) / n, l = Math.hypot(dx, dz), nx = o.x + dx, nz = o.z + dz, y = under(nx, nz, o.y);
    if (y <= o.y + RAMP * l + 0.02) { o.x = nx; o.z = nz; if (y > o.y) o.y = y; continue; }
    // a wall: away from where it stands highest, and on along it
    let ax = 0, az = 0; for (let a = 0; a < 8; a++) { const c = Math.cos(a * 0.7854), q = Math.sin(a * 0.7854), up = Math.min(6, Math.max(0, lowest(nx + c * 2.2, nz + q * 2.2, o.y) - o.y)); ax -= c * up; az -= q * up; }
    const al = Math.hypot(ax, az); if (al > 1e-6) { ax /= al; az /= al; } else { ax = -dx / (l || 1); az = -dz / (l || 1); }
    const into = o.vx * ax + o.vz * az; if (into < 0) { hit = Math.max(hit, -into); o.vx -= into * ax * 1.02; o.vz -= into * az * 1.02; } else { o.vx *= 0.5; o.vz *= 0.5; }
    o.vx *= 0.985; o.vz *= 0.985;
  }
  // up or down, a step at a time: it moves that way fast enough to have gone through the cap of a mushroom in one
  const m = Math.min(12, Math.max(1, Math.ceil(Math.abs(o.vy * dt) / 1.2)));
  for (let i = 0; i < m; i++) {
    const y0 = o.y, dy = (o.vy * dt) / m; o.y += dy;
    if (o.vy > 0 && world.ceilingAt) { // (over its whole breadth, too: a cap or an arch slopes)
      let c = world.ceilingAt(o.x, o.z, y0); for (let a = 0; a < 4; a++) c = Math.min(c, world.ceilingAt(o.x + (a & 1 ? 0 : a - 1) * WIDE, o.z + (a & 1 ? a - 2 : 0) * WIDE, y0)); if (o.y + 1.9 > c) { o.y = Math.max(y0, c - 1.9); o.vy = 0; }
    }
    const least = under(o.x, o.z, Math.min(y0, o.y) - 0.01); if (o.y < least) { o.y = o.y < least - 3 ? Math.min(least, o.y + 60 * dt + 3) : least; if (o.vy < 0) o.vy = 0; }
    if (!o.vy) break;
  }
  if (o.y > ROOF) { o.y = ROOF; if (o.vy > 0) o.vy = 0; }
  return hit;
}
