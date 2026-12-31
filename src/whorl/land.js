// The whorled meadow (휘감긴 초원): nothing but grass, whose ground curls up on either side and closes overhead. No three.js here
// (the tests ask it anything).
//
// It is worked out FLAT, as the rolled autumn is (../roll/land.js), as a strip: u goes round (C metres, and then it is the same place
// again), z goes along, y is up from the ground; ../roll/bend.js draws it rolled about whoever walks. But here one comes in
// looking ALONG it, down the great round of it to the light at its far end, and the land curls up to left and right.
//
//   the coil   long combed ridges of grass, COILS of them side by side, each winding round and round the inside like the
//              thread of a screw: one comes round to the next but COILS - 1 ... and LAP metres further in. On the side one comes from
//              they rise slowly, and past their crests fall quickly away, so that looking in one sees lit crest behind lit crest
//   ψ          (lie) the way the grass lies: it is combed along lines of one ψ. They follow the coil, and wander off it
//   the tree   one, in a shallow bowl of its own at u = 0 (TREE): one arrives beside it, and leaves by it
//   the light  strong where one comes in, dim in the depths, and pale again by the opening (dayAt)
import { sstep, clamp, hash2 } from '../noise.js';

export const C = 1024, R = C / (Math.PI * 2);          // m round, and from the ground to the middle of it all (163 m)
export const Z0 = -336, Z1 = 944;                      // the strip's two ends (m)
export const STEP = 2, NU = C / STEP, NZ = (Z1 - Z0) / STEP; // the sheet: 512 × 640 heights, 2 m apart
export const TREE = Object.freeze({ u: 0, z: 240 });   // where the tree stands
export const WALK0 = 96, WALK1 = 640;                  // how far one can go along it
export const MOUTH0 = 40, MOUTH1 = 672;                // past these it draws together toward its two openings
export const COILS = 4, LAP = 512;                     // how many ridges; how far further in each comes round
export const TILT = LAP / C;                           // the coil's slant: m in to a metre round
const SP = LAP / COILS;                                // m from ridge to ridge along z

export const wrap = (u) => u - Math.floor(u / C) * C;               // 0 … C
export const near = (d) => d - Math.round(d / C) * C;               // the short way round: -C/2 … C/2

/** smooth noise that comes round again: cells of `cell` m (C must hold a whole number of them), -1 … 1 */
export function around(u, z, cell, seed = 0) {
  const n = Math.round(C / cell), x = wrap(u) / cell, y = z / cell, i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j;
  f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10);
  const v = (a, b) => hash2(((a % n) + n) % n + seed * 131 + 7, b * 3 - seed * 57 + 11);
  return ((v(i, j) * (1 - f) + v(i + 1, j) * f) * (1 - g) + (v(i, j + 1) * (1 - f) + v(i + 1, j + 1) * f) * g) * 2 - 1;
}

const PH = 0.3; // (where between two ridges the tree's line, u = 0, comes)
/** how far on from the ridge before (u, z) lies toward the next: 0 … 1, crest at CREST_AT */
export function coilAt(u, z) {
  const t = (z - TREE.z - TILT * near(u)) / SP + PH + around(u, z, 256, 9) * 0.17 + around(u, z, 128, 10) * 0.07;
  return t - Math.floor(t);
}
export const CREST_AT = 0.66;
/** a ridge's outline: slowly up, over, and quickly down */
function ridge(f) { if (f < CREST_AT) { const s = f / CREST_AT; return s * s * (3 - 2 * s) * 0.72 + s ** 3 * 0.28; } const s = (f - CREST_AT) / (1 - CREST_AT); return 1 - s * s * (3 - 2 * s); }

/** ψ, less the coil's own slant: how far the lines the grass is combed along have wandered (m) */
export const stray = (u, z) => around(u, z, 128, 31) * 21 + around(u, z, 64, 32) * 6.5;
/** the way the grass lies at (u, z): a unit vector into out[0], out[1] (round, along), as the wind has laid it */
export function lieAt(u, z, out) {
  const e = 2, gx = -TILT + (stray(u + e, z) - stray(u - e, z)) / (2 * e), gz = 1 + (stray(u, z + e) - stray(u, z - e)) / (2 * e), l = Math.hypot(gx, gz) || 1;
  out[0] = gz / l; out[1] = -gx / l; return out;
}

/** m from the tree, the short way round */
export const fromTree = (u, z) => Math.hypot(near(u - TREE.u), z - TREE.z);
export const BOWL = 30; // m: how wide the tree's own ground is
const TREE_Y = 7;

/** the ground's height (m) */
export function height(u, z) {
  const f = coilAt(u, z), even = 1 - 0.8 * sstep(MOUTH1 + 60, Z1 - 30, z), big = (25 + around(u, z, 256, 8) * 5) * (0.27 + 0.73 * sstep(20, 230, Math.abs(near(u)))) * even; // (low along the tree's own line: from there one sees down the whole length of it; and level at the far opening, whose rim is round)
  let h = 3.9 + ridge(f) * big + (around(u, z, 256, 1) * 2.4 + around(u, z, 64, 3) * 1.5) * even + around(u, z, 32, 4) * 0.45;
  // flutes down the ridges' long sides, as a comb leaves them: lines of one ψ
  const q = (z - TILT * near(u) + stray(u, z)) / 32; h += (0.5 - 0.5 * Math.cos(q * Math.PI * 2)) * 1.5 * (0.35 + 0.65 * around01(u, z));
  const d = fromTree(u, z);
  if (d < BOWL * 2.2) { const k = 1 - sstep(BOWL * 0.75, BOWL * 2.2, d), bowl = TREE_Y + 2.6 * sstep(4, BOWL, d); h += (bowl - h) * k; }
  return h;
}
const around01 = (u, z) => around(u, z, 128, 6) * 0.5 + 0.5;

/** how much of the day gets so far in, 0 … 1 (what it dims, shaders and lamps alike: groundView.js dayGlsl has the same sum) */
export const DAY = Object.freeze({ in0: 300, in1: 660, low: 0.24 });
export const dayAt = (z) => { const k = 1 - sstep(DAY.in0, DAY.in1, z); return DAY.low + (1 - DAY.low) * k; };

/** how golden the grass is there: 0 deep green, 1 straw-green (along the crests, and in slow patches) */
export function goldAt(u, z) { const f = coilAt(u, z); return clamp(sstep(0.36, 0.7, f) * sstep(0.96, 0.78, f) * 0.6 + around(u, z, 128, 41) * 0.32 + around(u, z, 32, 42) * 0.18 + 0.18, 0, 1); }

/** 0 … 1: how near a ridge's crest */
export function crestAt(u, z) { const f = coilAt(u, z); return sstep(0.42, 0.66, f) * sstep(0.88, 0.71, f); }

/* ---------- the sheet ---------- */
/** h: the heights. look: which way the ground leans (r, g), how high the sky's light must stand to get over the ridge toward the way in (b: rise a metre over 1.4),
 *  how golden (a). lie: how the grass lies (r, g), how deep in a hollow (b), how near a crest (a). stray: ψ's wandering, m */
export const SHEET = { h: new Float32Array(NU * NZ), stray: new Float32Array(NU * NZ), rows: 0, look: new Uint8Array(NU * NZ * 4), lie: new Uint8Array(NU * NZ * 4), done: 0 };
const V = [0, 0], byte = (v) => Math.round(clamp(v, 0, 1) * 255);
/** bake some more of it, about ms milliseconds; true once it is all there */
export function bake(ms = 6) {
  const t0 = performance.now(), { h, look, lie, stray: st } = SHEET;
  while (SHEET.rows < NZ) {
    const j = SHEET.rows, z = Z0 + j * STEP;
    for (let i = 0; i < NU; i++) { h[j * NU + i] = height(i * STEP, z); st[j * NU + i] = stray(i * STEP, z); }
    SHEET.rows++; if ((j & 1) && performance.now() - t0 > ms) return false;
  }
  // (what it looks like asks the heights about it, and those toward the way in)
  while (SHEET.done < NZ) { dress(SHEET.done++); if ((SHEET.done & 1) && performance.now() - t0 > ms) return SHEET.done >= NZ; }
  return true;
  function dress(j) {
    const z = Z0 + j * STEP, a = Math.max(0, j - 1), b = Math.min(NZ - 1, j + 1);
    for (let i = 0; i < NU; i++) {
      const k = j * NU + i, gx = (h[j * NU + ((i + 1) % NU)] - h[j * NU + ((i + NU - 1) % NU)]) / (2 * STEP), gz = (h[b * NU + i] - h[a * NU + i]) / ((b - a) * STEP), l = Math.hypot(gx, 1, gz);
      let sky = 0; for (let n = 2; n < 40; n = Math.ceil(n * 1.35)) { const q = Math.max(0, j - n); sky = Math.max(sky, (h[q * NU + i] - h[k]) / (n * STEP)); }
      let mean = 0; for (const [p, q] of [[7, 0], [-7, 0], [0, 7], [0, -7], [14, 5], [-14, -5], [5, -14], [-5, 14]]) mean += h[clamp(j + q, 0, NZ - 1) * NU + ((i + p + NU) % NU)] / 8;
      lieAt(i * STEP, z, V);
      look[k * 4] = Math.round(127.5 - (gx / l) * 127); look[k * 4 + 1] = Math.round(127.5 - (gz / l) * 127); look[k * 4 + 2] = byte(sky / 1.4); look[k * 4 + 3] = byte(goldAt(i * STEP, z));
      lie[k * 4] = Math.round(127.5 + V[0] * 127); lie[k * 4 + 1] = Math.round(127.5 + V[1] * 127); lie[k * 4 + 2] = byte((mean - h[k]) / 9 + 0.35); lie[k * 4 + 3] = byte(crestAt(i * STEP, z));
    }
  }
}
/** the ground just as it is drawn close by: flat between its corners, the squares' diagonals all one way (../roll/sheets.js) */
export function drawn(x, z) {
  const u = wrap(x) / STEP, v = clamp((z - Z0) / STEP, 0, NZ - 1.001), i = Math.floor(u) % NU, j = Math.floor(v), f = u - Math.floor(u), g = v - j, h = SHEET.h, i1 = (i + 1) % NU;
  const a = h[j * NU + i], b = h[j * NU + i1], c = h[(j + 1) * NU + i], d = h[(j + 1) * NU + i1];
  return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
}

/** toward the light, by the land's own measure where one stands: low, from behind one who looks in */
export const LIGHT = Object.freeze([-0.36, 0.5, -0.788]);
/** how much of the light reaches the ground at (x, z), by its slope and past the ridge toward the way in (0 … 1), for one who stands there */
export function sheetLight(x, z) {
  const i = Math.floor(wrap(x) / STEP) % NU, j = clamp(Math.round((z - Z0) / STEP), 0, NZ - 1), k = (j * NU + i) * 4, l = SHEET.look, nx = (l[k] - 127.5) / 127, nz = (l[k + 1] - 127.5) / 127, ny = Math.sqrt(Math.max(0.05, 1 - nx * nx - nz * nz));
  return Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) * sstep(-0.16, 0.16, LIGHT[1] / -LIGHT[2] - (l[k + 2] / 255) * 1.4);
}
