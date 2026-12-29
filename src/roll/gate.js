// The way over (넘어가는 길): where the metasequoia avenue by (-762, 2166) ends (walks.js), the mist closes in, and the avenue goes
// on in the rolled land, flat there still, its ground beginning to curl up at both sides as one walks on (land.js curl).
// Going back out along it, one comes to the same mist and is home again, at the end of the walk. No three.js here.
import { walkOf, WALK_CELL } from '../walks.js';
import { clamp, sstep } from '../noise.js';

let at = null;
/** the end of the walk at home: { x, z, a: the way it was going (atan2(x, z)) } */
export function gate() {
  if (at) return at;
  const w = walkOf(Math.floor(-762 / WALK_CELL), Math.floor(2166 / WALK_CELL)), p = w.pts, n = p.length / 2 - 1; // (its far end: the near one is by the plazas' snow)
  at = { x: p[n * 2], z: p[n * 2 + 1], a: Math.atan2(p[n * 2] - p[n * 2 - 6], p[n * 2 + 1] - p[n * 2 - 5]) };
  at.s = Math.sin(at.a); at.c = Math.cos(at.a); return at;
}
/** a place at home by the gate's own measure: on = m past it the way one goes in, side = m to the left of that way */
export function byGate(x, z) { const g = gate(), dx = x - g.x, dz = z - g.z; return { on: dx * g.s + dz * g.c, side: dx * g.c - dz * g.s, d: Math.hypot(dx, dz) }; }
export function fromGate(on, side) { const g = gate(); return { x: g.x + g.s * on + g.c * side, z: g.z + g.c * on - g.s * side }; }

export const HAZE_FROM = 58, OVER = -7, IN_Z = 5, OUT_ON = -17; // m: where the mist begins; where one is taken over; where one comes to in there, and back at home
/** at home: how thick the mist is on one at (x, z), 0..1 */
export const hazeAt = (x, z) => { const q = byGate(x, z); return sstep(HAZE_FROM, 7, Math.hypot(q.on > 0 ? q.on * 1.4 : q.on, q.side * 1.3)); };
/** in there: the same, by how far along one is */
export const hazeIn = (z) => 1 - sstep(-2, 46, z);
/** has one walked over it? (vx, vz: how one moves) */
export function crosses(x, z, vx, vz) { const g = gate(), q = byGate(x, z); return q.on > OVER && q.on < 12 && Math.abs(q.side) < 15 && vx * g.s + vz * g.c > 0.3; }
/** from the one land's directions to the other's: the way in is +z in there (three's +x lies to its left) */
export const inward = (a) => a - gate().a, outward = (a) => a + gate().a;
export const sideIn = (side) => clamp(side, -9, 9);
