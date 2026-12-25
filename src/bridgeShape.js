// The rope bridge's own shape, made here from nothing: plain arrays, no three (so a test can look it over). In the
// bridge's measure: x to the side, z along it from the A end, y up from the A end's deck height. Two makings of it: the
// near one, plank by plank, each lashed to the ropes under it, with hand ropes, hangers and the crossed net between
// them; and a far one, a plain strip with its ropes, a tenth of the triangles (it throws the shadow of the near one too).
//
// aMove on every vertex: how far along (0..1, for the waves of bridgeSites.js), how high over the deck it is (a roll of
// the deck carries the hand ropes over sideways), and for a rope how thick it is (the shader draws a far rope never
// thinner than a good part of a pixel, or it would break up into sparkles).
import { hash2 } from './noise.js';
import { restY, RAMP, HALF, RAIL } from './bridgeSites.js';

const PITCH = 0.3, PLANK = 0.25, DEEP = 0.045; // m: a plank every so far, its width, its thickness
const HANG = 0.9, SIDE = 0.98, UNDER = 0.72;   // m: a hanger every so far; the hand ropes, and the ropes under the planks, off the middle
export const POST_AT = 0.3, POST_V = 1.16, POST_H = 2.45; // m: the posts stand this far back, this far off the middle, this high over the deck
// where on the painted sheet (bridgePaint) wood, rope and stone are
const WOOD = [0.01, 0.48], ROPE = [0.52, 0.73], STONE = [0.77, 0.98];

/** collects triangles */
function bag() {
  const p = [], n = [], uv = [], c = [], mv = [], ix = [];
  return {
    p, n, uv, c, mv, ix,
    v(x, y, z, nx, ny, nz, u, w, col, k, along, over, r) {
      p.push(x, y, z); n.push(nx, ny, nz); uv.push(u, w); c.push(col[0] * k, col[1] * k, col[2] * k); mv.push(along, over, r);
      return p.length / 3 - 1;
    },
    quad(a, b, d, e) { ix.push(a, b, d, a, d, e); },
  };
}

/** the bridge, in slices (a generator: a long one is a few milliseconds' work, made over several frames). far: the light
 *  one. ground(s, v): the land's height there. snow 0..1: how much lies on it. Returns { position, normal, uv, color, move, index } */
export function* buildBridge(b, { far = false, ground, snow = 0 }) {
  const G = bag(), L = b.L, y0 = b.ya, at = (s) => restY(b, s) - y0;
  const rnd = (i, k) => hash2(b.i * 131 + i * 7 + 3, k * 17 - i);
  const white = (col, k) => col.map((v) => v + (0.93 - v) * k * snow);
  const OLD = [0.5, 0.41, 0.3], GREY = [0.5, 0.48, 0.44], HEMP = [0.63, 0.53, 0.37], TIMBER = [0.4, 0.31, 0.22], ROCK = [0.55, 0.53, 0.49];

  /** a box lying across (a plank): its middle at (x, s), turned a little (yaw); top at y over the deck line */
  function plank(s, x, hl, hw, deep, yaw, col, k, u0, lash) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), g = (at(s + 0.1) - at(s - 0.1)) / 0.2, gl = Math.hypot(1, g), ny = 1 / gl, nz = -g / gl;
    const P = (a, w, t) => { const px = x + a * cy + w * sy, pz = s - a * sy + w * cy; return [px, at(pz) + t * ny, pz + t * nz]; };
    const wu = (WOOD[1] - WOOD[0]) * 0.2, ua = WOOD[0] + u0 * (WOOD[1] - WOOD[0] - wu), ub = ua + wu, v0 = u0 * 7.3, v1 = v0 + hl * 0.55;
    const face = (q, nrm, us, kk) => { const id = q.map((w, i) => { const e = P(...w); return G.v(e[0], e[1], e[2], ...nrm, us[i][0], us[i][1], col, kk, e[2] / L, w[2], 0); }); G.quad(id[0], id[1], id[2], id[3]); };
    const flat = [[ua, v0], [ub, v0], [ub, v1], [ua, v1]], edge = [[ua, v0], [ua + wu * 0.2, v0], [ua + wu * 0.2, v1], [ua, v1]];
    const top = white(col, 0.75);
    { const c0 = col; col = top; face([[-hl, -hw, 0], [-hl, hw, 0], [hl, hw, 0], [hl, -hw, 0]], [0, ny, nz], flat, k); col = c0; }
    face([[-hl, hw, -deep], [-hl, -hw, -deep], [hl, -hw, -deep], [hl, hw, -deep]], [0, -ny, -nz], flat, k * 0.62);
    face([[-hl, hw, 0], [-hl, hw, -deep], [hl, hw, -deep], [hl, hw, 0]], [sy, -nz * cy, ny * cy], edge, k * 0.8);
    face([[-hl, -hw, -deep], [-hl, -hw, 0], [hl, -hw, 0], [hl, -hw, -deep]], [-sy, nz * cy, -ny * cy], edge, k * 0.8);
    face([[hl, -hw, -deep], [hl, -hw, 0], [hl, hw, 0], [hl, hw, -deep]], [cy, 0, -sy], [[ua, 0], [ua, 0.04], [ub, 0.04], [ub, 0]], k * 0.72);
    face([[-hl, hw, -deep], [-hl, hw, 0], [-hl, -hw, 0], [-hl, -hw, -deep]], [-cy, 0, sy], [[ua, 0], [ua, 0.04], [ub, 0.04], [ub, 0]], k * 0.72);
    if (lash) for (const q of [-UNDER, UNDER]) { // the lashing: a turn of rope over the plank, down between it and the next
      const c0 = col; col = white(HEMP, 0.5); const w = 0.021, e = hw + 0.012, t = 0.012, us = [[ROPE[0], 0], [ROPE[0], 0.5], [ROPE[1], 0.5], [ROPE[1], 0]];
      face([[q - w, -e, t], [q - w, e, t], [q + w, e, t], [q + w, -e, t]], [0, ny, nz], us, k * 0.95);
      face([[q - w, e, t], [q - w, e, -0.07], [q + w, e, -0.07], [q + w, e, t]], [0, -nz, ny], us, k * 0.7);
      face([[q - w, -e, -0.07], [q - w, -e, t], [q + w, -e, t], [q + w, -e, -0.07]], [0, nz, -ny], us, k * 0.7);
      col = c0;
    }
  }

  /** a rope or a pole along points [x, y, z, radius]; sides 3..8; kind: where on the sheet; capped at its ends if asked */
  function tube(pts, sides, col, kind = ROPE, { cap = false, rope = true, k = 1, per = 6 } = {}) {
    let prev = null, run = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], d = pts[Math.min(pts.length - 1, i + 1)], q = pts[i];
      let tx = d[0] - a[0], ty = d[1] - a[1], tz = d[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      // across: level, or toward x for an upright one; and the third way
      let ax, ay, az; if (Math.abs(ty) > 0.9) { ax = 1; ay = 0; az = 0; const dt = ax * tx; ax -= dt * tx; ay -= dt * ty; az -= dt * tz; } else { ax = tz; ay = 0; az = -tx; }
      const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
      const bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax;
      if (i) run += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1], q[2] - pts[i - 1][2]);
      const ring = [], over = q[1] - at(q[2]);
      for (let j = 0; j <= sides; j++) {
        const t = (j / sides) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = ax * c + bx * s, ny = ay * c + by * s, nz = az * c + bz * s;
        ring.push(G.v(q[0] + nx * q[3], q[1] + ny * q[3], q[2] + nz * q[3], nx, ny, nz, kind[0] + (kind[1] - kind[0]) * (j / sides), run * per, col, k * (0.86 + 0.14 * ny), q[2] / L, over, rope ? q[3] : 0));
      }
      if (prev) for (let j = 0; j < sides; j++) G.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]);
      if (cap && i === pts.length - 1) { const m = G.v(q[0], q[1], q[2], tx, ty, tz, (kind[0] + kind[1]) / 2, 0.5, col, k * 1.1, q[2] / L, over, 0); for (let j = 0; j < sides; j++) { const e = ring.slice(j, j + 2).map((r) => G.v(G.p[r * 3], G.p[r * 3 + 1], G.p[r * 3 + 2], tx, ty, tz, kind[0] + (kind[1] - kind[0]) * (j / sides), 0.2, col, k * 1.05, q[2] / L, over, 0)); G.ix.push(m, e[0], e[1]); } }
      prev = ring;
    }
  }

  const hemp = white(HEMP, 0.35), timber = white(TIMBER, 0.12);
  const edge = (s) => Math.max(0, Math.min(s, L - s)), flare = (s) => Math.exp(-edge(s) / 1.4);
  const railV = (s) => SIDE + (POST_V - 0.05 - SIDE) * flare(s), railH = (s) => RAIL + 0.32 * flare(s);

  /* the deck */
  if (far) {
    const n = Math.max(12, Math.round(L / 2)), top = [], bot = [], mean = OLD.map((v, i) => (v + GREY[i]) / 2), c1 = white(mean, 0.6);
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * L, y = at(s) - 0.02, g = (at(s + 0.1) - at(s - 0.1)) / 0.2, gl = Math.hypot(1, g);
      for (const q of [-HALF, HALF]) { top.push(G.v(q, y, s, 0, 1 / gl, -g / gl, q < 0 ? WOOD[0] : WOOD[1], s * 0.6, c1, 0.84, s / L, 0, 0)); bot.push(G.v(q, y - 0.09, s, 0, -1 / gl, g / gl, q < 0 ? WOOD[0] : WOOD[1], s * 0.6, mean, 0.5, s / L, 0, 0)); }
      if (i) { const t = i * 2; G.quad(top[t - 2], top[t], top[t + 1], top[t - 1]); G.quad(bot[t - 1], bot[t + 1], bot[t], bot[t - 2]); }
    }
  } else {
    const n = Math.round(L / PITCH);
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n) * L, old = rnd(i, 1), col = OLD.map((v, q) => v + (GREY[q] - v) * Math.min(1, old * 1.15));
      plank(s, (rnd(i, 2) - 0.5) * 0.06, HALF - rnd(i, 3) * 0.05, (PLANK / 2) * (0.93 + rnd(i, 4) * 0.12), DEEP, (rnd(i, 5) - 0.5) * 0.05, col, 0.78 + rnd(i, 6) * 0.34, rnd(i, 7), true);
      if (i % 24 === 23) yield;
    }
  }

  /* the ropes along it: two under the planks, two to hold, and two half way up */
  const step = far ? 3.2 : 1, m = Math.max(8, Math.round(L / step)), S = [];
  for (let i = 0; i <= m; i++) S.push((i / m) * L);
  const long = [-POST_AT, ...S, L + POST_AT];
  for (const q of [-1, 1]) {
    tube(long.map((s) => [q * railV(s), at(Math.max(0, Math.min(L, s))) + railH(s), s, 0.03]), far ? 3 : 5, hemp);
    if (!far) {
      tube(long.map((s) => [q * UNDER, at(Math.max(0, Math.min(L, s))) - 0.08, s, 0.034]), 4, hemp, ROPE, { k: 0.8 });
      tube(long.map((s) => [q * (0.62 * railV(s) + 0.38 * UNDER + 0.1), at(Math.max(0, Math.min(L, s))) + railH(s) * 0.52, s, 0.016]), 3, hemp);
      yield;
    }
  }
  /* the hangers, and the net crossed between them */
  const gap = far ? 2.7 : HANG, k = Math.max(6, Math.round(L / gap)), low = (q, s) => [q * (UNDER + 0.14), at(s) - 0.06, s], high = (q, s) => [q * railV(s), at(s) + railH(s), s];
  for (let i = 0; i < k; i++) {
    const s = ((i + 0.5) / k) * L, s2 = ((i + 1.5) / k) * L;
    for (const q of [-1, 1]) {
      tube([[...low(q, s), 0.013], [...high(q, s), 0.013]], 3, hemp, ROPE, { per: 9 });
      if (!far && i < k - 1) { tube([[...low(q, s), 0.008], [...high(q, s2), 0.008]], 3, hemp, ROPE, { per: 12, k: 0.92 }); tube([[...high(q, s), 0.008], [...low(q, s2), 0.008]], 3, hemp, ROPE, { per: 12, k: 0.92 }); }
    }
    if (!far && i % 10 === 9) yield;
  }

  /* each end: two posts and a beam across them, the ropes tied off to stakes behind, a sill, the ramp up */
  for (const o of [-1, 1]) {
    const base = o < 0 ? 0 : L, back = (d) => base + o * d, dy = at(base), gy = (d, v) => ground(back(d), v) - y0;
    for (const q of [-1, 1]) {
      const x = q * POST_V, z = back(POST_AT), foot = Math.min(gy(POST_AT, x), dy) - 0.7, tilt = 0.05 * (rnd(q + 5, o + 9) - 0.2);
      tube([[x, foot, z, 0.15], [x, dy + 0.3, z, 0.14], [x + q * tilt, dy + POST_H, z + o * 0.06, 0.115]], far ? 4 : 8, timber, WOOD, { cap: !far, rope: false, per: 0.5 });
      if (far) continue;
      // the hand rope's turns round the post
      for (const hh of [railH(0), railH(0) + 0.065, railH(0) - 0.065, POST_H - 0.32]) { const R = 0.158, pts = []; for (let j = 0; j <= 8; j++) { const t = (j / 8) * Math.PI * 2; pts.push([x + Math.cos(t) * R, dy + hh, z + Math.sin(t) * R, 0.026]); } tube(pts, 3, hemp, ROPE, { rope: false }); }
      // the stay down to its stake
      const zs = back(3.5), xs = q * 1.75, ys = gy(3.5, xs);
      tube([[x, dy + railH(0), z + o * 0.12, 0.03], [(x + xs) / 2, (dy + railH(0) + ys + 0.25) / 2 - 0.08, (z + zs) / 2, 0.03], [xs, ys + 0.22, zs, 0.03]], 5, hemp, ROPE, { rope: false });
      tube([[xs - q * 0.05, ys - 0.4, zs - o * 0.12, 0.07], [xs + q * 0.03, ys + 0.42, zs + o * 0.14, 0.055]], 6, timber, WOOD, { cap: true, rope: false, per: 0.5 });
      // stones packed round the post's foot
      for (let j = 0; j < 4; j++) {
        const t = j * 1.7 + rnd(j, o * 3 + q), R = 0.27 + 0.12 * rnd(j + 9, q), sx = x + Math.cos(t) * R, sz = z + Math.sin(t) * R, r = 0.13 + 0.09 * rnd(j + 3, o + q * 5), sy = ground(sz, sx) - y0;
        if (Math.abs(sx) < 0.9 && Math.abs(sz - z) < 0.5) continue; // (not in the way through)
        tube([[sx, sy - 0.1, sz, r * 0.8], [sx, sy + r * 0.35, sz, r], [sx + 0.02, sy + r * 0.85, sz, r * 0.62], [sx + 0.02, sy + r * 1.05, sz, 0.02]], 6, white(ROCK, 0.6), STONE, { rope: false, per: 1.5, k: 0.75 + 0.3 * rnd(j, 8) });
      }
    }
    tube([[-POST_V - 0.28, dy + POST_H - 0.3, back(POST_AT), 0.085], [POST_V + 0.28, dy + POST_H - 0.27, back(POST_AT), 0.075]], far ? 4 : 7, timber, WOOD, { cap: true, rope: false, per: 0.5 });
    if (!far) tube([[POST_V - 0.1, dy + POST_H - 0.28, back(POST_AT), 0.08], [-POST_V - 0.3, dy + POST_H - 0.3, back(POST_AT), 0.085]], 7, timber, WOOD, { cap: true, rope: false, per: 0.5 }); // (its other end's cut face)
    // the sill the first plank rests on
    tube([[-1.3, dy - 0.17, back(0.02), 0.13], [1.3, dy - 0.17, back(0.02), 0.13]], far ? 4 : 7, timber, WOOD, { cap: true, rope: false, per: 0.5 });
    // the ramp: planks on two poles
    const N = far ? 1 : Math.round(RAMP / 0.27), rampCol = OLD.map((v, i) => (v + GREY[i]) / 2);
    if (far) { const a = [0, RAMP].map((d) => [-HALF, HALF].map((q) => G.v(q, at(back(d)), back(d), 0, 1, 0, q < 0 ? WOOD[0] : WOOD[1], d, white(rampCol, 0.6), 0.84, o < 0 ? -1 : 2, 0, 0))); if (o < 0) G.quad(a[0][0], a[0][1], a[1][1], a[1][0]); else G.quad(a[0][0], a[1][0], a[1][1], a[0][1]); }
    else for (let i = 0; i < N; i++) plank(back(((i + 0.5) / N) * RAMP), (rnd(i, 21 + o) - 0.5) * 0.05, HALF - rnd(i, 23 + o) * 0.04, 0.118, 0.05, (rnd(i, 25 + o) - 0.5) * 0.04, OLD.map((v, q) => v + (GREY[q] - v) * rnd(i, 27 + o)), 0.8 + rnd(i, 29 + o) * 0.3, rnd(i, 31 + o), false);
    if (!far) for (const q of [-0.62, 0.62]) tube([[q, dy - 0.12, back(0), 0.07], [q, at(back(RAMP)) - 0.13, back(RAMP + 0.05), 0.07]], 5, timber, WOOD, { cap: true, rope: false, per: 0.5 });
    yield;
  }
  return { position: new Float32Array(G.p), normal: new Float32Array(G.n), uv: new Float32Array(G.uv), color: new Float32Array(G.c), move: new Float32Array(G.mv), index: G.p.length / 3 > 65535 ? new Uint32Array(G.ix) : new Uint16Array(G.ix) };
}
/** all of it at once */
export function buildWhole(b, o) { const g = buildBridge(b, o); for (;;) { const r = g.next(); if (r.done) return r.value; } }

/** its painted sheet, size × size grey-brown (RGBA): weathered wood grain on the left half, twisted rope, rough stone */
export function bridgePaint(size = 256) {
  const px = new Uint8Array(size * size * 4), N = (x, y, w, h, k) => { // smooth noise that wraps downward every h
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), r = (p, q) => hash2(p + k * 57, (((q % h) + h) % h) + k * 13);
    return (r(i, j) * (1 - a) + r(i + 1, j) * a) * (1 - b) + (r(i, j + 1) * (1 - a) + r(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size; let g, warm = 0;
    if (u < 0.5) { // wood: the grain runs down the sheet
      const wob = N(u * 24, v * 4, 0, 4, 1) * 2.2, fine = N(u * 330 + wob * 3, v * 6, 0, 6, 2), broad = N(u * 90 + wob, v * 3, 0, 3, 3), crack = N(u * 150 + wob * 2, v * 5, 0, 5, 4);
      g = 0.74 + 0.2 * fine + 0.2 * broad; if (crack > 0.83) g *= 1 - (crack - 0.83) * 3.4; warm = broad * 0.05;
    } else if (u < 0.75) { // rope: three strands laid over each other, each of fine yarn
      const a = (u - 0.5) * 4, t = a * 1.5 + v * 8, f = t - Math.floor(t), yarn = N(a * 60 + v * 300, v * 64, 0, 64, 5);
      g = 0.5 + 0.5 * Math.pow(Math.sin(f * Math.PI), 0.6) * (0.82 + 0.3 * yarn);
    } else { g = 0.66 + 0.25 * N(u * 40, v * 10, 0, 10, 6) + 0.2 * N(u * 160, v * 40, 0, 40, 7); }
    const q = (y * size + x) * 4; g = Math.max(0.2, Math.min(1, g));
    px[q] = 255 * Math.min(1, g * (1 + warm)); px[q + 1] = 255 * g; px[q + 2] = 255 * g * (1 - warm); px[q + 3] = 255;
  }
  return px;
}
