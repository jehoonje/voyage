// The grapple hook on the other side (다른 세계의 와이어훅). There are no trees there: it takes the great mushrooms (growth.js),
// by the rim of their caps, and at the rim you are swung up over it and stand on the cap (grapple.js `onto`).
// No three.js here (the tests ask it). As everything one's own body does there goes further, so does the hook: FAR times home's reach.
import { grovesNear, growingIn, capOver } from './growth.js';
import { islesNear, isleThings } from './drift.js';
import { growthSolid, topOf } from './stand.js';

export const FAR = 2, LEAST = 8; // (times home's reach; m: a lower one is stepped or leapt up on)
const CONE = Math.cos(1.1), HIP = 1.35, found = [], isles = [];

/** the mushrooms worth a hook whose caps come within R of (x, z) */
export function capsNear(x, z, R, out = []) {
  out.length = 0; const add = (q) => { if (q.kind === 'shroom' && q.h >= LEAST && Math.hypot(q.x - x, q.z - z) < R + q.w * 1.4) out.push(q); };
  for (const g of grovesNear(x, z, R, found)) growingIn(g).forEach(add);
  for (const q of islesNear(x, z, R, isles)) isleThings(q).forEach(add);
  return out;
}
/** the edge of cap q as one goes out from its middle toward (ux, uz): { x, y, z (on the rim), on: { x, y, z } (where to stand, in from it) }, or null */
export function rimOf(q, ux, uz) {
  const m = q.over || (q.over = capOver(q)), s = growthSolid(q), low = q.y + q.h * 0.5, top = (d) => { const y = topOf(s, m.x + ux * d, m.z + uz * d); return y !== null && y > low ? y : null; };
  let d = q.w * 1.3, y = null; const st = Math.max(0.12, q.w * 0.02); while (d > 0 && (y = top(d)) === null) d -= st; if (y === null) return null;
  for (const k of [Math.min(3.2, q.w * 0.35), q.w * 0.5, q.w * 0.7, q.w]) { // (in from the edge, where it lies level enough to stand)
    const e = Math.max(0, d - k), a = top(e), b = top(e + 0.5), c = top(Math.max(0, e - 0.5)); if (a === null || (e > 0 && (b === null || c === null || Math.abs(b - c) > 0.6))) continue;
    return { x: m.x + ux * d, y: y + 0.1, z: m.z + uz * d, on: { x: m.x + ux * e, y: a, z: m.z + uz * e } };
  }
  return null;
}
/** is the way from the hands at a to b free: of the land, of rock, stalks and other caps, for the line and for the body under it; the last few metres left out */
export function clearWay(world, ax, ay, az, bx, by, bz) {
  const l = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(l / 1.6);
  for (let k = 1; k <= n; k++) {
    const m = (k / n) * l; if (m < 1.5) continue; if (m > l - 3.5) break; const f = m / l, x = ax + (bx - ax) * f, y = ay + (by - ay) * f, z = az + (bz - az) * f;
    if (world.drawn(x, z) > y - HIP * 0.6 || world.inside(x, y, z) || world.inside(x, y - HIP * 0.8, z)) return false;
  }
  return true;
}
/** which cap the hook takes: the farthest in reach where one aims, as with home's trees (grapple.js chooseTree). me: the hands; (ux, uz): the aim, a unit vector.
 *  { t: { key, x, z, r, y }, a: where it bites, onto: where one comes to stand } or null */
export function chooseCap(world, me, ux, uz, reach, keep = null) {
  const l = [];
  for (const q of capsNear(me.x, me.z, reach)) {
    const m = q.over || (q.over = capOver(q)), dx = me.x - m.x, dz = me.z - m.z, d = Math.hypot(dx, dz), under = d < q.w * 0.95; if (under && me.y > q.y + q.h * 0.8) continue; // (standing on it)
    const e = under ? rimOf(q, ux, uz) : rimOf(q, dx / d, dz / d); if (!e) continue; // (from beneath it: the edge one looks to; else the one nearest)
    const ex = e.x - me.x, ez = e.z - me.z, flat = Math.hypot(ex, ez), far = Math.hypot(flat, e.y - me.y); if (far > reach || far < 4 || flat < 0.5) continue;
    const cos = (ex * ux + ez * uz) / flat; if (cos < CONE) continue; const key = Math.round(q.x * 10) + ',' + Math.round(q.z * 10);
    l.push({ t: { key, x: q.x, z: q.z, y: e.y - 2, r: 1.5 }, a: { x: e.x, y: e.y, z: e.z }, onto: e.on, k: far * cos * cos * (key === keep ? 1.1 : 1) });
  }
  l.sort((a, b) => b.k - a.k);
  for (const c of l) if (clearWay(world, me.x, me.y, me.z, c.a.x, c.a.y, c.a.z)) return c;
  return null;
}
