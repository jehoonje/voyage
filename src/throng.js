// Which of a wood's trees can be seen at all (빽빽한 숲에서 앞 나무에 가린 것): in a close wood of giants nearly all that stands further in is
// hidden by what stands before it, and there only a tip shows over the others, or a foot between the trunks. From the nearest on outward:
// every way round, at which heights (as slopes from the eye) two crowns or more already stand one behind the other; of each next tree, only what lies outside
// that is drawn (leaFirs.js). Worked out a little at a time, and again every step or so; till then it errs toward showing: each tree hides
// a little less than it does, and is asked to show a little more.
export const WAYS = 1024, NEAR = 12; // ways round; m: nothing nearer than this hides anything (a step to the side, and it no longer would)
const TAU = Math.PI * 2, BIN = 3, BOTTOM = -0.36, RISE = 0.0125, WORDS = 3, UP = WORDS * 32; // m; the lowest slope kept, a step of it, and how many
const one = new Uint32Array(WAYS * WORDS), two = new Uint32Array(WAYS * WORDS), all = new Uint32Array(WORDS), up = new Uint32Array(WORDS), deep = new Uint8Array(WAYS), DEEP = 12; // (deep: how many crowns stand one behind the other; past so many, no foot of another shows between the trunks either)
/** the steps from a up to b (without), as bits */
const span = (out, a, b) => { for (let w = 0; w < WORDS; w++) { const p = Math.max(0, a - w * 32), q = Math.min(32, b - w * 32); out[w] = q <= p ? 0 : (q - p === 32 ? 0xffffffff : ((1 << (q - p)) - 1) << p); } return out; };

/**
 * T: the trees, [x, its foot's height, z, girth, height (how much larger than the model)] each, n of them; shape: of the model, { full, top: how high its
 * crown is whole and ends, wide: how far out it goes at the foot }; hills: skyline.js, or none; show(i, from, to): tree i shows between these heights (model's).
 * Yields now and then.
 */
export function* throng(T, n, ex, ey, ez, far, shape, hills, show) {
  const bins = Math.ceil(far / BIN) + 1, count = new Int32Array(bins + 1), D = new Float32Array(n), by = new Int32Array(n), HW = hills && !hills.blind ? hills.ways : 0;
  for (let i = 0; i < n; i++) { const d = Math.hypot(T[i * 5] - ex, T[i * 5 + 2] - ez); D[i] = d; if (d < far) count[Math.floor(d / BIN) + 1]++; if ((i & 4095) === 4095) yield; }
  for (let b = 0; b < bins; b++) count[b + 1] += count[b]; const sum = count[bins]; for (let i = 0; i < n; i++) if (D[i] < far) by[count[Math.floor(D[i] / BIN)]++] = i; yield;
  one.fill(0); two.fill(0); deep.fill(0);
  for (let q = 0; q < sum; q++) {
    if ((q & 255) === 255) yield;
    const i = by[q], o = i * 5, d = D[i], foot = T[o + 1], sw = T[o + 3], sh = T[o + 4], r = shape.wide * sw + 0.8, a = (Math.atan2(T[o] - ex, T[o + 2] - ez) / TAU) * WAYS, slack = 1.5 / d + 0.01;
    let from = 0, to = 1e9, shut = 255;
    if (d > NEAR * 2) { // at which heights is it hidden all its breadth over, and what of it does that leave?
      const w = (r / d / TAU) * WAYS + 0.5; let hill = 1e9; all.fill(0xffffffff); for (let k = Math.floor(a - w), e = Math.ceil(a + w); k <= e; k++) { const b = (k & (WAYS - 1)) * WORDS; all[0] &= two[b]; all[1] &= two[b + 1]; all[2] &= two[b + 2]; if (deep[k & (WAYS - 1)] < shut) shut = deep[k & (WAYS - 1)]; }
      if (HW) { const u = HW / WAYS, k = hills.step(d - r); hill = k < 0 ? -1e9 : 1e9; if (k >= 0) for (let c = Math.floor((a - w) * u) - 1, e = Math.ceil((a + w) * u) + 1; c <= e; c++) hill = Math.min(hill, hills.line(c, k)); hill -= slack; span(up, 0, Math.max(0, Math.min(UP, Math.floor((hill - BOTTOM) / RISE)))); for (let w = 0; w < WORDS; w++) all[w] |= up[w]; }
      const low = foot - 2.6 - ey, high = foot + shape.top * sh + 0.8 - ey, b0 = Math.floor((low / (low > 0 ? d + r : d - r) - BOTTOM) / RISE), b1 = Math.ceil((high / (high > 0 ? d - r : d + r) - BOTTOM) / RISE);
      if (b0 >= 0 && b1 <= UP) { // (the longest stretch of it that is hidden)
        let at = 0, len = 0, run = 0; for (let b = b0; b <= b1; b++) { if (b < b1 && (all[b >> 5] >>> (b & 31)) & 1) run++; else { if (run > len) { len = run; at = b - run; } run = 0; } }
        if (len) { const s1 = BOTTOM + at * RISE, s0 = BOTTOM + (at + len) * RISE, y1 = (ey + s1 * (s1 > 0 ? d + r : d - r) + 0.4 - foot) / sh, y0 = (ey + s0 * (s0 > 0 ? d - r : d + r) - 0.4 - foot) / sh; if (at === b0 && at + len === b1) continue; if (at === b0) from = y0; else if (at + len === b1) to = y1; else if (y0 > y1 + 0.3) { to = y1; from = y0; } }
      }
    }
    if (to < 1e9) { if (shut < DEEP || to > shape.full) show(i, 0, to); if (from > 0) show(i, from, 1e9); } else show(i, from, 1e9);
    // and what it hides itself: a cone, a little narrower than it is (the air between its sprays; the step one may have taken since)
    const W = shape.wide * sw * 0.74 - 1.4; if (d < NEAR || W < 0.5) continue;
    const y = foot + shape.full * sh + 0.4 - ey, l = Math.ceil(((y / (y > 0 ? d - W : d + W)) - BOTTOM) / RISE), v = W / d, k0 = Math.ceil(a - (v / TAU) * WAYS), k1 = Math.floor(a + (v / TAU) * WAYS);
    for (let k = k0; k <= k1; k++) {
      const t = 1 - (Math.abs(k - a) * TAU) / WAYS / v, h = Math.floor(((foot + (shape.full + (shape.top - shape.full) * t) * sh - 1 - ey) / d - BOTTOM) / RISE), b = (k & (WAYS - 1)) * WORDS; if (deep[k & (WAYS - 1)] < 255) deep[k & (WAYS - 1)]++; if (h <= l) continue;
      span(up, Math.max(0, l), Math.min(UP, h)); for (let w = 0; w < WORDS; w++) { two[b + w] |= one[b + w] & up[w]; one[b + w] |= up[w]; }
    }
  }
}
