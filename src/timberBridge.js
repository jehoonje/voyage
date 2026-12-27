// The timber bridges' own shape (광장 옆 나무다리), made here from nothing as the rope bridges' is (bridgeShape.js), and in the same measure:
// x to the side, z along it from the A end, y up from the A end's planks. Heavy beams under a broad plank deck, a rail each
// side, struts down to the rock (and trestle legs where it is long or low), its ends on courses of stone, and a gate of two
// posts and a beam at each end that is seen from the plaza. Plain arrays, no three; the near making and a far, light one.
import { hash2 } from './noise.js';
import { restY, bridgesAt, toBridge } from './bridgeSites.js';

export const GATE_AT = 0.35, GATE_V = 2.42, GATE_H = 3.5; // m: the gate's posts: this far back, off the middle, high over the deck
const WOOD = [0.01, 0.48], STONE = [0.77, 0.98]; // (on the painted sheet: bridgePaint)
const PITCH = 0.36, STRINGER = 0.3;

/** where its trestle legs stand, m along it (none on a short one over a gorge: its struts carry it) */
export const bents = (b) => (b.sag < -2 ? [0.17, 0.33, 0.67, 0.83] : b.L > 40 ? [0.34, 0.66] : []).map((u) => u * b.L);
export const LEG_V = 1.75, LEG_RAKE = 0.09; // m off the middle at the top; how much further for each metre down

/** no way through for a boat at (x, z): a bridge's legs, or its end too low over the water (raft.js) */
export function bridgeLow(x, z) {
  for (const b of bridgesAt(x, z)) {
    if (!b.timber) continue;
    const [s, v] = toBridge(b, x, z); if (s < 0 || s > b.L || Math.abs(v) > b.half + 0.6) continue;
    if (restY(b, s) - b.thick < 2.6 || bents(b).some((q) => Math.abs(s - q) < 0.7)) return true;
  }
  return false;
}

/** the bridge, in slices (a generator, as buildBridge is) */
export function* buildTimber(b, { far = false, ground, snow = 0 }) {
  const P = [], N = [], UV = [], C = [], MV = [], IX = [], L = b.L, W = b.half, at = (s) => restY(b, Math.max(0, Math.min(L, s))) - b.ya;
  const rnd = (i, k) => hash2(b.i * 131 + i * 7 + 3, k * 17 - i), white = (col, k) => col.map((v) => v + (0.93 - v) * k * snow);
  const OLD = [0.68, 0.54, 0.38], GREY = [0.6, 0.55, 0.48], BEAM = [0.62, 0.48, 0.33], DARK = [0.36, 0.28, 0.2], ROCK = [0.55, 0.53, 0.49];

  /** a squared beam from p to q ([x, y, z] of its middle line): w wide, h high; col × k; kind: wood or stone; ends: its cut faces too */
  function beam(p, q, w, h, col, { k = 1, kind = WOOD, u0 = 0.3, ends = true, top = 0.5, under = true } = {}) {
    let tx = q[0] - p[0], ty = q[1] - p[1], tz = q[2] - p[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let ax, ay, az; if (Math.abs(ty) > 0.95) { ax = 1; ay = 0; az = 0; const d = ax * tx; ax -= d * tx; ay -= d * ty; az -= d * tz; } else { ax = tz; ay = 0; az = -tx; } // across it, level
    const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
    let bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax; if (by < 0) { bx = -bx; by = -by; bz = -bz; } // and up from it
    const at3 = (e, i, j) => { const o = e ? q : p; return [o[0] + ax * i * w / 2 + bx * j * h / 2, o[1] + ay * i * w / 2 + by * j * h / 2, o[2] + az * i * w / 2 + bz * j * h / 2]; };
    const span = kind[1] - kind[0], face = (c, n, wide, long, kk, cc) => {
      const ua = kind[0] + span * 0.6 * u0, ub = ua + span * Math.min(0.4, wide * 0.5), va = u0 * 5.7, vb = va + long * (kind === STONE ? 0.35 : 0.5), base = P.length / 3;
      const uv = [[ua, va], [ub, va], [ub, vb], [ua, vb]];
      for (let i = 0; i < 4; i++) { P.push(...c[i]); N.push(...n); UV.push(...uv[i]); C.push(cc[0] * kk, cc[1] * kk, cc[2] * kk); MV.push(c[i][2] / L, 0, 0); }
      const e = [0, 1, 2].map((i) => c[1][i] - c[0][i]), f = [0, 1, 2].map((i) => c[2][i] - c[0][i]);
      const out = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
      if (out > 0) IX.push(base, base + 1, base + 2, base, base + 2, base + 3); else IX.push(base, base + 2, base + 1, base, base + 3, base + 2);
    };
    const A = [ax, ay, az], B = [bx, by, bz], no = (v) => v.map((c) => -c);
    face([at3(0, -1, 1), at3(0, 1, 1), at3(1, 1, 1), at3(1, -1, 1)], B, w, l, k, by > 0.6 ? white(col, top) : col);
    if (under) face([at3(0, -1, -1), at3(0, 1, -1), at3(1, 1, -1), at3(1, -1, -1)], no(B), w, l, k * 0.6, col);
    face([at3(0, 1, -1), at3(0, 1, 1), at3(1, 1, 1), at3(1, 1, -1)], A, h, l, k * 0.84, col);
    face([at3(0, -1, -1), at3(0, -1, 1), at3(1, -1, 1), at3(1, -1, -1)], no(A), h, l, k * 0.84, col);
    if (ends) { const T = [tx, ty, tz]; face([at3(1, -1, -1), at3(1, 1, -1), at3(1, 1, 1), at3(1, -1, 1)], T, w, h, k * 0.92, col); face([at3(0, -1, -1), at3(0, 1, -1), at3(0, 1, 1), at3(0, -1, 1)], no(T), w, h, k * 0.92, col); }
  }

  /* the planks */
  if (far) {
    const n = Math.max(6, Math.round(L / 4)), mean = OLD.map((v, i) => (v + GREY[i]) / 2 * 0.95);
    for (let i = 0; i < n; i++) { const s = (i / n) * L, e = ((i + 1) / n) * L; beam([0, at(s) - 0.2, s], [0, at(e) - 0.2, e], W * 2, 0.4, mean, { ends: false, u0: 0.5 }); }
  } else {
    const n = Math.round((L + 0.6) / PITCH);
    for (let i = 0; i < n; i++) {
      const s = -0.3 + ((i + 0.5) / n) * (L + 0.6), old = rnd(i, 1), col = OLD.map((v, q) => v + (GREY[q] - v) * Math.min(1, old * 1.2)), x = (rnd(i, 2) - 0.5) * 0.07, tw = (rnd(i, 5) - 0.5) * 0.02;
      beam([-W + x, at(s) - 0.035, s - tw], [W + x, at(s) - 0.035, s + tw], (PITCH - 0.03) * (0.96 + rnd(i, 4) * 0.05), 0.07, col, { k: 0.8 + rnd(i, 6) * 0.3, u0: rnd(i, 7), top: 0.8, under: false });
      if (i % 40 === 39) yield;
    }
    const m = Math.max(4, Math.round(L / 2.4));
    for (let i = 0; i < m; i++) { const s = (i / m) * L, e = ((i + 1) / m) * L; for (const x of [-1.75, 0, 1.75]) beam([x, at(s) - 0.07 - STRINGER / 2, s], [x, at(e) - 0.07 - STRINGER / 2, e], 0.26, STRINGER, BEAM, { ends: false, k: 0.9, u0: rnd(i, 11) }); }
    { const s0 = 0, col = DARK; for (let i = 0; i < m; i++) { const s = s0 + (i / m) * L, e = s0 + ((i + 1) / m) * L; beam([0, at(s) - 0.085, s], [0, at(e) - 0.085, e], W * 2 - 0.1, 0.02, col, { ends: false, k: 0.7 }); } } // (no daylight between the planks from below)
    yield;
  }

  /* the rails: a kerb, posts, two bars and the hand rail */
  {
    const n = Math.max(4, Math.round(L / (far ? 4.4 : 2.2))), x0 = W - 0.12;
    for (const q of [-1, 1]) {
      const x = q * x0;
      for (let i = 0; i < n; i++) {
        const s = (i / n) * L, e = ((i + 1) / n) * L, bar = (y, w, h, k, o = {}) => beam([x, at(s) + y, s], [x, at(e) + y, e], w, h, BEAM, { ends: false, k, u0: rnd(i, 13 + q), ...o });
        bar(1.06, 0.17, far ? 0.13 : 0.1, 1.12, { top: 0.9 }); if (far) { bar(0.6, 0.09, 0.12, 0.98); continue; }
        bar(0.07, 0.18, 0.15, 0.95); bar(0.42, 0.06, 0.12, 1); bar(0.74, 0.06, 0.12, 1.02);
      }
      for (let i = 0; i <= n; i++) { const s = 0.08 + (i / n) * (L - 0.16); beam([x, at(s) - 0.36, s], [x, at(s) + 1.03, s], 0.14, 0.14, BEAM, { k: 0.86 + rnd(i, 17 + q) * 0.2, u0: rnd(i, 19) }); }
    }
    yield;
  }

  /* what carries it: struts from the rock, legs */
  const gy = (s, v) => ground(s, v) - b.ya;
  if (b.sag > -2) for (const o of [0, 1]) for (const q of [-1, 1]) {
    const reach = Math.min(L * 0.3, 11), x = q * 1.75, sAt = (d) => (o ? L - d : d), top = at(sAt(reach)) - 0.4; let d = reach, y = top;
    while (d > 0.4 && y > gy(sAt(d), x) - 3) { d -= 0.3; y -= 0.36; } // (down and back till it is well in the rock, wherever its face is drawn: cliffShape.js)
    if (reach - d > 2) { beam([x, y, sAt(d)], [x, top, sAt(reach)], 0.3, 0.3, BEAM, { k: 0.85 }); if (q > 0) { beam([-1.95, top - 0.02, sAt(reach)], [1.95, top - 0.02, sAt(reach)], 0.26, 0.26, BEAM, { k: 0.8 }); if (!far) beam([-1.75, (top + y) / 2, sAt((reach + d) / 2)], [1.75, (top + y) / 2, sAt((reach + d) / 2)], 0.2, 0.2, BEAM, { k: 0.8 }); } }
  }
  for (const s of bents(b)) {
    const top = at(s) - 0.4, foot = [-1, 1].map((q) => { let y = top; while (y > gy(s, q * (LEG_V + (top - y) * LEG_RAKE)) - 0.8 && top - y < 60) y -= 0.4; return y; }), xAt = (q, y) => q * (LEG_V + (top - y) * LEG_RAKE), low = Math.max(foot[0], foot[1]) + 0.8;
    for (const q of [0, 1]) beam([xAt(q * 2 - 1, foot[q]), foot[q], s], [xAt(q * 2 - 1, top), top, s], 0.34, 0.34, BEAM, { k: 0.84, u0: q * 0.7 });
    beam([-2.15, top + 0.02, s], [2.15, top + 0.02, s], 0.32, 0.3, BEAM, { k: 0.82 });
    const tiers = Math.max(0, Math.round((top - low) / 5.5)), hi = (top - low) / Math.max(1, tiers);
    for (let i = 0; i < tiers; i++) {
      const y1 = top - 0.2 - i * hi, y0 = y1 - hi + 0.3;
      if (i) beam([xAt(-1, y1) - 0.2, y1, s], [xAt(1, y1) + 0.2, y1, s], 0.2, 0.22, BEAM, { k: 0.8 });
      for (const q of [-1, 1]) beam([xAt(-q, y0), y0, s + q * 0.2], [xAt(q, y1), y1, s + q * 0.2], 0.1, 0.18, BEAM, { k: 0.78 });
    }
    yield;
  }

  /* each end: stone under it, the gate, the sill */
  for (const o of [-1, 1]) {
    const base = o < 0 ? 0 : L, back = (d) => base + o * d, dy = at(base), into = 0.9; // (into: how far it stands out from the bank)
    let low = Infinity; for (const x of [-2.4, 0, 2.4]) low = Math.min(low, gy(back(-into), x), gy(back(-into - 0.6), x));
    const deep = Math.min(5, Math.max(0.6, dy - 0.4 - low + 0.5)), rows = far ? 1 : Math.ceil(deep / 0.55);
    for (let r = 0; r < rows; r++) {
      const hgt = deep / rows, y = dy - 0.41 - hgt * (r + 0.5), n = far ? 1 : 5; let x = -2.55;
      for (let i = 0; i < n; i++) { const w = far ? 5.1 : i === n - 1 ? 2.55 - x : 1.02 * (0.75 + rnd(i + r * 7, 41 + o) * 0.5); beam([x + w / 2, y, back(1.2)], [x + w / 2, y, back(-into - (far ? 0 : rnd(i + r * 5, 43 + o) * 0.12))], w - (far ? 0 : 0.03), hgt - (far ? 0 : 0.03), white(ROCK, r ? 0.1 : 0.5), { kind: STONE, k: 0.72 + 0.34 * rnd(i + r * 3, 47 + o), u0: rnd(i, r + 5) }); x += w; }
    }
    const z = back(GATE_AT);
    for (const q of [-1, 1]) {
      const x = q * GATE_V; beam([x, Math.min(dy, gy(back(GATE_AT), x)) - 0.7, z], [x, dy + GATE_H, z], 0.28, 0.28, BEAM, { k: 0.95, u0: 0.2 + q * 0.1 });
      beam([x, dy + GATE_H - 0.95, z], [x - q * 0.75, dy + GATE_H - 0.2, z], 0.13, 0.15, BEAM, { k: 0.9 });
      if (far) continue;
      for (let j = 0; j < 4; j++) { const t = j * 1.7 + rnd(j, o * 3 + q), rr = 0.3 + 0.1 * rnd(j + 9, q), sx = x + Math.cos(t) * rr + q * 0.12, sz = z + Math.sin(t) * rr, r = 0.24 + 0.14 * rnd(j + 3, o + q * 5), gr = gy(sz, sx); beam([sx - r * 0.6, gr + r * 0.12, sz], [sx + r * 0.6, gr + r * 0.2, sz + 0.05], r * 1.1, r * 0.8, white(ROCK, 0.6), { kind: STONE, k: 0.8 + 0.25 * rnd(j, 8) }); }
    }
    beam([-GATE_V - 0.55, dy + GATE_H - 0.05, z], [GATE_V + 0.55, dy + GATE_H - 0.05, z], 0.3, 0.26, BEAM, { k: 1.05, top: 0.9 });
    beam([-GATE_V - 0.2, dy + GATE_H - 0.55, z], [GATE_V + 0.2, dy + GATE_H - 0.55, z], 0.14, 0.18, BEAM, { k: 0.95 });
    if (!far) for (const d of [0.42, 0.6]) beam([-W + 0.05, dy - DIP * (d > 0.5 ? 1.6 : 1), back(d)], [W - 0.05, dy - DIP * (d > 0.5 ? 1.6 : 1), back(d)], 0.24, 0.08, GREY, { k: 0.85 }); // (the last boards, down into the path)
    yield;
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), uv: new Float32Array(UV), color: new Float32Array(C), move: new Float32Array(MV), index: P.length / 3 > 65535 ? new Uint32Array(IX) : new Uint16Array(IX) };
}
const DIP = 0.075;
/** all of it at once */
export function buildTimberWhole(b, o) { const g = buildTimber(b, o); for (;;) { const r = g.next(); if (r.done) return r.value; } }
