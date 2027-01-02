// What makes the hard maps hard (어려운 맵의 장치), as rules: the alley that leaves the way on the inside of a bend, narrow and shorter; the mire across it, which
// holds only who is slow; and what moves: an arm of light that turns about its post, a log that swings on its ropes. Where they are is the map's own
// (<map>Line.js); how they look is trapsView.js. Time is the race's clock, so that everybody sees the same. No three.js here.
import { ease } from './way.js';

/** an alley: { i0, m (samples), side (1: to the left), gap (m of land between it and the way), wide (half its width), ramp (m it takes to leave, and to come back) }.
 *  How much wider than the way alone everything is there, e samples in, step m apart: the alley is the outermost 2 · wide of it, the land between what is left */
export const spread = (q, e, step) => { const s = e * step, len = q.m * step; return (q.gap + 2 * q.wide) * ease(0, q.ramp, s) * ease(0, q.ramp, len - s); };

export const ARM = 0.9, HUB = 1.7, LOG = 2.7, HANG = 17; // m: half an arm's breadth; the post it turns on; half the log's; how long its ropes are
/** where a moving thing is at t. An arm: o.a: how far it has turned (rad, from straight across to the left). A log: o.w: m to the left of where it hangs, o.up: m it has risen */
export function moved(m, t, o = {}) {
  if (m.kind === 'spin') o.a = m.ph + (t * 2 * Math.PI) / m.per; else { o.w = m.reach * Math.sin(m.ph + (t * 2 * Math.PI) / m.per); o.up = HANG - Math.sqrt(HANG * HANG - o.w * o.w); } return o;
}
const O = {};
/** does it touch a thing r m big at (x, z), up m over the ground, at t? → how far into it (m, > 0), and in O.nx, O.nz which way out; or 0 */
export function touches(m, t, x, z, r, up, out = O) {
  const dx = x - m.x, dz = z - m.z, w = dx * m.nx + dz * m.nz, s = -dx * m.nz + dz * m.nx; // (m to the left of it, and m past it: along is (−nz, nx))
  if (m.kind === 'spin') {
    if (up > 4.5 || Math.hypot(w, s) > m.reach + r) return 0; moved(m, t, out); for (let k = 0; k < m.arms; k++) { const a = out.a + (k * 2 * Math.PI) / m.arms, ux = Math.cos(a), uz = Math.sin(a), p = w * ux + s * uz; if (p < 0 || p > m.reach) continue; const q = -w * uz + s * ux, d = ARM + r - Math.abs(q); if (d > 0) { const g = Math.sign(q) || 1; out.nx = (-uz * m.nx - ux * m.nz) * g; out.nz = (-uz * m.nz + ux * m.nx) * g; return d; } }
    const d = Math.hypot(w, s), e = HUB + r - d; if (e <= 0) return 0; out.nx = dx / (d || 1); out.nz = dz / (d || 1); return e;
  }
  if (Math.abs(s) > 5 + r) return 0; moved(m, t, out); if (out.up > 3.4 || up > 5) return 0; const q = w - out.w, d = LOG + r - Math.abs(q); if (d <= 0) return 0; const g = Math.sign(q) || 1; out.nx = m.nx * g; out.nz = m.nz * g; return d;
}
