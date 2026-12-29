// The way over (넘어가는 길), a hidden one: on the metasequoia avenue by (-762, 2166) (walks.js), 22 m short of where it ends high over
// the river, from the one row of trees to the other. Whoever walks the avenue walks right through the place and sees nothing. It shows only from the walk's end, to one
// who turns round and looks back down the avenue: there the air between the last trees shimmers and bends the light, and
// whoever goes into it from that side comes out in the rolled land. From anywhere else there is nothing there, to see or
// to go through. The way back is the mist the avenue in there begins in; it leads out at the same spot. No three.js here.
import { walkOf, WALK_CELL } from '../walks.js';
import { sample } from '../world.js';
import { clamp, sstep } from '../noise.js';

export const BEFORE = 21.6, HALF = Object.freeze({ w: 6.7, h: 8.2 }), UP = 6.6; // m: how far short of the end (where two trees stand face to face, 6.4 m either side); its half sizes; how high its middle is
export const IN_Z = 46, OUT_Z = 13, OUT_ON = -6.5; // m: where one comes to in there, where the mist takes one home, and where one is then
const NEAR = Object.freeze({ full: 0.17, none: 0.34, far: 62 }); // (rad off its line, and m: 10 degrees all of it, 19.5 nothing)

let at = null;
/** where it stands at home: { x, y, z, a: the way one goes in (atan2(x, z)), s, c; end: the walk's end } */
export function gate() {
  if (at) return at;
  const w = walkOf(Math.floor(-762 / WALK_CELL), Math.floor(2166 / WALK_CELL)), p = w.pts; let i = p.length / 2 - 1, left = BEFORE; // (the walk's far end: the near one is by the plazas' snow)
  const ex = p[i * 2], ez = p[i * 2 + 1]; let x = ex, z = ez;
  while (left > 0) { const nx = p[i * 2 - 2], nz = p[i * 2 - 1], l = Math.hypot(nx - x, nz - z), k = Math.min(1, left / l); x += (nx - x) * k; z += (nz - z) * k; left -= l; i--; }
  const a = Math.atan2(x - ex, z - ez); at = { x, y: sample(x, z).h, z, a, s: Math.sin(a), c: Math.cos(a), end: { x: ex, z: ez } }; return at;
}
/** a place at home by the gate's own measure: on = m past it the way one goes in, side = m to the left of that way */
export function byGate(x, z) { const g = gate(), dx = x - g.x, dz = z - g.z; return { on: dx * g.s + dz * g.c, side: dx * g.c - dz * g.s, d: Math.hypot(dx, dz) }; }
export function fromGate(on, side) { const g = gate(); return { x: g.x + g.s * on + g.c * side, z: g.z + g.c * on - g.s * side }; }

/** how much of it an eye at (x, y, z) sees, 0..1: only one on its line, before it, and not from far off */
export function seenFrom(x, y, z) {
  const q = byGate(x, z); if (q.on > -1.5 || q.d > NEAR.far) return 0;
  const wide = 4.6 * (1 - sstep(9, 24, -q.on)), off = Math.atan2(Math.hypot(Math.max(0, Math.abs(q.side) - wide), Math.max(0, Math.abs(y - gate().y - 3.5) - 7)), -q.on); // (wide: close to it, anywhere before the opening is on its line)
  // (a little higher or lower makes no odds: an eye may be above one)
  return (1 - sstep(NEAR.full, NEAR.none, off)) * sstep(1.5, 4, -q.on) * (1 - sstep(NEAR.far - 16, NEAR.far, q.d));
}
/** has one just gone into it, from (x0, z0) to (x, z)? Only from its own side, and through the oval itself */
export function crosses(x0, z0, x, z, y) { const p = byGate(x0, z0), q = byGate(x, z), lip = -0.9; return p.on < lip && q.on >= lip && q.on < 4 && Math.abs(q.side) < 5.7 && Math.abs(y - gate().y) < 4; }
/** in there: how thick the mist is, by how far along one is */
export const hazeIn = (z) => 1 - sstep(4, 40, z);
/** from the one land's directions to the other's: the way in is +z in there (three's +x lies to its left) */
export const inward = (a) => a - gate().a, outward = (a) => a + gate().a;
export const sideIn = (side) => clamp(side, -9, 9);
