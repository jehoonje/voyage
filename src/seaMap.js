// The sea round the eye, as maps for the shaders (ocean.js): how open the sea is (the swell's mask), where the beach
// beside it is, and how deep the water is, finely, for the surf (surf.js). Pure: no three.js and no page, so the work
// can run off the main thread (seaWorker.js) and never stall a frame; a machine without workers runs the same jobs a
// few rows a frame.
import { land as sample, biome } from './world.js';

/** how much swell (0..1) the sea at (x, z) carries: none on dry land, in rivers and swamps, easing in from the shallows */
export function openSea(x, z) {
  const s = sample(x, z);
  if (s.h > -0.4 || biome(s) !== 'sea') return 0;
  const d = -s.h, t = Math.min(1, Math.max(0, (d - 0.6) / 6.4));
  return t * t * (3 - 2 * t);
}

/** standing water the waves reach: the sea itself, and the shallow flats beside it, a hand or two deep (their ground
 *  counts as beach, but they are under water: the surf's maps must treat them as sea, or the water over them is drawn
 *  as if it were dry land, with a line round it); not a river, not a swamp's pools */
export function isSeaWater(s, b = biome(s)) { return b === 'sea' || (b === 'beach' && s.h < 0 && !s.riv); }

/** one texel of the sea mask at (x, z): [how open (openSea), the sea itself here (0/1), how deep (m)] */
export function seaTexel(x, z) {
  const s = sample(x, z), sea = isSeaWater(s);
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

/** a texel of the fine depth map at (x, z): m below the sea's level (low ground below 0, down to −2), −2 for high
 *  ground and a swamp. shore(x, z): the coarse mask's beach (0 off it): only where the surf reaches (fineJob's wave
 *  share), not here, so the depth runs on smoothly wherever water meets land, a river's banks too */
export function fineDepth(x, z, shore) { return depthOf(sample(x, z)); }
/** the same from a sample already taken */
function depthOf(s, b = biome(s)) {
  if (isSeaWater(s, b)) return Math.min(14, Math.max(-2, -s.h));
  // a river's water too, where it runs out to the sea or anywhere about: its real depth, so the water and the bed over
  // it are drawn the same either side of where the map's "sea" ends (it used to drop to −2 there, in a line). The
  // surf stays out of it (fineJob's wave share).
  if (b === 'river' && s.h < 0) return Math.min(14, -s.h);
  if (s.h < 3 && b !== 'swamp') return Math.max(-2, -s.h);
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

/** How long (s) a wave takes from each texel of the sea to reach the shore, over the fine depth map d (n × n, cell m a
 *  texel): the shallow-water speed √(g·depth), the quickest way in (Dijkstra over the 8 neighbours from every bit of
 *  beach), then smoothed. The waves' crests are the lines where this is the same, so they always run in toward the
 *  shore and bend round with it: worked out from the depth alone, a flat sandbar would rise and fall all at once and
 *  the ground sloping back up behind it would send the waves out to sea, each patch a layer with a line round it.
 *  Sea no beach in reach of: the old guess from its own depth. Land: 0. */
export function travelTime(d, n, cell) { return runJob(travelSteps(d, n, cell)); }
/** the same a bit at a time (a generator: yields every ~500 texels settled, and between passes), so on a machine with
 *  no worker it never takes a frame's time at once */
export function* travelSteps(d, n, cell) {
  const N = n * n, tau = new Float32Array(N).fill(Infinity), sea = (q) => d[q] > 0;
  const speed = (q) => Math.sqrt(9.8 * Math.max(0.3, d[q]));
  // a binary heap of [time, texel]
  const hk = new Float64Array(N * 8 + 8), hv = new Int32Array(N * 8 + 8); let hn = 0;
  const push = (k, v) => { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v = hv[0], k = hk[--hn], w = hv[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; return v; };
  for (let q = 0; q < N; q++) if (d[q] > -1.99 && d[q] <= 0) {
    // (beach next to the sea: where the waves end)
    const i = q % n, j = (q / n) | 0;
    if ((i > 0 && sea(q - 1)) || (i < n - 1 && sea(q + 1)) || (j > 0 && sea(q - n)) || (j < n - 1 && sea(q + n))) { tau[q] = 0; push(0, q); }
  }
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  const done = new Uint8Array(N);
  let settled = 0;
  while (hn > 0) {
    const q = pop();
    if (done[q]) continue;
    done[q] = 1;
    if (++settled % 500 === 0) yield 0;
    const i = q % n, j = (q / n) | 0, vq = speed(q);
    for (const [di, dj, l] of NB) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const r = b * n + a;
      if (!sea(r) || done[r]) continue;
      const t = tau[q] + l * cell * 2 / (vq + speed(r));
      if (t < tau[r]) { tau[r] = t; push(t, r); }
    }
  }
  for (let q = 0; q < N; q++) if (!Number.isFinite(tau[q])) tau[q] = sea(q) ? 1.7 * Math.sqrt(d[q]) : 0;
  // smoothed (two passes of a 3 × 3 average over the sea), so the eight directions' facets don't show in the crests
  const t2 = new Float32Array(N);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (i === 0 && j % 24 === 23) yield 0;
      const q = j * n + i;
      if (!sea(q)) { t2[q] = tau[q]; continue; }
      let s = 0, w = 0;
      for (let b = Math.max(0, j - 1); b <= Math.min(n - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(n - 1, i + 1); a++) {
        const r = b * n + a;
        if (sea(r) || tau[r] === 0) { s += tau[r]; w++; }
      }
      t2[q] = s / w;
    }
    tau.set(t2);
    yield 0;
  }
  return tau;
}

/** The fine depth map (n × n over span m from x0, z0) against the coarse mask c ({ x0, z0, span, n, shore }), a row at
 *  a time: { depth (m; the beach below 0, −2 elsewhere), tau (s for a wave from there to the shore: travelTime) } */
export function* fineJob(x0, z0, span, n, c) {
  const out = new Float32Array(n * n), wave = new Float32Array(n * n), cell = span / n;
  const shore = (x, z) => {
    const i = Math.floor((x - c.x0) / c.span * c.n), j = Math.floor((z - c.z0) / c.span * c.n);
    return i < 0 || j < 0 || i >= c.n || j >= c.n ? 0 : c.shore[j * c.n + i];
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, s = sample(x, z), b = biome(s);
      out[j * n + i] = depthOf(s, b);
      // how much surf there is (0..1): none on a river's water, only by the sea (eased below)
      wave[j * n + i] = s.riv && s.h < 0.4 ? 0 : isSeaWater(s, b) || shore(x, z) > 0.02 ? 1 : 0;
    }
    yield j;
  }
  // (eased over some 10 m where a river meets the sea, so the waves die out up its mouth instead of stopping at a line)
  const t2 = new Float32Array(n * n);
  for (let pass = 0; pass < 3; pass++) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        let s = 0, w = 0;
        for (let b = Math.max(0, j - 1); b <= Math.min(n - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(n - 1, i + 1); a++) { s += wave[b * n + a]; w++; }
        t2[j * n + i] = s / w;
      }
      if (j % 16 === 15) yield n;
    }
    wave.set(t2);
  }
  const tau = yield* travelSteps(out, n, cell);
  return { depth: out, tau, wave };
}

/** run a job to its end (the worker does this) */
export function runJob(gen) { let r; do r = gen.next(); while (!r.done); return r.value; }
