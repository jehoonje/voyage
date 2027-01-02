// REDSTEP as it is seen (사막과 메사): the sun going down behind the great mesas, the cleft with its walls in layers, arches of rock over the way, and the fin
// of rock that parts it, with a ledge up on its far side.
import { landscape, seeded, rough } from './landscape.js';
import { earthMaterial } from './earth.js';
import * as LAND from './redLand.js';
import { TYPES } from '../vegetation.js';

const mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
/** the beds of the rock, by how high they lie */
const BEDS = [[0.52, 0.19, 0.09], [0.74, 0.33, 0.16], [0.62, 0.24, 0.12], [0.86, 0.52, 0.31], [0.7, 0.29, 0.14], [0.46, 0.16, 0.08], [0.8, 0.42, 0.22]];
export const beds = (x, y, z) => { const q = (y + rough(x * 0.02, z * 0.02) * 2.2 + 400) / 2.7, i = Math.floor(q), f = ease(0.35, 0.65, q - i), a = BEDS[i % 7], b = BEDS[(i + 1) % 7], k = 0.9 + 0.16 * rough(x * 0.3 + y, z * 0.3); return [mix(a[0], b[0], f) * k, mix(a[1], b[1], f) * k, mix(a[2], b[2], f) * k]; };

export function createRedPlace({ renderer, C, Q }) {
  const P = landscape({ renderer, C, Q, LAND, time: 0.745, cover: 0.36, stuff: 'sand', bio: { desert: 0.8 }, ground: (way) => earthMaterial({ kind: 'sand', way, U: P0.U }),
    sky(x, z, o) { o.meadow = 0; o.near = 240; o.far = 2800; o.clear = 2100; o.end = 2050; } }), P0 = P, rnd = seeded(53);
  P.stones(0x9c4a2a, 1.35); P.fins((u) => 3 + 21 * ease(0.03, 0.28, Math.sin(Math.PI * u)), beds, 2.4);
  P.add(function* () { // the arches: each from one side of the way to the other
    const A = {}, B = {}; for (const [ax, az] of C.arches) {
      const i = C.find(ax, az), s = i * C.step, L = C.L[i] + 7, R = C.R[i] + 7, r = (L + R) / 2, H = 27 + rough(i, 1) * 3; C.place(s, L, A); C.place(s, -R, B); const y0 = C.stillAt(s, 0) - 4, px = C.nx[i], pz = C.nz[i], tx = -pz, tz = px, mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
      P.rock((u, v) => { const a = Math.PI * u, c = Math.cos(a), up = Math.sin(a) ** 0.62, q = v * Math.PI * 2, foot = 1 - Math.sin(a), T = 5.4 + 4.6 * foot + rough(u * 9 + i, v * 6) * 0.9, W = 6.5 + 5.5 * foot + rough(u * 7, v * 5 + i) * 1.1, o = Math.cos(q) * T, d = Math.sin(q) * W; const w = c * (r + 4) + c * o * 0.9, y = y0 + up * H + Math.sin(a) * o; return [mx + px * w + tx * d, y, mz + pz * w + tz * d]; }, 56, 16, beds, 'arch', { castShadow: true }); yield; }
  }, 0.4);
  P.add(function* () { // needles and blocks standing about, and what grows there
    const W = {}, cact = [], bush = [], blocks = []; let pins = 0; for (let q = 0; q < 4200; q++) {
      const i = Math.floor(rnd() * C.n), sd = rnd() < 0.5 ? 1 : -1, w = sd * ((sd > 0 ? C.L[i] : C.R[i]) + 6 + 190 * rnd() ** 1.6), x = C.x[i] + C.nx[i] * w, z = C.z[i] + C.nz[i] * w; if ((q & 63) === 63) yield; const way = P.lay().way(x, z, W); if (way && way.d < 5) continue;
      const h = P.lay().lay(x, z).h, sl = Math.hypot(P.lay().lay(x + 3, z).h - h, P.lay().lay(x, z + 3).h - h) / 3; if (sl > 0.6 || h < 1) continue; const r = rnd(), v = (0.75 + 0.4 * rnd()) * (0.6 + 0.4 * P.lay().sunAt(x, z));
      if (r < 0.2) { const k = 1.3 + rnd() * 1.4; cact.push({ x, y: h - 0.1, z, a: rnd() * 6.28, sx: k, sy: k * (1 + rnd() * 0.5), c: [v, v, v] }); } else if (r < 0.62) { const k = 0.8 + rnd() * 0.9; bush.push({ x, y: h - 0.1, z, a: rnd() * 6.28, sx: k, sy: k * 0.8, c: [v * 1.2, v * 0.86, v * 0.5] }); }
      else if (r < 0.9) { const k = 0.7 + rnd() ** 3 * 5; blocks.push({ x, y: h + k * 0.1, z, a: rnd() * 6.28, sx: k, sy: k * (0.7 + rnd() * 0.8), c: [v * 1.05, v, v * 0.95] }); }
      else if ((!way || way.d > 26) && pins < 34) { pins++; const H = 16 + rnd() * 34, R = 3.5 + rnd() * 4.5, o = rnd() * 50; P.rock((u, t) => { const a = u * Math.PI * 2, n = 1 + 0.22 * rough(a * 1.3 + o, t * 6) * (1 - 0) , neck = 1 - 0.32 * Math.sin(Math.PI * Math.min(1, t * 1.25)) + 0.16 * Math.sin(t * 17 + o), rr = t > 0.985 ? 0 : R * n * neck * (1.25 - 0.4 * t) * (u === 1 ? 1 : 1); return [x + Math.cos(a) * rr, h - 3 + (H + 3) * t, z + Math.sin(a) * rr]; }, 18, 16, beds, 'needle'); }
    }
    yield* P.plant(TYPES.cactus, cact, { see: 420 }); yield* P.plant(TYPES.bush, bush, { see: 240 }); yield* P.plant(TYPES.redrock, blocks, { see: 460 });
  }, 2);
  P.leave(); return P;
}
