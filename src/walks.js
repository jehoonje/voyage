// Autumn walks: now and then, out on gentle meadow and forest ground, a long path where it is autumn.
//
//   · a metasequoia avenue (메타세쿼이아길): a packed-earth path straight-ish between two rows of tall copper cones;
//   · a silver-grass path (갈대밭길): a narrow trail winding through a wide field of silver grass and straw;
//   · a maple path (단풍길): a path under maples and the odd ginkgo, deep in fallen leaves.
//
// Where they are is worked out from the terrain alone (the same for every player): the world is cut into big
// cells, and some cells hold one walk, kept well inside the cell (so a point only ever looks at its own cell).
// The walk's autumn (world.js SEASON hooks) turns the ground, grass and trees along it; seasons.js draws its
// trees, the 3D straw and reed clumps up close and the falling leaves.
import { land as sample, biome, SEASON } from './world.js';
import { hash2, sstep, vnoise } from './noise.js';
import { sitesWithin } from './landmarks.js';
import { winterZone, nearWinter } from './winter.js';
import { blossomField } from './blossom.js';

export const WALK_CELL = 2600;
const CHANCE = 0.55;     // of a cell holding a walk
const MARGIN = 200;      // a walk and its autumn stay this far inside its cell
const STEP = 8;          // m between the path's points
const BUCKET = 32;       // m: the grid that finds the path's nearby segments fast

export const WALK_KINDS = {
  sequoia: { half: 46, fade: 22, path: 3.0, len: [1000, 1400], bend: 0.008, name: 'Metasequoia avenue' },
  reeds: { half: 80, fade: 32, path: 1.15, len: [600, 880], bend: 0.045, name: 'Silver-grass path' },
  maple: { half: 56, fade: 26, path: 1.6, len: [600, 900], bend: 0.045, name: 'Maple forest' },
};

function rng(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
const slope = (x, z, e = 3) => Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
/** firm, gentle, dry meadow or forest ground (with dry ground to either side of the path too) */
function good(x, z, nx, nz, half, loose = false) {
  // never into December's snow round the plazas (winter.js), autumn and all
  if (nearWinter(x, z, half + 60)) return false;
  if (blossomField(x, z) > 0) return false; // nor into the blossom hills' spring (blossom.js)
  const s = sample(x, z);
  if (s.riv || s.h < 2.6 || s.h > 30 || s.lea) return false; // (nor across the great meadows' open green: greatMeadows.js)
  const b = biome(s);
  if (b !== 'meadow' && b !== 'forest' && !(loose && b === 'jungle')) return false;
  if (slope(x, z) > (loose ? 0.22 : 0.17)) return false;
  const side = Math.min(half, 30) * 0.7;
  for (const k of [-1, 1]) {
    const q = sample(x + nx * side * k, z + nz * side * k);
    if (q.riv || q.h < 1.4 || q.h > 34 || q.lea) return false;
  }
  return true;
}

const cache = new Map();
/** the walk in world cell (ci, cj), or null */
export function walkOf(ci, cj) {
  if (!featured) feature();
  const key = ci * 100003 + cj;
  if (cache.has(key)) return cache.get(key);
  const w = makeWalk(ci, cj);
  cache.set(key, w);
  return w;
}

/* One of each kind is always there, close to the snow round the plazas (the first cells out, nearest first, that
   take a long one): these are on the map from the start, named, so everyone can find them. */
let featured = null;
const FEATURE_MIN = { sequoia: 780, maple: 560, reeds: 560 };
function feature() {
  featured = [];
  const Z = winterZone(), ring = [];
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    const d = Math.hypot((i + 0.5) * WALK_CELL - Z.x, (j + 0.5) * WALK_CELL - Z.z);
    ring.push([i, j, d]);
  }
  ring.sort((a, b) => a[2] - b[2]);
  for (const kind of ['sequoia', 'maple', 'reeds']) {
    for (const [i, j] of ring) {
      const key = i * 100003 + j;
      if (cache.has(key)) continue;
      const w = makeWalk(i, j, kind);
      if (!w || w.length < FEATURE_MIN[kind]) continue;
      w.featured = true;
      cache.set(key, w);
      featured.push(w);
      break;
    }
  }
}
/** the walks that are always on the map */
export function featuredWalks() { if (!featured) feature(); return featured; }

export function makeWalk(ci, cj, forced = null) {
  if (!forced && hash2(ci * 7 + 11, cj * 3 - 5) > CHANCE) return null;
  const kr = hash2(ci * 5 - 3, cj * 11 + 9);
  const kind = forced || (kr < 0.36 ? 'sequoia' : kr < 0.68 ? 'reeds' : 'maple'), K = WALK_KINDS[kind];
  const R = rng(ci * 92821 + cj * 68917 + 7);
  const lo = MARGIN + K.half, x0 = ci * WALK_CELL + lo, z0 = cj * WALK_CELL + lo, span = WALK_CELL - 2 * lo;
  const want = K.len[0] + R() * (K.len[1] - K.len[0]);
  let best = null, bestLen = 0;
  for (let tries = 0; tries < (forced ? 220 : 40) && bestLen < want; tries++) {
    let x = x0 + R() * span, z = z0 + R() * span, hd = R() * 6.283, curl = 0;
    if (!good(x, z, Math.cos(hd), -Math.sin(hd), K.half)) continue;
    const pts = [x, z];
    let len = 0;
    while (len < want) {
      curl = curl * 0.82 + (R() - 0.5) * K.bend * 2;
      // it keeps to good ground: straight on if it can, else the gentlest turn that does
      let moved = false;
      for (const turn of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.6, -0.6]) {
        const h = hd + curl + turn, nx = x + Math.sin(h) * STEP, nz = z + Math.cos(h) * STEP;
        if (nx < x0 || nx > x0 + span || nz < z0 || nz > z0 + span) continue;
        if (!good(nx, nz, Math.cos(h), -Math.sin(h), K.half, true)) continue;
        hd = h; x = nx; z = nz; moved = true;
        if (turn) curl *= 0.3;
        break;
      }
      if (!moved) break;
      // clear of the land's own landmarks (a mine's mouth, a ruin, a lookout)
      if ((pts.length / 2) % 6 === 0 && ['mine', 'ruin', 'lookout'].some((k) => sitesWithin(k, x, z, K.half + 30).length)) break;
      pts.push(x, z); len += STEP;
    }
    if (len > bestLen) { best = pts; bestLen = len; }
  }
  if (bestLen < 300) return null;
  return finish({ id: `walk-${ci}_${cj}`, kind, K, pts: best, seed: ci * 31 + cj * 17 });
}

/** the walk's lookups and its trees, worked out once */
function finish(w) {
  const { pts, K } = w, n = pts.length / 2, reach = K.half + K.fade;
  let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
  for (let i = 0; i < n; i++) { bx0 = Math.min(bx0, pts[i * 2]); bx1 = Math.max(bx1, pts[i * 2]); bz0 = Math.min(bz0, pts[i * 2 + 1]); bz1 = Math.max(bz1, pts[i * 2 + 1]); }
  Object.assign(w, { n, reach, bx0: bx0 - reach, bz0: bz0 - reach, bx1: bx1 + reach, bz1: bz1 + reach, length: (n - 1) * STEP });
  w.mid = { x: pts[(n >> 1) * 2], z: pts[(n >> 1) * 2 + 1] };
  // the segments near each bucket of the box
  w.bw = Math.ceil((w.bx1 - w.bx0) / BUCKET); w.bh = Math.ceil((w.bz1 - w.bz0) / BUCKET);
  w.buckets = new Array(w.bw * w.bh);
  for (let j = 0; j < w.bh; j++) for (let i = 0; i < w.bw; i++) {
    const cx = w.bx0 + (i + 0.5) * BUCKET, cz = w.bz0 + (j + 0.5) * BUCKET, lim = reach + BUCKET * 0.75 + STEP;
    const list = [];
    for (let s = 0; s < n - 1; s++) if (Math.hypot(pts[s * 2] - cx, pts[s * 2 + 1] - cz) < lim) list.push(s);
    w.buckets[j * w.bw + i] = list.length ? list : null;
  }
  w.trees = layTrees(w);
  w.decor = layDecor(w);
  // fallen leaves under each tree: a grid of 8 m cells listing the trees near them
  w.litterGrid = new Map();
  for (const t of w.trees) {
    const key = Math.floor(t.x / 8) * 100003 + Math.floor(t.z / 8);
    (w.litterGrid.get(key) || w.litterGrid.set(key, []).get(key)).push(t);
  }
  return w;
}

/** a point on the path at distance u along it, with its heading */
function along(w, u) {
  const f = Math.max(0, Math.min(w.n - 1.001, u / STEP)), i = Math.floor(f), t = f - i, p = w.pts;
  const ax = p[i * 2], az = p[i * 2 + 1], bx = p[i * 2 + 2], bz = p[i * 2 + 3];
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, hd: Math.atan2(bx - ax, bz - az) };
}

const TREE_R = { seqA: 0.5, seqB: 0.45, mapleA: 0.4, mapleB: 0.38, ginkgo: 0.32, acerP: 0.3, acerQ: 0.3, acerS: 0.36, acerT: 0.38, larch: 0.32 };
/** which tree stands at a maple wood's spot (jehoon, Dec 31): Japanese maples low along the path, sugar maples behind and
 *  over them, tamaracks in stands of their own, a few of the old maples and ginkgos still among them. off: m from the
 *  path's edge. (Out of the place itself, not the wood's own dice: every tree stands where it always did) */
function fallKind(was, x, z, off) {
  const q = hash2(Math.round(x * 3) + 7, Math.round(z * 5) - 3), v = hash2(Math.round(x * 5) - 11, Math.round(z * 3) + 9) < 0.5;
  if (was === 'ginkgo' && q < 0.6) return was;
  if (vnoise(x * 0.045 + 71, z * 0.045 - 29) > 0.3 && off > 5 && q < 0.8) return 'larch';
  if (off < 4.5 ? q < 0.7 : q < 0.3) return v ? 'acerP' : 'acerQ';
  return q < 0.9 ? (v ? 'acerS' : 'acerT') : was;
}
function layTrees(w) {
  const R = rng(w.seed * 7 + 3), out = [], K = w.K;
  const add = (kind, x, z, sc) => {
    const s = sample(x, z);
    if (s.riv || s.h < 1.2 || slope(x, z, 1.5) > 0.35) return;
    out.push({ kind, x, z, y: s.h - 0.15, sc, yaw: R() * 6.283, sy: 0.94 + R() * 0.14, r: TREE_R[kind] * sc, walk: w.id });
  };
  if (w.kind === 'sequoia') {
    // a park: two rows either side of a wide path, planted evenly (the outer rows staggered), and beyond them open
    // lawns with groves of metasequoias standing together and the odd maple or ginkgo
    for (let u = 40 + R() * 40; u < w.length - 30; u += 70 + R() * 50) {
      const p = along(w, u), k = R() < 0.5 ? -1 : 1, d = K.path + 22 + R() * (K.half - 30), nx = Math.cos(p.hd), nz = -Math.sin(p.hd);
      const cx = p.x + nx * d * k, cz = p.z + nz * d * k, n = 4 + Math.floor(R() * 6);
      for (let i = 0; i < n; i++) { const a = R() * 6.283, r = 2 + Math.sqrt(R()) * 7; add(R() < 0.6 ? 'seqA' : 'seqB', cx + Math.sin(a) * r, cz + Math.cos(a) * r, 0.75 + R() * 0.3); }
      if (R() < 0.5) { const a = R() * 6.283; add(R() < 0.5 ? 'ginkgo' : 'mapleA', cx + Math.sin(a) * 14, cz + Math.cos(a) * 14, 0.9 + R() * 0.3); }
    }
    const gap = 6.4;
    for (let u = 4; u < w.length - 2; u += gap / 2) {
      const p = along(w, u), nx = Math.cos(p.hd), nz = -Math.sin(p.hd), outer = Math.round((u - 4) / (gap / 2)) % 2 === 1;
      const off = K.path + (outer ? 8.6 : 3.4);
      for (const k of [-1, 1]) {
        if (R() < 0.04) continue; // the odd one missing
        const j = (R() - 0.5) * 0.6;
        add(R() < 0.75 ? 'seqA' : 'seqB', p.x + nx * (off + j) * k, p.z + nz * (off + j) * k, (outer ? 0.85 : 0.92) + R() * 0.22);
      }
    }
  } else if (w.kind === 'maple') {
    // a maple wood the path winds through: trees close together on both sides, all the way out, crowns touching
    const gap = 4.4;
    for (let u = 2; u < w.length - 1; u += gap) {
      const p = along(w, u), nx = Math.cos(p.hd), nz = -Math.sin(p.hd);
      for (const k of [-1, 1]) {
        for (let d = K.path + 2 + R() * 1.2; d < K.half + 4; d += gap * (0.85 + R() * 0.3)) {
          if (R() > 0.86 - 0.3 * Math.max(0, (d - K.half * 0.7) / (K.half * 0.4))) continue;
          const kind = R() < 0.14 ? 'ginkgo' : R() < 0.55 ? 'mapleA' : 'mapleB';
          const x = p.x + nx * d * k + (R() - 0.5) * 2.2, z = p.z + nz * d * k + (R() - 0.5) * 2.2;
          add(fallKind(kind, x, z, d - K.path), x, z, 0.85 + R() * 0.45);
        }
      }
    }
  } else {
    // the silver-grass field: open, with a lone maple or ginkgo standing out in it now and then
    for (let u = 20; u < w.length - 10; u += 45 + R() * 40) {
      const p = along(w, u), nx = Math.cos(p.hd), nz = -Math.sin(p.hd), k = R() < 0.5 ? -1 : 1, d = 9 + R() * (K.half - 12);
      const kind = R() < 0.3 ? 'ginkgo' : 'mapleA', x = p.x + nx * d * k, z = p.z + nz * d * k;
      add(kind === 'ginkgo' ? kind : hash2(Math.round(x * 3), Math.round(z * 5)) < 0.5 ? 'acerS' : 'acerT', x, z, 1 + R() * 0.3);
    }
  }
  // keep clear of each other
  const grid = new Map(), kept = [];
  for (const t of out) {
    const ci = Math.floor(t.x / 3), cj = Math.floor(t.z / 3);
    let clash = false;
    for (let j = -1; j <= 1 && !clash; j++) for (let i = -1; i <= 1 && !clash; i++) {
      const cell = grid.get((ci + i) * 100003 + cj + j);
      if (cell) clash = cell.some((q) => (q.x - t.x) ** 2 + (q.z - t.z) ** 2 < 2.4 * 2.4);
    }
    if (clash) continue;
    kept.push(t);
    const key = ci * 100003 + cj;
    (grid.get(key) || grid.set(key, []).get(key)).push(t);
  }
  return kept;
}

function layDecor(w) {
  const R = rng(w.seed * 13 + 1), out = [];
  if (w.kind === 'sequoia') {
    // the park's benches, at the path's edge between the trees, facing across it; lamp posts along it
    for (let u = 20; u < w.length - 20; u += 32 + R() * 10) {
      const p = along(w, u), k = Math.round(u / 32) % 2 ? 1 : -1, d = w.K.path + 1.3;
      const x = p.x + Math.cos(p.hd) * d * k, z = p.z - Math.sin(p.hd) * d * k;
      out.push({ kind: 'bench', x, z, y: sample(x, z).h - 0.02, sc: 1, yaw: p.hd + (k > 0 ? -Math.PI / 2 : Math.PI / 2), r: 0.6 });
    }
    for (let u = 12; u < w.length - 12; u += 44) {
      const p = along(w, u), k = Math.round(u / 44) % 2 ? -1 : 1, d = w.K.path + 1.9;
      const x = p.x + Math.cos(p.hd) * d * k, z = p.z - Math.sin(p.hd) * d * k;
      out.push({ kind: 'lamppost', x, z, y: sample(x, z).h - 0.05, sc: 1, yaw: 0, r: 0.15 });
    }
    return out;
  }
  if (w.kind === 'reeds') {
    // a scarecrow keeping watch over the field, a few steps off the path
    const p = along(w, w.length * (0.35 + R() * 0.3)), k = R() < 0.5 ? -1 : 1, d = w.K.path + 5;
    const x = p.x + Math.cos(p.hd) * d * k, z = p.z - Math.sin(p.hd) * d * k;
    out.push({ kind: 'scarecrow', x, z, y: sample(x, z).h - 0.04, sc: 1.1, yaw: p.hd + (k > 0 ? -1.2 : 1.2), r: 0.3 });
  } else {
    // heaps of leaves at the path's edge, raked up or drifted
    for (let u = 6; u < w.length - 4; u += 10 + R() * 22) {
      const p = along(w, u), k = R() < 0.5 ? -1 : 1, d = w.K.path + 0.6 + R() * 1.6;
      const x = p.x + Math.cos(p.hd) * d * k, z = p.z - Math.sin(p.hd) * d * k;
      out.push({ kind: R() < 0.5 ? 'leafpileA' : 'leafpileB', x, z, y: sample(x, z).h - 0.06, sc: 0.75 + R() * 0.5, yaw: R() * 6.283 });
    }
  }
  return out;
}

/* ---------- lookups (called for every vertex, tuft and tree near a walk: kept cheap) ---------- */
const hit = { w: null, d: 0, u: 0 };
/** the walk at (x, z) and how far (d) from its path, or null when there is none close enough */
export function walkAt(x, z) {
  const w = walkOf(Math.floor(x / WALK_CELL), Math.floor(z / WALK_CELL));
  if (!w || x < w.bx0 || x > w.bx1 || z < w.bz0 || z > w.bz1) return null;
  const list = w.buckets[Math.floor((z - w.bz0) / BUCKET) * w.bw + Math.floor((x - w.bx0) / BUCKET)];
  if (!list) return null;
  const p = w.pts;
  let best = Infinity, bu = 0;
  for (const s of list) {
    const ax = p[s * 2], az = p[s * 2 + 1], dx = p[s * 2 + 2] - ax, dz = p[s * 2 + 3] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d2 = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2;
    if (d2 < best) { best = d2; bu = (s + t) * STEP; }
  }
  const d = Math.sqrt(best);
  if (d > w.reach) return null;
  // the path's two ends fade out over its last stretch, so the autumn doesn't stop in a hard line
  hit.w = w; hit.d = d + Math.max(0, 14 - bu) * 1.6 + Math.max(0, 14 - (w.length - bu)) * 1.6; hit.u = bu;
  return hit;
}
/** 0..1: how much it is autumn here (all of it out to the walk's half-width, fading to none) */
export function walkAutumn(x, z) {
  const h = walkAt(x, z);
  return h ? 1 - sstep(h.w.K.half, h.w.reach, h.d) : 0;
}
/** 0..1: on the path itself (1 down its middle) */
export function walkPath(x, z) {
  const h = walkAt(x, z);
  return h ? 1 - sstep(h.w.K.path * 0.6, h.w.K.path + 0.5, h.d) : 0;
}
/** fallen leaves: the maple and metasequoia paths are deep in them, and the ground under every tree */
export function walkLitter(x, z) {
  const h = walkAt(x, z);
  if (!h) return 0;
  const w = h.w;
  let k = w.kind === 'reeds' ? 0 : (1 - sstep(w.K.path * 0.8, w.K.path + 1.6, h.d)) * (w.kind === 'sequoia' ? 0.6 : 0.4); // the paths' earth shows through
  const ci = Math.floor(x / 8), cj = Math.floor(z / 8);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cell = w.litterGrid.get((ci + i) * 100003 + cj + j);
    if (cell) for (const t of cell) k = Math.max(k, sstep(t.kind[0] === 's' ? 3.6 * t.sc : 6 * t.sc, 1.2, Math.hypot(x - t.x, z - t.z)) * 0.9);
  }
  return k;
}
/** silver grass, given the land's own drifts of it (base): the whole of a silver-grass walk is a field of it (bar
 *  the path); along the avenues and under the maples only a little */
export function walkReeds(x, z, base) {
  const h = walkAt(x, z);
  if (!h) return base;
  const w = h.w, inside = 1 - sstep(w.K.half * 0.85, w.reach, h.d);
  if (w.kind !== 'reeds') return base * (1 - inside * (w.kind === 'sequoia' ? 0.85 : 1)); // none under the maples
  return Math.max(base, inside * sstep(w.K.path + 0.3, w.K.path + 1.4, h.d));
}
/** the walks whose box comes within r of (x, z) */
export function walksNear(x, z, r) {
  const out = [], c0 = Math.floor((x - r) / WALK_CELL), c1 = Math.floor((x + r) / WALK_CELL), d0 = Math.floor((z - r) / WALK_CELL), d1 = Math.floor((z + r) / WALK_CELL);
  for (let j = d0; j <= d1; j++) for (let i = c0; i <= c1; i++) {
    const w = walkOf(i, j);
    if (w && x > w.bx0 - r && x < w.bx1 + r && z > w.bz0 - r && z < w.bz1 + r) out.push(w);
  }
  return out;
}

// the world's ground, grass and trees ask these (world.js)
Object.assign(SEASON, { autumn: walkAutumn, path: walkPath, litter: walkLitter, reeds: walkReeds, near: (x, z, r) => walksNear(x, z, r).length > 0 });

/** what to call the place you stand in, when it is one of the walks (the HUD's terrain line) */
SEASON.place = (x, z) => { const h = walkAt(x, z); return h && h.d < h.w.K.half * 0.9 ? h.w.K.name : null; };
