// The way over (넘어가는 길), a hidden one: on the metasequoia avenue by (-762, 2166) (walks.js), 22 m short of where it ends high over
// the river, from the one row of trees to the other. Whoever walks the avenue walks right through the place and sees nothing. It shows only from the walk's end, to one
// who turns round and looks back down the avenue: there the air between the last trees shimmers and bends the light, and
// whoever goes into it from that side sees it all go white, and walks on down the same avenue, in the rolled land (land.js lays its road as this
// one lies: homeRoad, homeRow). From anywhere else there is nothing there, to see or to go through. In there the same shimmer stands
// behind one, and leads back out at the same spot. No three.js here.
import { walkOf, WALK_CELL } from '../walks.js';
import { sample } from '../world.js';
import { clamp, sstep } from '../noise.js';

export const BEFORE = 21.6, HALF = Object.freeze({ w: 6.7, h: 8.2 }), UP = 6.6; // m: how far short of the end (where two trees stand face to face, 6.4 m either side); its half sizes; how high its middle is
export const LIP = 0.9;                                // m before it: from here on one has gone in (either way)
const NEAR = Object.freeze({ full: 0.17, none: 0.34, far: 62 }); // (rad off its line, and m: 10 degrees all of it, 19.5 nothing)

let at = null, walk = null;
/** where it stands at home: { x, y, z, a: the way one goes in (atan2(x, z)), s, c; end: the walk's end } */
export function gate() {
  if (at) return at;
  walk = walkOf(Math.floor(-762 / WALK_CELL), Math.floor(2166 / WALK_CELL)); const p = walk.pts; let i = p.length / 2 - 1, left = BEFORE; // (the walk's far end: the near one is by the plazas' snow)
  const ex = p[i * 2], ez = p[i * 2 + 1]; let x = ex, z = ez;
  while (left > 0) { const nx = p[i * 2 - 2], nz = p[i * 2 - 1], l = Math.hypot(nx - x, nz - z), k = Math.min(1, left / l); x += (nx - x) * k; z += (nz - z) * k; left -= l; i--; }
  const a = Math.atan2(x - ex, z - ez); at = { x, y: sample(x, z).h, z, a, s: Math.sin(a), c: Math.cos(a), end: { x: ex, z: ez } }; return at;
}
/** a place at home by the gate's own measure: on = m past it the way one goes in, side = m to the left of that way */
export function byGate(x, z) { const g = gate(), dx = x - g.x, dz = z - g.z; return { on: dx * g.s + dz * g.c, side: dx * g.c - dz * g.s, d: Math.hypot(dx, dz) }; }
export function fromGate(on, side) { const g = gate(); return { x: g.x + g.s * on + g.c * side, z: g.z + g.c * on - g.s * side }; }

/** how much of it an eye sees that is `before` m short of it, `side` m off its line and `up` m over its foot, 0..1: only one on its line, and not from far off */
export function seen(before, side, up) {
  if (before < 1.5 || Math.hypot(before, side) > NEAR.far) return 0;
  const wide = 4.6 * (1 - sstep(9, 24, before)), off = Math.atan2(Math.hypot(Math.max(0, Math.abs(side) - wide), Math.max(0, Math.abs(up - 3.5) - 7)), before); // (wide: close to it, anywhere before the opening is on its line)
  // (a little higher or lower makes no odds: an eye may be above one)
  return (1 - sstep(NEAR.full, NEAR.none, off)) * sstep(1.5, 4, before) * (1 - sstep(NEAR.far - 16, NEAR.far, Math.hypot(before, side)));
}
/** the same, for an eye at (x, y, z) at home */
export function seenFrom(x, y, z) { const q = byGate(x, z); return seen(-q.on, q.side, y - gate().y); }
/** has one just gone into it, from b0 m short of it to b? Only from its own side, and through the oval itself */
export const through = (b0, b, side, up) => b0 > LIP && b <= LIP && b > -4 && Math.abs(side) < 5.7 && Math.abs(up) < 4;
/** at home, from (x0, z0) to (x, z) */
export function crosses(x0, z0, x, z, y) { const p = byGate(x0, z0), q = byGate(x, z); return through(-p.on, -q.on, q.side, y - gate().y); }

/** from the one land's directions to the other's: the way in is +x in there */
export const TURN = () => Math.PI / 2 - gate().a;
export const inward = (a) => a + TURN(), outward = (a) => a - TURN();
export const sideIn = (side) => clamp(side, -9, 9);

/* ---------- home's own avenue, as it lies beyond the gate: what the road in there is laid by (land.js) ---------- */
let line = null;
/** the avenue's points from the gate on: [m along it, on, side], from its end (below 0) to its beginning */
function path() {
  if (line) return line; gate(); const p = walk.pts, n = p.length / 2; line = []; let u = -BEFORE;
  for (let i = n - 1; i >= 0; i--) { if (i < n - 1) u += Math.hypot(p[i * 2] - p[i * 2 + 2], p[i * 2 + 1] - p[i * 2 + 3]); const q = byGate(p[i * 2], p[i * 2 + 1]); line.push([u, q.on, q.side]); }
  return line;
}
/** u m along it from the gate: { side: how far to the left of straight on it lies by then, h: its height (m) } */
export function homeRoad(u) {
  const l = path(); let i = 0; while (i < l.length - 2 && l[i + 1][0] < u) i++; const [u0, a0, s0] = l[i], [u1, a1, s1] = l[i + 1], f = clamp((u - u0) / (u1 - u0), 0, 1);
  const on = a0 + (a1 - a0) * f, side = s0 + (s1 - s0) * f; let h = 0; for (const e of [-2, 0, 2]) { const q = fromGate(on + e, side); h += sample(q.x, q.z).h / 3; } return { side, h };
}
/** what stands by it, by the avenue's own measure: on: m along it from the gate, off: m to its left; yaw as it is in there */
function by(list) {
  const l = path(), out = [];
  for (const t of list) {
    const q = byGate(t.x, t.z); let best = 1e9, on = 0, off = 0;
    for (let i = 0; i < l.length - 1; i++) { const [u, a, s] = l[i], dx = l[i + 1][1] - a, dy = l[i + 1][2] - s, k = clamp(((q.on - a) * dx + (q.side - s) * dy) / (dx * dx + dy * dy), 0, 1), ex = q.on - a - dx * k, ey = q.side - s - dy * k, d = Math.hypot(ex, ey); if (d < best) { best = d; on = u + k * (l[i + 1][0] - u); off = d * Math.sign(dx * ey - dy * ex); } }
    out.push({ kind: t.kind, on, off, s: t.sc, tall: t.sy || 1, yaw: t.yaw + TURN() });
  }
  return out;
}
export const homeRow = () => by((gate(), walk.trees)), homeDecor = () => by((gate(), walk.decor));
