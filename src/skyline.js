// What the hills hide (언덕 너머는 그리지 않는다): among the great meadows' steep hills most of the land about one lies behind some slope or
// other. From where the eye is, how high the land stands against the sky, every way round, and how that grows with the distance; what
// stays under that line is behind a hill, and need not be drawn at all (sheetBlades.js, leaFirs.js). It always errs toward showing: the
// land is taken a little lower than it is, the eye a little higher, and a thing counts as hidden only if it is so to both sides too.
import { HEAVE } from './leaHeave.js';
export const WAYS = 512, FIRST = 18, GROW = 1.07, STEPS = 50; // how many ways round; the nearest slope asked of, m; each next so much further (the last some 500 m off)
const SIN = new Float32Array(WAYS), COS = new Float32Array(WAYS), FAR = new Float32Array(STEPS), LG = Math.log(GROW), TAU = Math.PI * 2;
for (let a = 0; a < WAYS; a++) { SIN[a] = Math.sin((a / WAYS) * TAU); COS[a] = Math.cos((a / WAYS) * TAU); }
for (let k = 0; k < STEPS; k++) FAR[k] = FIRST * GROW ** k;
const LOW = 0.5, OVER = 0.6, MOVED = 1, SLACK = 0.012; // m: the land so much lower, the eye so much higher; how far it may go before all is asked again; and a little more, as a slope

/** land(x, z): how high the ground is there, or -1e9 where that isn't known yet */
export function createSkyline(land) {
  const S = new Float32Array(WAYS * STEPS).fill(-1e9); let ex = 1e9, ey = 0, ez = 1e9, seen = -1, turn = 0, blind = true, loose = 0;
  return {
    ways: WAYS, /** goes up when it has been asked again */ get turn() { return turn; }, get blind() { return blind; }, get version() { return seen; },
    /** the eye; version: goes up when more of the land is known */
    look(x, y, z, version = 0) {
      const sl = HEAVE.amp > 0 ? Math.ceil(HEAVE.slack) * 2 : 0; if (Math.abs(x - ex) + Math.abs(z - ez) < MOVED && Math.abs(y - ey) < 0.3 && version === seen && sl === loose) return false; loose = sl; // (the land in waves: a hill may lie so much lower, and what is behind it stand so much higher)
      ex = x; ey = y; ez = z; seen = version; turn++; blind = y - land(x, z) > 90; if (blind) return true; // (high over it all there is little to hide)
      const e = y + OVER + loose;
      for (let a = 0; a < WAYS; a++) { const s = SIN[a], c = COS[a]; let m = -1e9; for (let k = 0, o = a * STEPS; k < STEPS; k++) { const d = FAR[k], v = (land(x + s * d, z + c * d) - LOW - e) / d; if (v > m) m = v; S[o + k] = m; } }
      return true;
    },
    /** how high (as a slope from the eye) all is hidden at d m off, the way a (in WAYS, whole) */
    line(a, k) { return S[(a & (WAYS - 1)) * STEPS + k]; },
    /** the last step before d m */
    step(d) { return d < FIRST ? -1 : Math.min(STEPS - 1, Math.floor(Math.log(d / FIRST) / LG)); },
    /** is a thing r m about (x, z), no higher than top, wholly behind a hill? */
    hides(x, z, r, top) {
      if (blind) return false; const dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz), near = d - r, k = near < FIRST * 1.5 ? -1 : Math.min(STEPS - 1, Math.floor(Math.log(near / FIRST) / LG)); if (k < 0) return false;
      const up = top - ey, v = up / (up > 0 ? near : d + r) + SLACK, a = (Math.atan2(dx, dz) / TAU) * WAYS, w = ((r + 2) / d / TAU) * WAYS + 1;
      for (let i = Math.floor(a - w), n = Math.ceil(a + w); i <= n; i++) if (S[(i & (WAYS - 1)) * STEPS + k] < v) return false;
      return true;
    },
  };
}
