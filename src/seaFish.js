// Fish and a shark made here in code (no files): bodies lofted along a few drawn profiles, fins laid on, and a skin
// painted by rule from the side (both sides wear the same picture, so there is no seam). seaLife.js swims them as it
// does the scans: nose at -X, back up +Y, one unit long.
//
//   sardine          a bait ball of them wheeling in open water, one flash of silver
//   amberjack        방어: quick, blue over silver, a yellow line down the side
//   butterflyfish    나비고기: a yellow disc with a black bar through the eye, on the reefs
//   moorishIdol      깃대돔: black, white and yellow bands, the back fin drawn out into a long streamer
//   rockbream        돌돔: seven dark bars, about the rocks
//   barracuda        꼬치고기: long and silver, hanging in slow rings
//   tuna             참다랑어: two metres of it, in the deep water, never still
//   sunfish          개복치: the great disc, all alone, sculling with its two tall fins
//   greatWhite       백상아리: in the dangerous waters, bigger than the hammerheads
//
// madeFish(kind) → { parts: [{ geometry, material }], box, far: the coarser body for those far off }
import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const h2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(h2(i, j), h2(i + 1, j), a), mix(h2(i, j + 1), h2(i + 1, j + 1), a), b);
}
const hex = (n) => [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];

/** a smooth curve through [x, y…] rows (monotone cubic, so it never bulges past them) */
function curve(rows, c) {
  const n = rows.length, m = new Array(n).fill(0), d = [];
  for (let i = 0; i < n - 1; i++) d.push((rows[i + 1][c] - rows[i][c]) / (rows[i + 1][0] - rows[i][0]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  return (x) => {
    if (x <= rows[0][0]) return rows[0][c];
    if (x >= rows[n - 1][0]) return rows[n - 1][c];
    let i = 0; while (x > rows[i + 1][0]) i++;
    const h = rows[i + 1][0] - rows[i][0], t = (x - rows[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * rows[i][c] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * rows[i + 1][c] + (t3 - t2) * h * m[i + 1];
  };
}

/* ---------- the kinds ----------
 * body: rows of [x, top, bottom, half width]; round: how boxy the cross section is (2: an ellipse)
 * fins (in the middle plane): { root: [[x, y] …], tip: [[x, y] …] } the same number of points each; thick: a solid one
 * pairs (either side): { at: [x, y, z], out: [x, y, z] of its tip, chord: root's length, end: tip's, sweep, thick }
 * paint(x, y, q): the skin there; q = { t: 0 belly … 1 back, top, bot, fin: in a fin }  → [r, g, b]                      */
const eyeAt = (x, y, ex, ey, r, ring = [0.93, 0.88, 0.7]) => { const d = Math.hypot(x - ex, y - ey) / r; return d > 1.15 ? null : d > 1 ? [0.12, 0.12, 0.13] : d > 0.62 ? ring : d < 0.2 && x < ex ? [0.75, 0.8, 0.85] : [0.02, 0.02, 0.03]; };
const scales = (x, y, n) => { const j = Math.floor(y * n), u = x * n * 0.8 + (j & 1) * 0.5, f = u - Math.floor(u), g = y * n - j; return 1 - 0.16 * ss(0.32, 0.5, Math.hypot(f - 0.5, (g - 0.5) * 0.9)); };
const rays = (a, n) => 0.82 + 0.18 * Math.abs(Math.sin(a * n));
const gill = (x, y, gx, gy, r) => ss(0.012, 0.0, Math.abs(Math.hypot(x - gx, (y - gy) * 0.8) - r)) * (x > gx ? 1 : 0);
const lips = (x, y, mx, my, len) => (x < mx + len ? ss(0.007, 0, Math.abs(y - my + (x - mx) * 0.25)) : 0);

const KIND = {
  sardine: {
    px: [128, 64], n: [11, 8], far: [6, 6], shine: 90, round: 2.1,
    body: [[-0.5, 0.004, -0.008, 0.004], [-0.44, 0.04, -0.045, 0.028], [-0.32, 0.078, -0.09, 0.05], [-0.1, 0.098, -0.115, 0.058], [0.14, 0.074, -0.085, 0.042], [0.32, 0.034, -0.038, 0.016], [0.385, 0.026, -0.028, 0.008]],
    fins: [{ root: [[-0.06, 0.095], [0.02, 0.09], [0.09, 0.08]], tip: [[0.0, 0.17], [0.06, 0.135], [0.11, 0.095]] },
      { root: [[0.12, -0.085], [0.24, -0.058]], tip: [[0.17, -0.115], [0.26, -0.075]] },
      { root: [[0.375, 0.026], [0.38, 0], [0.375, -0.028]], tip: [[0.5, 0.125], [0.425, 0], [0.5, -0.13]] }],
    pairs: [{ at: [-0.27, -0.07, 0.04], out: [-0.15, -0.115, 0.075], chord: 0.045, end: 0.015 }],
    paint(x, y, q) {
      if (q.fin) return mix3([0.62, 0.68, 0.7], [0.42, 0.5, 0.55], ss(0.3, 0.5, x));
      let c = mix3([0.93, 0.95, 0.96], [0.72, 0.8, 0.85], ss(0.25, 0.62, q.t));
      c = mix3(c, [0.1, 0.24, 0.36], ss(0.66, 0.8, q.t));
      const sp = Math.abs(((x + 0.5) * 15) % 1 - 0.5); if (x > -0.3 && x < 0.2 && Math.abs(q.t - 0.6) < 0.05 && sp < 0.2) c = [0.1, 0.16, 0.22]; // (a row of dark spots)
      c = c.map((v) => v * scales(x, y, 60) * (1 - 0.3 * gill(x, y, -0.37, 0, 0.075)));
      return eyeAt(x, y, -0.415, 0.01, 0.021, [0.9, 0.9, 0.85]) || c;
    },
  },
  amberjack: {
    px: [256, 128], n: [16, 10], far: [8, 6], shine: 70, round: 2.15,
    body: [[-0.5, 0.006, -0.012, 0.006], [-0.46, 0.05, -0.045, 0.034], [-0.36, 0.1, -0.088, 0.062], [-0.18, 0.13, -0.125, 0.078], [0.04, 0.118, -0.118, 0.07], [0.24, 0.062, -0.066, 0.038], [0.36, 0.022, -0.024, 0.017], [0.405, 0.022, -0.024, 0.014]],
    fins: [{ root: [[-0.16, 0.128], [-0.02, 0.122], [0.16, 0.086], [0.34, 0.024]], tip: [[-0.08, 0.2], [0.02, 0.155], [0.18, 0.108], [0.36, 0.04]] },
      { root: [[0.06, -0.114], [0.18, -0.085], [0.34, -0.026]], tip: [[0.12, -0.165], [0.2, -0.108], [0.36, -0.042]] },
      { root: [[0.395, 0.022], [0.405, 0], [0.395, -0.024]], tip: [[0.5, 0.155], [0.43, 0], [0.5, -0.16]] }],
    pairs: [{ at: [-0.24, -0.03, 0.074], out: [-0.12, -0.075, 0.12], chord: 0.05, end: 0.02 }, { at: [-0.2, -0.118, 0.03], out: [-0.11, -0.175, 0.055], chord: 0.05, end: 0.02 }],
    paint(x, y, q) {
      if (q.fin) return x > 0.38 ? mix3([0.86, 0.72, 0.2], [0.7, 0.62, 0.22], rays(y, 260)) : mix3([0.82, 0.74, 0.32], [0.5, 0.52, 0.4], ss(0.15, 0.35, Math.abs(y) - 0.02));
      let c = mix3([0.93, 0.94, 0.93], [0.72, 0.79, 0.82], ss(0.2, 0.55, q.t));
      c = mix3(c, [0.12, 0.27, 0.36], ss(0.6, 0.86, q.t));
      c = mix3(c, [0.88, 0.76, 0.22], ss(0.055, 0.02, Math.abs(q.t - 0.6 + (x + 0.1) * 0.05)) * ss(-0.47, -0.4, x)); // (the yellow line)
      c = c.map((v) => v * mix(1, scales(x, y, 62), 0.6) * (1 - 0.32 * gill(x, y, -0.4, 0, 0.115) - 0.6 * lips(x, y, -0.5, -0.004, 0.045)));
      return eyeAt(x, y, -0.425, 0.024, 0.019, [0.88, 0.85, 0.6]) || c;
    },
  },
  butterflyfish: {
    px: [256, 256], n: [14, 10], far: [8, 6], shine: 0, round: 2.0,
    body: [[-0.5, 0.004, -0.02, 0.008], [-0.42, 0.03, -0.045, 0.024], [-0.33, 0.13, -0.12, 0.05], [-0.18, 0.26, -0.235, 0.074], [0.04, 0.315, -0.29, 0.076], [0.22, 0.225, -0.215, 0.05], [0.32, 0.08, -0.08, 0.024], [0.38, 0.056, -0.058, 0.014]],
    fins: [{ root: [[-0.2, 0.245], [-0.06, 0.298], [0.1, 0.3], [0.22, 0.225], [0.32, 0.08]], tip: [[-0.17, 0.32], [-0.03, 0.385], [0.16, 0.4], [0.32, 0.31], [0.35, 0.12]] },
      { root: [[-0.02, -0.285], [0.12, -0.28], [0.23, -0.2], [0.32, -0.08]], tip: [[0.03, -0.355], [0.18, -0.375], [0.32, -0.27], [0.35, -0.12]] },
      { root: [[0.37, 0.056], [0.375, 0], [0.37, -0.058]], tip: [[0.5, 0.1], [0.48, 0], [0.5, -0.1]] }],
    pairs: [{ at: [-0.2, -0.04, 0.07], out: [-0.06, -0.06, 0.14], chord: 0.07, end: 0.05 }, { at: [-0.17, -0.235, 0.02], out: [-0.07, -0.36, 0.05], chord: 0.05, end: 0.012 }],
    paint(x, y, q) {
      let c = mix3([0.98, 0.86, 0.36], [0.97, 0.72, 0.1], ss(0.35, 0.9, q.t));
      if (!q.fin) c = mix3([0.98, 0.95, 0.85], c, ss(-0.5, -0.05, x + y * 0.2 + 0.05)); // (white to the front)
      // fine lines, slanting two ways as a chevron does
      const k = Math.sin((x * 1.0 + Math.abs(y - 0.02) * 0.85) * 92);
      if (!q.fin) c = c.map((v, i) => v * (1 - (i === 2 ? 0.5 : 0.24) * ss(0.45, 0.85, k) * ss(-0.27, -0.2, x)));
      if (q.fin) { c = c.map((v) => v * rays(Math.atan2(y, x + 0.05), 46)); if (x > 0.4) c = mix3(c, [0.96, 0.94, 0.88], ss(0.44, 0.47, x)); }
      const bar = Math.abs(x + 0.335 + (y - 0.02) * -0.28); c = mix3(c, [0.05, 0.045, 0.05], ss(0.036, 0.028, bar)); // (through the eye)
      const back = Math.hypot((x - 0.27) * 1.2, (y - 0.2) * 0.9); c = mix3(c, [0.06, 0.05, 0.05], ss(0.075, 0.055, back)); // (the false eye by the tail)
      if (!q.fin) c = c.map((v) => v * mix(1, scales(x, y, 38), 0.45));
      return (!q.fin && eyeAt(x, y, -0.34, 0.035, 0.026, [0.32, 0.27, 0.2])) || c;
    },
  },
  moorishIdol: {
    px: [256, 256], n: [14, 10], far: [8, 6], shine: 0, round: 2.0,
    body: [[-0.5, 0.0, -0.03, 0.008], [-0.42, 0.025, -0.055, 0.022], [-0.34, 0.12, -0.12, 0.044], [-0.2, 0.25, -0.225, 0.064], [-0.02, 0.29, -0.265, 0.064], [0.15, 0.18, -0.17, 0.04], [0.26, 0.055, -0.058, 0.018], [0.31, 0.045, -0.048, 0.012]],
    fins: [{ root: [[-0.2, 0.245], [-0.12, 0.275], [-0.02, 0.288], [0.12, 0.205], [0.26, 0.06]], tip: [[-0.05, 0.44], [0.12, 0.6], [0.12, 0.42], [0.22, 0.27], [0.3, 0.09]] },
      { root: [[-0.08, -0.255], [0.04, -0.245], [0.15, -0.17], [0.26, -0.06]], tip: [[0.08, -0.4], [0.18, -0.31], [0.26, -0.2], [0.3, -0.09]] },
      { root: [[0.06, 0.545], [0.105, 0.55]], mid: [[0.27, 0.675], [0.28, 0.655]], tip: [[0.5, 0.715], [0.5, 0.708]] },
      { root: [[0.3, 0.045], [0.305, 0], [0.3, -0.048]], tip: [[0.42, 0.12], [0.395, 0], [0.42, -0.12]] }],
    pairs: [{ at: [-0.21, -0.04, 0.06], out: [-0.09, -0.06, 0.12], chord: 0.06, end: 0.04 }],
    paint(x, y, q) {
      const s = x - y * 0.06, W = [0.97, 0.96, 0.9], K = [0.035, 0.035, 0.045], Y = [0.98, 0.82, 0.24];
      let c = W;
      c = mix3(c, Y, ss(0.0, 0.1, s) * (q.fin && x > 0.32 ? 0 : 0.95)); // (yellow aft)
      c = mix3(c, K, ss(-0.375, -0.355, s) * ss(-0.12, -0.14, s)); // the first black band, eye to breast
      c = mix3(c, K, ss(0.1, 0.115, s) * ss(0.225, 0.21, s) * (Math.abs(y) < 0.5 ? 1 : 0)); // the second
      if (x > 0.33 && q.fin && Math.abs(y) < 0.16) c = mix3(K, W, ss(0.385, 0.4, x + Math.abs(y) * -0.1)); // a black tail edged white
      if (y > 0.33) c = mix3(c, W, ss(0.33, 0.42, y)); // the streamer, white
      if (x < -0.36 && y < 0.03) c = mix3(W, Y, ss(0.02, 0.0, Math.abs(x + 0.43) - 0.02) * ss(-0.03, 0.0, y)); // a saddle of yellow on the snout
      if (x < -0.47) c = mix3(K, c, ss(-0.49, -0.47, x));
      if (!q.fin) c = c.map((v) => v * mix(1, scales(x, y, 44), 0.3)); else c = c.map((v) => v * rays(x + y, 90));
      return (!q.fin && eyeAt(x, y, -0.325, 0.06, 0.022, [0.45, 0.3, 0.14])) || c;
    },
  },
  rockbream: {
    px: [256, 128], n: [14, 10], far: [8, 6], shine: 30, round: 2.1,
    body: [[-0.5, -0.02, -0.045, 0.014], [-0.45, 0.05, -0.08, 0.042], [-0.36, 0.13, -0.135, 0.07], [-0.2, 0.205, -0.185, 0.088], [0.0, 0.205, -0.19, 0.084], [0.2, 0.125, -0.12, 0.052], [0.32, 0.052, -0.054, 0.024], [0.385, 0.05, -0.052, 0.016]],
    fins: [{ root: [[-0.2, 0.2], [-0.05, 0.21], [0.12, 0.165], [0.27, 0.08]], tip: [[-0.17, 0.25], [-0.03, 0.265], [0.18, 0.27], [0.32, 0.12]] },
      { root: [[0.04, -0.185], [0.16, -0.145], [0.28, -0.075]], tip: [[0.09, -0.245], [0.22, -0.235], [0.33, -0.11]] },
      { root: [[0.375, 0.05], [0.385, 0], [0.375, -0.052]], tip: [[0.5, 0.125], [0.47, 0], [0.5, -0.125]] }],
    pairs: [{ at: [-0.2, -0.05, 0.082], out: [-0.07, -0.08, 0.15], chord: 0.07, end: 0.045 }, { at: [-0.16, -0.18, 0.03], out: [-0.05, -0.27, 0.06], chord: 0.055, end: 0.02 }],
    paint(x, y, q) {
      let c = mix3([0.86, 0.88, 0.86], [0.6, 0.66, 0.66], ss(0.3, 1, q.t));
      // seven dark bars, the first through the eye; crisp, and a little uneven
      const w = x + 0.005 * Math.sin(y * 21 + x * 9);
      for (const [bx, bw] of [[-0.4, 0.024], [-0.285, 0.03], [-0.165, 0.032], [-0.045, 0.032], [0.075, 0.03], [0.19, 0.026], [0.3, 0.024], [0.4, 0.016]]) c = mix3(c, [0.07, 0.075, 0.09], ss(bw + 0.008, bw - 0.004, Math.abs(w - bx - y * 0.06)));
      if (q.fin) c = mix3(c, [0.16, 0.17, 0.19], 0.6 * ss(0.02, 0.07, Math.abs(y) - 0.12)).map((v) => v * rays(x * 1.2 + y, 95));
      else c = c.map((v) => v * mix(1, scales(x, y, 70), 0.7) * (1 - 0.25 * gill(x, y, -0.38, 0, 0.14)));
      if (x < -0.455 && y > -0.075 && y < 0.03) c = mix3([0.55, 0.52, 0.47], c, ss(-0.475, -0.455, x)); // (its beak)
      return (!q.fin && eyeAt(x, y, -0.395, 0.052, 0.022, [0.42, 0.34, 0.22])) || c;
    },
  },
  barracuda: {
    px: [256, 64], n: [20, 8], far: [9, 6], shine: 80, round: 2.3,
    body: [[-0.5, -0.004, -0.018, 0.006], [-0.44, 0.022, -0.028, 0.02], [-0.34, 0.044, -0.04, 0.032], [-0.2, 0.058, -0.052, 0.042], [0.02, 0.062, -0.058, 0.044], [0.22, 0.046, -0.044, 0.032], [0.36, 0.026, -0.026, 0.016], [0.42, 0.026, -0.026, 0.01]],
    fins: [{ root: [[-0.06, 0.062], [0.03, 0.061]], tip: [[-0.02, 0.105], [0.035, 0.08]] }, { root: [[0.2, 0.05], [0.29, 0.036]], tip: [[0.25, 0.105], [0.3, 0.055]] },
      { root: [[0.2, -0.047], [0.29, -0.035]], tip: [[0.25, -0.1], [0.3, -0.053]] }, { root: [[0.415, 0.026], [0.42, 0], [0.415, -0.026]], tip: [[0.5, 0.1], [0.45, 0], [0.5, -0.1]] }],
    pairs: [{ at: [-0.2, -0.015, 0.04], out: [-0.13, -0.04, 0.07], chord: 0.03, end: 0.014 }],
    paint(x, y, q) {
      if (q.fin) return mix3([0.42, 0.46, 0.45], [0.16, 0.19, 0.2], ss(0.42, 0.47, x));
      let c = mix3([0.94, 0.95, 0.94], [0.72, 0.79, 0.8], ss(0.25, 0.6, q.t));
      c = mix3(c, [0.2, 0.31, 0.33], ss(0.64, 0.86, q.t));
      const b = (x * 26) % 1; if (x > -0.25 && x < 0.38 && q.t > 0.5) c = mix3(c, [0.16, 0.24, 0.27], ss(0.3, 0.1, Math.abs(((b + 1) % 1) - 0.5 + (q.t - 0.7) * 0.5)) * 0.55); // (chevrons down the back)
      c = c.map((v) => v * mix(1, scales(x, y, 100), 0.4) * (1 - 0.3 * gill(x, y, -0.33, 0, 0.05)));
      if (x < -0.37 && Math.abs(y + 0.012 + (x + 0.5) * 0.07) < 0.0045) c = [0.1, 0.1, 0.1]; // (a long jaw)
      return eyeAt(x, y, -0.385, 0.014, 0.013, [0.9, 0.88, 0.7]) || c;
    },
  },
  tuna: {
    px: [256, 128], n: [22, 14], far: [9, 8], shine: 75, round: 2.0,
    body: [[-0.5, 0.002, -0.008, 0.004], [-0.455, 0.045, -0.04, 0.036], [-0.36, 0.094, -0.088, 0.072], [-0.2, 0.13, -0.128, 0.098], [-0.02, 0.134, -0.136, 0.1], [0.16, 0.094, -0.1, 0.07], [0.3, 0.036, -0.04, 0.03], [0.39, 0.012, -0.013, 0.02], [0.42, 0.013, -0.014, 0.012]],
    fins: [{ root: [[-0.2, 0.128], [-0.1, 0.134], [0.0, 0.132]], tip: [[-0.15, 0.2], [-0.06, 0.165], [0.02, 0.14]] },
      { root: [[0.03, 0.128], [0.09, 0.115]], tip: [[0.17, 0.225], [0.175, 0.2]] }, { root: [[0.06, -0.128], [0.12, -0.113]], tip: [[0.19, -0.225], [0.195, -0.2]] },
      ...[0.17, 0.215, 0.26, 0.305, 0.35].flatMap((x, i) => { const t = [0.087, 0.068, 0.05, 0.035, 0.021][i]; return [{ root: [[x, t], [x + 0.022, t - 0.008]], tip: [[x + 0.034, t + 0.016], [x + 0.036, t + 0.004]] }, { root: [[x, -t - 0.004], [x + 0.022, -t + 0.006]], tip: [[x + 0.034, -t - 0.02], [x + 0.036, -t - 0.006]] }]; }), // (the row of little yellow finlets)
      { root: [[0.405, 0.013], [0.42, 0], [0.405, -0.014]], tip: [[0.5, 0.185], [0.437, 0], [0.5, -0.185]] }],
    pairs: [{ at: [-0.27, 0.0, 0.085], out: [-0.08, -0.03, 0.135], chord: 0.05, end: 0.012 }, { at: [-0.21, -0.126, 0.03], out: [-0.14, -0.175, 0.05], chord: 0.04, end: 0.015 }],
    paint(x, y, q) {
      if (q.fin) return x > 0.39 ? [0.16, 0.2, 0.27] : x > 0.165 && Math.abs(y) < 0.135 ? [0.93, 0.78, 0.2] : x > 0.02 ? mix3([0.6, 0.56, 0.3], [0.3, 0.32, 0.34], 0.4) : [0.32, 0.38, 0.45];
      let c = mix3([0.92, 0.93, 0.93], [0.68, 0.75, 0.8], ss(0.2, 0.5, q.t));
      c = mix3(c, [0.05, 0.1, 0.2], ss(0.55, 0.72, q.t + 0.05 * Math.sin(x * 7)));
      c = c.map((v) => v * (1 + 0.07 * Math.sin(x * 150 + y * 40) * ss(0.45, 0.2, q.t)) * (1 - 0.3 * gill(x, y, -0.42, 0, 0.13) - 0.6 * lips(x, y, -0.5, 0.0, 0.06)));
      return eyeAt(x, y, -0.41, 0.022, 0.015, [0.78, 0.8, 0.76]) || c;
    },
  },
  sunfish: {
    px: [256, 256], n: [20, 14], far: [10, 8], shine: 0, round: 1.9,
    body: [[-0.5, 0.0, -0.04, 0.014], [-0.47, 0.06, -0.09, 0.04], [-0.38, 0.17, -0.185, 0.078], [-0.2, 0.275, -0.275, 0.108], [0.02, 0.31, -0.305, 0.112], [0.24, 0.29, -0.285, 0.084], [0.38, 0.25, -0.245, 0.045], [0.45, 0.215, -0.21, 0.018]],
    fins: [{ root: [[0.17, 0.3], [0.3, 0.275], [0.42, 0.23]], tip: [[0.33, 0.7], [0.4, 0.68], [0.45, 0.4]] }, { root: [[0.17, -0.295], [0.3, -0.27], [0.42, -0.225]], tip: [[0.33, -0.69], [0.4, -0.67], [0.45, -0.39]] },
      { root: [[0.44, 0.215], [0.45, 0.1], [0.45, 0], [0.45, -0.1], [0.44, -0.21]], tip: [[0.47, 0.23], [0.5, 0.12], [0.49, 0], [0.5, -0.12], [0.47, -0.22]] }],
    pairs: [{ at: [-0.13, 0.01, 0.105], out: [-0.02, 0.05, 0.19], chord: 0.09, end: 0.07 }],
    paint(x, y, q) {
      let c = mix3([0.82, 0.83, 0.82], [0.42, 0.47, 0.52], ss(0.35, 0.95, q.t));
      if (q.fin) c = [0.38, 0.43, 0.48].map((v) => v * (0.9 + 0.1 * Math.sin(x * 60 + y * 18)));
      const m = noise(x * 11 + 3, y * 11) * 0.6 + noise(x * 27, y * 27 + 9) * 0.4; c = c.map((v) => v * (0.8 + 0.4 * m)); // (mottled, rough as sandpaper)
      c = mix3(c, [0.86, 0.87, 0.86], 0.5 * ss(0.62, 0.72, noise(x * 16 + 40, y * 16)) * (q.fin ? 0.3 : 1));
      c = c.map((v) => v * (1 - 0.4 * ss(0.022, 0.012, Math.hypot((x + 0.2) * 1.5, y - 0.02)))); // (the small round gill)
      if (x < -0.475) c = mix3([0.3, 0.3, 0.31], c, ss(-0.492, -0.475, x));
      return (!q.fin && eyeAt(x, y, -0.375, 0.045, 0.022, [0.72, 0.72, 0.7])) || c;
    },
  },
  greatWhite: {
    px: [512, 256], n: [40, 22], far: [16, 12], shine: 28, round: 2.05,
    // a blunt cone of a snout, deepest at the breast, a thin wrist before the tail
    body: [[-0.5, -0.004, -0.014, 0.006], [-0.485, 0.012, -0.026, 0.022], [-0.45, 0.034, -0.04, 0.043], [-0.4, 0.056, -0.056, 0.06], [-0.32, 0.081, -0.082, 0.078], [-0.2, 0.103, -0.106, 0.092], [-0.06, 0.108, -0.108, 0.093], [0.1, 0.082, -0.08, 0.07], [0.24, 0.046, -0.044, 0.038], [0.34, 0.021, -0.021, 0.026], [0.4, 0.018, -0.018, 0.022], [0.43, 0.02, -0.018, 0.012]],
    fins: [
      { root: [[-0.14, 0.104], [-0.09, 0.107], [-0.04, 0.106], [0.005, 0.101]], tip: [[0.0, 0.225], [0.012, 0.224], [0.02, 0.21], [0.022, 0.17]], mid: [[-0.075, 0.175], [-0.035, 0.18], [-0.005, 0.17], [0.012, 0.13]], thick: 0.014 },
      { root: [[0.22, 0.051], [0.25, 0.044]], tip: [[0.25, 0.068], [0.262, 0.064]], thick: 0.004 },
      { root: [[0.24, -0.044], [0.27, -0.036]], tip: [[0.27, -0.062], [0.282, -0.057]], thick: 0.004 },
      { root: [[0.4, 0.018], [0.42, 0.012], [0.432, 0.004], [0.436, -0.002]], tip: [[0.492, 0.16], [0.5, 0.158], [0.494, 0.138], [0.486, 0.12]], mid: [[0.448, 0.09], [0.462, 0.082], [0.468, 0.068], [0.464, 0.052]], thick: 0.01 },
      { root: [[0.4, -0.018], [0.42, -0.012], [0.432, -0.004], [0.436, 0.002]], tip: [[0.468, -0.118], [0.476, -0.116], [0.474, -0.1], [0.468, -0.088]], mid: [[0.436, -0.07], [0.448, -0.063], [0.454, -0.052], [0.453, -0.04]], thick: 0.01 }],
    pairs: [{ at: [-0.225, -0.068, 0.078], out: [-0.06, -0.135, 0.255], chord: 0.105, end: 0.022, thick: 0.013, bow: 0.03 }, { at: [0.1, -0.072, 0.03], out: [0.16, -0.095, 0.07], chord: 0.05, end: 0.018, thick: 0.005 }],
    keel: 1,
    paint(x, y, q) {
      const n = noise(x * 34, y * 60) * 0.5 + noise(x * 90 + 7, y * 140) * 0.5;
      // slate over white, the line between them ragged and wandering
      const edge = 0.42 + 0.06 * Math.sin(x * 11 + 1) + 0.1 * (noise(x * 22, 3) - 0.5) + 0.05 * (noise(x * 70, 9) - 0.5);
      const back = mix3([0.36, 0.395, 0.42], [0.255, 0.285, 0.315], ss(0.5, 0.95, q.t)), W = [0.86, 0.87, 0.86];
      let c = q.fin ? (q.pair ? mix3(W, back, q.pair) : back) : mix3(W, back, ss(edge - 0.025, edge + 0.025, q.t));
      c = c.map((v) => v * (0.93 + 0.14 * n));
      if (q.fin && !q.pair && y > 0.19 && x < 0.1) c = c.map((v) => v * 0.86);
      if (!q.fin) {
        for (let k = 0; k < 5; k++) { const gx = -0.285 + k * 0.016; c = c.map((v) => v * (1 - 0.6 * ss(0.0035, 0.0012, Math.abs(x - gx - (y + 0.01) * 0.12)) * ss(0.05, 0.035, Math.abs(y + 0.012)))); } // (five gill slits)
        // the mouth: a dark curve under the snout, red within, the teeth along its upper edge
        const my = -0.031 - 0.022 * ss(-0.47, -0.4, x) + 0.012 * ss(-0.41, -0.385, x), o = 0.0135 * ss(-0.478, -0.455, x) * ss(-0.382, -0.4, x);
        if (o > 0.001 && y < my + o * 0.4 && y > my - o) { const tooth = Math.abs(((x * 150) % 1 + 1) % 1 - 0.5) * 2; c = y > my + o * 0.4 - o * 0.75 * (1 - tooth) ? [0.95, 0.94, 0.9] : [0.24, 0.07, 0.07]; }
        else if (o > 0.001 && Math.abs(y - my - o * 0.5) < 0.0022) c = c.map((v) => v * 0.55);
        if (Math.hypot(x + 0.476, (y - 0.0) * 1.4) < 0.0045) c = [0.12, 0.12, 0.13]; // (a nostril)
        if (Math.hypot(x + 0.432, y - 0.013) < 0.0088) return Math.hypot(x + 0.434, y - 0.016) < 0.0022 ? [0.6, 0.64, 0.68] : [0.015, 0.015, 0.02]; // (the black eye)
      }
      return c;
    },
  },
  // the scanned dolphin as it looks from afar (seaLife.js draws this one past some forty metres): the same outline, a tenth of the triangles
  dolphinFar: {
    px: [64, 64], n: [16, 8], far: [10, 6], shine: 0, round: 2.0,
    body: [[-0.5, -0.05, -0.085, 0.012], [-0.44, -0.012, -0.1, 0.034], [-0.36, 0.024, -0.106, 0.056], [-0.2, 0.064, -0.108, 0.078], [-0.02, 0.078, -0.11, 0.08], [0.12, 0.056, -0.09, 0.063], [0.26, 0.002, -0.08, 0.042], [0.38, -0.036, -0.078, 0.022], [0.44, -0.054, -0.076, 0.012]],
    fins: [{ root: [[-0.06, 0.082], [0.0, 0.075], [0.055, 0.068]], tip: [[0.03, 0.166], [0.05, 0.16], [0.06, 0.12]] }],
    pairs: [{ at: [0.4, -0.066, 0.004], out: [0.49, -0.075, 0.153], chord: 0.09, end: 0.015 }, { at: [-0.24, -0.09, 0.06], out: [-0.14, -0.155, 0.135], chord: 0.07, end: 0.02 }],
    paint: (x, y, q) => (q.fin ? [0.3, 0.32, 0.34] : mix3([0.56, 0.57, 0.57], [0.31, 0.33, 0.35], ss(0.3, 0.6, q.t))),
  },
};
export const MADE_FISH = Object.keys(KIND).filter((k) => k !== 'dolphinFar');

/* ---------- building one ---------- */
const STRIP = 0.9; // u from here on is the fins either side (their picture stands apart from the side view)

/** a drawn edge with a point more between each two, on the curve through them */
function rounder(p) {
  const out = [], at = (i) => p[clamp(i, 0, p.length - 1)];
  for (let i = 0; i < p.length - 1; i++) { const a = at(i - 1), b = p[i], c = p[i + 1], d = at(i + 2); out.push(b, [0, 1].map((k) => (9 * (b[k] + c[k]) - a[k] - d[k]) / 16)); }
  out.push(p[p.length - 1]); return out;
}
function extent(K) {
  let lo = 1e9, hi = -1e9;
  for (const r of K.body) { hi = Math.max(hi, r[1]); lo = Math.min(lo, r[2]); }
  for (const f of K.fins) for (const p of [...f.root, ...f.tip]) { hi = Math.max(hi, p[1]); lo = Math.min(lo, p[1]); }
  const m = (hi - lo) * 0.02; return [lo - m, hi + m];
}
export function fishGeometry(kind, coarse = false) {
  const K = KIND[kind], [NX, NS] = coarse ? K.far : K.n, [lo, hi] = extent(K);
  const top = curve(K.body, 1), bot = curve(K.body, 2), wid = curve(K.body, 3);
  const x0 = K.body[0][0], x1 = K.body[K.body.length - 1][0];
  const pos = [], uv = [], idx = [], vert = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u, v); return pos.length / 3 - 1; };
  const side = (x, y) => [(x + 0.5) * (STRIP - 0.02), (y - lo) / (hi - lo)];
  // the body: rings, closer together toward the nose, where it turns fastest
  const rings = [];
  for (let i = 0; i <= NX; i++) {
    const a = i / NX, x = mix(x0, x1, a * a * 0.45 + a * 0.55), t = top(x), b = bot(x), w = wid(x), cy = (t + b) / 2, ry = (t - b) / 2, ring = [];
    for (let k = 0; k < NS; k++) {
      const g = k / NS * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), e = 2 / K.round;
      const y = cy + ry * Math.sign(c) * Math.abs(c) ** e;
      let z = w * Math.sign(s) * Math.abs(s) ** e;
      if (K.keel && x > 0.3) z *= 1 + 0.7 * ss(0.32, 0.38, x) * (Math.abs(s) > 0.9 ? 1 : 0); // (the keel before a great shark's tail)
      ring.push(vert(x, y, z, ...side(x, y)));
    }
    rings.push(ring);
  }
  for (let i = 0; i < NX; i++) for (let k = 0; k < NS; k++) {
    const a = rings[i][k], b = rings[i][(k + 1) % NS], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % NS];
    idx.push(a, b, c, b, d, c);
  }
  { const n = vert(x0 - 0.002, (top(x0) + bot(x0)) / 2, 0, ...side(x0, (top(x0) + bot(x0)) / 2)); for (let k = 0; k < NS; k++) idx.push(n, rings[0][(k + 1) % NS], rings[0][k]); }
  // the fins of the middle plane: a sheet, or (thick) a leaf with two faces, full at the root and sharp at its edges
  for (const f0 of K.fins) {
    const f = coarse || f0.root.length < 3 ? f0 : { ...f0, root: rounder(f0.root), tip: rounder(f0.tip), ...(f0.mid ? { mid: rounder(f0.mid) } : {}) };
    const rows = f.mid ? [f.root, f.mid, f.tip] : [f.root, f.tip], n = f.root.length;
    if (f.thick && !coarse) {
      for (const sg of [1, -1]) {
        const g = rows.map((row, r) => row.map(([x, y], i) => vert(x, y - (r === 0 ? Math.sign(y) * 0.012 : 0), sg * f.thick * (r === 0 ? 1 : r === rows.length - 1 ? 0.06 : 0.55) * Math.sin(Math.PI * clamp((i + 0.35) / (n - 0.15))) ** 0.8 * (i === 0 || i === n - 1 ? 0 : 1), ...side(x, y))));
        for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n - 1; i++) { const a = g[r][i], b = g[r][i + 1], c = g[r + 1][i], d = g[r + 1][i + 1], up = f.root[0][1] >= 0 ? 1 : -1; if (sg * up > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
      }
    } else {
      const g = rows.map((row, r) => row.map(([x, y]) => vert(x, y - (r === 0 ? Math.sign(y) * Math.min(0.012, Math.abs(y) * 0.3) : 0), 0, ...side(x, y))));
      for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n - 1; i++) { const a = g[r][i], b = g[r][i + 1], c = g[r + 1][i], d = g[r + 1][i + 1]; idx.push(a, b, c, b, d, c); }
    }
  }
  // the fins either side
  (K.pairs || []).forEach((p, pi) => {
    if (coarse && pi > 0 && kind !== 'dolphinFar') return;
    const [ax, ay, az] = p.at, [ox, oy, oz] = p.out, N = p.thick && !coarse ? 5 : 2, V = (v) => (pi + clamp(v, 0.03, 0.97)) / K.pairs.length;
    for (const s of [1, -1]) for (const face of p.thick && !coarse ? [1, -1] : [0]) {
      const g = [];
      for (let r = 0; r <= N; r++) {
        const t = r / N, c = mix(p.chord, p.end, t ** 0.85), bow = (p.bow || 0) * Math.sin(t * Math.PI) * -1, x = mix(ax, ox, t) + bow, y = mix(ay, oy, t), z = mix(az, oz, t), row = [];
        for (let i = 0; i <= 2; i++) { const e = i / 2; row.push(vert(x + c * e, y + (face * (p.thick || 0) * (1 - t * 0.85) * (i === 1 ? 1 : 0)) - (i === 1 ? 0 : 0.0), s * z, STRIP + 0.005 + (1 - STRIP - 0.01) * e, V(t))); }
        g.push(row);
      }
      for (let r = 0; r < N; r++) for (let i = 0; i < 2; i++) { const a = g[r][i], b = g[r][i + 1], c = g[r + 1][i], d = g[r + 1][i + 1]; if (s * (face || 1) > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** its skin, worked out dot by dot: { w, h, data (rgba, sRGB) }, the first row the lowest */
export function fishSkin(kind) { const it = skinRows(kind); let q; do q = it.next(); while (!q.done); return q.value; }
function* skinRows(kind) {
  const K = KIND[kind], [w, h] = K.px, [lo, hi] = extent(K), data = new Uint8Array(w * h * 4);
  const top = curve(K.body, 1), bot = curve(K.body, 2), x1 = K.body[K.body.length - 1][0], n = (K.pairs || []).length || 1;
  for (let j = 0; j < h; j++) { if (j & 1) yield; for (let i = 0; i < w; i++) {
    const u = (i + 0.5) / w, v = (j + 0.5) / h; let c;
    if (u >= STRIP) { // a fin at its side: its root to its tip, up the strip
      const pv = v * n % 1, e = (u - STRIP) / (1 - STRIP), at = K.pairs ? K.pairs[Math.min(n - 1, Math.floor(v * n))].at : [0, 0, 0];
      c = K.paint(at[0] + e * 0.05, at[1] < 0 ? Math.min(-0.01, at[1]) : at[1], { t: 0.45, top: 0, bot: 0, fin: true, pair: kind === 'greatWhite' ? 0.75 + 0.25 * pv : 0.5 });
      if (kind !== 'greatWhite') c = c.map((q) => q * (0.86 + 0.14 * Math.abs(Math.sin(e * 16))));
    } else {
      const x = u / (STRIP - 0.02) - 0.5, y = lo + v * (hi - lo), xx = Math.min(x1, x), t = top(xx), b = bot(xx), fin = x > x1 + 0.002 || y > t + 0.004 || y < b - 0.004;
      c = K.paint(x, y, { t: clamp((y - b) / Math.max(1e-4, t - b)), top: t, bot: b, fin });
    }
    const o = (j * w + i) * 4;
    data[o] = clamp(c[0]) * 255; data[o + 1] = clamp(c[1]) * 255; data[o + 2] = clamp(c[2]) * 255; data[o + 3] = 255;
  } }
  return { w, h, data };
}

const made = new Map(), waiting = []; let job = null;
function finish(kind, s) {
  const t = new THREE.DataTexture(s.data, s.w, s.h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
  const geometry = fishGeometry(kind), material = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
  const m = { parts: [{ geometry, material }], box: geometry.boundingBox.clone(), far: fishGeometry(kind, true), shine: KIND[kind].shine };
  made.set(kind, m); return m;
}
/** the fish itself, made here and now if it is not yet, and kept */
export function madeFish(kind) { return made.get(kind) || (KIND[kind] ? finish(kind, fishSkin(kind)) : null); }
/** the fish if it is made already, else null (and then it is next to be made: makeFish) */
export function fishMade(kind) {
  const m = made.get(kind); if (m) return m;
  if (KIND[kind] && !waiting.includes(kind) && !(job && job.kind === kind)) waiting.push(kind);
  return null;
}
/** a little of the making, each frame: at most ms of it (a skin is some tens of milliseconds, too many for one frame) */
export function makeFish(ms = 1.5) {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    if (!job) { const kind = waiting.shift(); if (!kind) return; job = { kind, it: skinRows(kind) }; }
    const q = job.it.next();
    if (q.done) { finish(job.kind, q.value); job = null; return; }
  }
}
