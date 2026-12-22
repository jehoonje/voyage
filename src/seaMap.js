// The sea round the eye, as maps for the shaders (ocean.js): how open the sea is (the swell's mask), where the beach
// beside it is, and how deep the water is, finely, for the surf (surf.js). Pure: no three.js and no page, so the work
// can run off the main thread (seaWorker.js) and never stall a frame; a machine without workers runs the same jobs a
// few rows a frame.
import { sample, biome } from './world.js';

/** how much swell (0..1) the sea at (x, z) carries: none on dry land, in rivers and swamps, easing in from the shallows */
export function openSea(x, z) {
  const s = sample(x, z);
  if (s.h > -0.4 || biome(s) !== 'sea') return 0;
  const d = -s.h, t = Math.min(1, Math.max(0, (d - 0.6) / 6.4));
  return t * t * (3 - 2 * t);
}

/** one texel of the sea mask at (x, z): [how open (openSea), the sea itself here (0/1), how deep (m)] */
export function seaTexel(x, z) {
  const s = sample(x, z), sea = biome(s) === 'sea';
  if (!sea || s.h > -0.4) return [0, sea ? 1 : 0, sea ? Math.max(0, -s.h) : 0];
  const d = -s.h, t = Math.min(1, Math.max(0, (d - 0.6) / 6.4));
  return [t * t * (3 - 2 * t), 1, d];
}
/** spread the sea out over the land beside it (g: 1 on the sea, falling off over ~3 texels, ~18 m, inland): the beach
 *  the surf can reach. In place on g (n × n). */
export function spreadShore(g, n, passes = 3) {
  const t = new Float32Array(g.length);
  for (let k = 0; k < passes; k++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = j * n + i;
      let m = g[q];
      if (i > 0) m = Math.max(m, g[q - 1] * 0.72); if (i < n - 1) m = Math.max(m, g[q + 1] * 0.72);
      if (j > 0) m = Math.max(m, g[q - n] * 0.72); if (j < n - 1) m = Math.max(m, g[q + n] * 0.72);
      t[q] = m;
    }
    g.set(t);
  }
  return g;
}

/** a texel of the fine depth map at (x, z): m below the sea's level (the beach beside it below 0), −2 elsewhere;
 *  shore(x, z): the coarse mask's beach (0 off it) */
export function fineDepth(x, z, shore) {
  const s = sample(x, z);
  if (biome(s) === 'sea') return Math.min(14, Math.max(-2, -s.h));
  if (s.h < 3 && shore(x, z) > 0.02) return Math.max(-2, -s.h);
  return -2;
}


/** The coarse mask (n × n over span m from x0, z0), a row at a time (a generator: yields after each row, returns the
 *  result): { open, shore (the sea spread over the beach beside it), depth } as Float32Arrays */
export function* coarseJob(x0, z0, span, n) {
  const open = new Float32Array(n * n), shore = new Float32Array(n * n), depth = new Float32Array(n * n), cell = span / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [o, sea, d] = seaTexel(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell);
      open[j * n + i] = o; shore[j * n + i] = sea; depth[j * n + i] = d;
    }
    yield j;
  }
  spreadShore(shore, n);
  return { open, shore, depth };
}

/** The fine depth map (n × n over span m from x0, z0) against the coarse mask c ({ x0, z0, span, n, shore }), a row at
 *  a time: a Float32Array of depths (m; the beach below 0, −2 elsewhere) */
export function* fineJob(x0, z0, span, n, c) {
  const out = new Float32Array(n * n), cell = span / n;
  const shore = (x, z) => {
    const i = Math.floor((x - c.x0) / c.span * c.n), j = Math.floor((z - c.z0) / c.span * c.n);
    return i < 0 || j < 0 || i >= c.n || j >= c.n ? 0 : c.shore[j * c.n + i];
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) out[j * n + i] = fineDepth(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell, shore);
    yield j;
  }
  return out;
}

/** run a job to its end (the worker does this) */
export function runJob(gen) { let r; do r = gen.next(); while (!r.done); return r.value; }
