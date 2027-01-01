// The land laid out as a picture (index.js): what the ground's colour is and how high it lies, every CELL metres for SPAN / 2 round one.
//
// The far land (../farland.js) is a sheet with a corner every 24 m, and everything it knows (this is sea, this is wood, this
// green, how steep) it knows at the corners. For a horizon that is plenty; stood up as a wall, or hung overhead, its shores
// were great straight triangles, with brown strips where one corner lay in the water and the next up on the bank (jehoon's
// phone, Dec 29: "먼곳이좀 깨지네"). So the same land is asked at every 6 m and kept in two small pictures; the sheet's shader reads
// them at every dot of the screen (the shore is where the height passes 0, not where a triangle ends) and its corners take
// their height from them. Not one triangle more. The pictures wrap round: walking on, only a new strip at the edge is worked out.
// Which trees stand there is picked from the same samples (crowns.js).
import * as THREE from 'three';
import { sample, biome, groundColor, autumnAt, winterAt } from '../world.js';
import { hash2, vnoise } from '../noise.js';
import { pickVegetation, TALL, TINT } from '../vegetation.js';
import { treeStretch, treeGirth } from '../forestry.js';
import { treelineK } from '../chunks.js';
import { planBlossomTrees } from '../wonderFloraPlan.js';
import { onPlot } from '../homeGround.js';
import { HILLS, WOOD as WOODS, TREE } from './crowns.js';
import { flowerPatch, flowerDrifts } from '../blossom.js';
import { woodTone } from '../farland.js';
import { CHUNK } from '../reach.js';
import { SIDE } from './bend.js';
import { LOOP, home, gather, pick, stale, pic } from './loop.js';

export const CELL = 6, GROW = 4, SQ = CHUNK / CELL, N = SIDE * SQ; // SQ: cells to a side of a square of ground (SIDE of those to a side of the picture); GROW: the cells the land's trees are picked by
const WOOD = { forest: [0.25, 0.37, 0.16], jungle: [0.2, 0.36, 0.14], swamp: [0.27, 0.31, 0.16] }; // (as farland.js has them; the blossom hills' groves are their crowns, over petals: crowns.js)
const COMES = 0.9; // s: a square of it coming in over the coarse land
const wrap = (i, n) => ((i % n) + n) % n;

/** the hills' wildflowers, which nobody sees one by one from here: in their drifts, a dab of one colour or another here and there */
const DRIFT = [[0.9, 0.42, 0.58], [0.8, 0.78, 0.7], [0.4, 0.4, 0.86], [0.86, 0.42, 0.26]];
function flowers(wi, wj, x, z, c) {
  const p = flowerPatch(x, z); if (hash2(wi * 13 - 5, wj * 7 + 3) > p * 0.46) return; const d = flowerDrifts(x, z); let r = hash2(wi * 5 + 11, wj * 17 - 1) * (d[0] + d[1] + d[2] + d[3]), i = 0; while (i < 3 && (r -= d[i]) > 0) i++;
  for (let q = 0; q < 3; q++) c[q] += (DRIFT[i][q] - c[q]) * 0.24;
}

/** a tree's place in crowns.js's pictures. (More of the land's own than there is wood to tell apart from here: KEEP of them) */
const KIND = Object.fromEntries([...HILLS, ...WOODS].map((k, i) => [k, i])), KEEP = 0.62;
/** the blossom hills' own trees (../wonderFloraPlan.js), every one as it stands there */
function blooms(ci, cj, out) {
  const q = [ci * CHUNK, cj * CHUNK, (ci + 1) * CHUNK, (cj + 1) * CHUNK]; for (const p of LOOP.set ? gather(...q, planBlossomTrees) : planBlossomTrees(...q)) if (KIND[p.kind] >= 0 && !onPlot(p.x, p.z, p.r || 0)) out.push(p.x, p.y, p.z, p.sc, p.yaw, KIND[p.kind], 1, 1, 1, 1);
}
/** the tall tree of one 4 m cell of the land's own growth, if one stands there: chunks.js's by the same chances, its size, its turn, its green */
const HUE = new Set(['pine', 'broad', 'jungle', 'birch', 'willow']);
function tree(wi, wj, out) {
  let dx = 0, dz = 0; if (LOOP.set) { const X = (wi + 0.5) * GROW, Z = (wj + 0.5) * GROW, q = pick(X, Z, hash2(wi * 9 - 1, wj * 5 + 8)); if (q[0] !== X || q[1] !== Z) { const i = Math.floor(q[0] / GROW), j = Math.floor(q[1] / GROW); dx = (wi - i) * GROW; dz = (wj - j) * GROW; wi = i; wj = j; } } // (another end's, round the ring: loop.js)
  const r = hash2(wi * 3 + 1, wj * 7 + 2); if (r > 0.57 || hash2(wi * 19 - 3, wj * 23 + 5) > KEEP) return;
  const x = (wi + hash2(wi, wj * 5 + 9)) * GROW, z = (wj + hash2(wi * 11 + 3, wj)) * GROW, s = sample(x, z), b = biome(s);
  if (b === 'sea' || b === 'river' || b === 'desert' || b === 'volcano' || s.wet || s.h < 0.6 || s.bloom > 0.35) return;
  let t = pickVegetation(b, r, s.h, vnoise(x * 0.0035 + 61, z * 0.0035 - 14), 0); if (!t || !TALL.has(t)) return;
  const rr = hash2(wi + 77, wj - 31), fall = autumnAt(x, z) > hash2(wi * 5 + 1, wj * 3 - 7); if (fall) t = 'broad'; else if (winterAt(x, z) > 0.3 && t !== 'palm') t = 'snowpine'; if (!(t in KIND)) t = 'broad';
  const T = TINT[t === 'snowpine' ? 'pine' : t === 'datepalm' ? 'palm' : t], v = 0.82 + rr * 0.36, h = HUE.has(t) ? ((rr * 13.37) % 1) - 0.5 : 0, c = [T[0] * v * (1 + 0.16 * h), T[1] * (0.9 + rr * 0.2), T[2] * v * (1 - 0.22 * h)];
  if (fall) { const q = hash2(wi * 7, wj * 3 + 1), f = q < 0.45 ? [1.9, 0.5, 0.45] : q < 0.75 ? [1.95, 0.85, 0.5] : [1.95, 1.2, 0.6]; for (let i = 0; i < 3; i++) c[i] = f[i] * v; }
  const tall = (0.75 + rr * 0.6) * (1 - 0.42 * treelineK(t, s.h)) * treeStretch(rr, t); out.push(x + dx, s.h - 0.15, z + dz, tall, rr * 6.283, KIND[t], c[0], c[1], c[2], treeGirth(rr, t) / treeStretch(rr, t));
}

export function createBake() {
  const half = THREE.DataUtils.toHalfFloat, C = new Uint8Array(N * N * 4), H = new Uint16Array(N * N).fill(half(-6));
  const tex = (a, f, t) => { const q = new THREE.DataTexture(a, N, N, f, t); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.minFilter = q.magFilter = THREE.LinearFilter; q.generateMipmaps = false; q.needsUpdate = true; return q; };
  const colour = tex(C, THREE.RGBAFormat, THREE.UnsignedByteType), height = tex(H, THREE.RedFormat, THREE.HalfFloatType);
  // which squares of it are there: a dot to each. A square not worked out yet held the sea's floor, or what had lain there a picture's width
  // back, and the land overhead ended in great steps, square by square, till the rest came (jehoon's phone, Jan 1). Now the far land's own coarse
  // shape stands there, and passes softly into the picture's. (Only where all eight round it are there too: so that, read smoothly from dot to dot, it is
  // nought all over a square that isn't)
  const V = new Uint8Array(SIDE * SIDE), shown = new Array(SIDE * SIDE).fill(null), soft = new Float32Array(SIDE * SIDE), slotOf = (i, j) => wrap(j, SIDE) * SIDE + wrap(i, SIDE); let settled = false;
  const there = new THREE.DataTexture(V, SIDE, SIDE, THREE.RedFormat, THREE.UnsignedByteType); there.wrapS = there.wrapT = THREE.RepeatWrapping; there.minFilter = there.magFilter = THREE.LinearFilter; there.unpackAlignment = 1; there.needsUpdate = true;
  const isIt = new Uint8Array(SIDE * SIDE); let coming = [];
  function fade(dt) {
    if (!at || (settled && !coming.length)) return; let news = false;
    if (!settled) { // (asked again only when squares have come, or one has walked on into another)
      settled = true; coming = []; const [ci, cj] = at, h = SIDE / 2;
      for (let j = cj - h; j < cj + h; j++) for (let i = ci - h; i < ci + h; i++) { const k = slotOf(i, j), q = shown[k]; isIt[k] = q && q[0] === i && q[1] === j ? 1 : 0; }
      for (let j = cj - h; j < cj + h; j++) for (let i = ci - h; i < ci + h; i++) {
        const k = slotOf(i, j); let on = isIt[k] && i > ci - h && i < ci + h - 1 && j > cj - h && j < cj + h - 1;
        for (let b = -1; on && b <= 1; b++) for (let a = -1; on && a <= 1; a++) on = isIt[slotOf(i + a, j + b)];
        if (!on) { soft[k] = 0; if (V[k]) { V[k] = 0; news = true; } } else if (soft[k] < 1) coming.push(k);
      }
    }
    if (coming.length) { news = true; coming = coming.filter((k) => { const u = soft[k] = Math.min(1, soft[k] + dt / COMES); V[k] = Math.round(255 * u * u * (3 - 2 * u)); return u < 1; }); }
    if (news) there.needsUpdate = true;
  }
  const have = new Array(SIDE * SIDE).fill(null), trees = new Map(), c = [0, 0, 0]; let want = [], first = [], at = null, job = null, dirty = 0, since = 0, loopV = LOOP.s;
  /** the ring's stretch is another one now: what lies on its seam, or past it, is worked out anew. (About to be laid flat: only what is close enough to be told from the ground at one's feet; the rest fades into the true land as it comes down) */
  function resewn(x, z) {
    if (LOOP.alls === LOOP.s) have.fill(null), trees.clear();
    loopV = LOOP.s; at = null; job = null;
    for (let i = 0; i < have.length; i++) if (have[i]) { const [ci, cj] = have[i].split(',').map(Number); if (!LOOP.fold && LOOP.set && Math.hypot((ci + 0.5) * CHUNK - x, (cj + 0.5) * CHUNK - z) > 420) continue; if (stale(ci * CHUNK, cj * CHUNK, (ci + 1) * CHUNK, (cj + 1) * CHUNK)) { trees.delete(have[i]); have[i] = null; } }
  }
  function plan(x, z) {
    const ci = Math.round(x / CHUNK), cj = Math.round(z / CHUNK); if (at && at[0] === ci && at[1] === cj) return; at = [ci, cj]; want = []; settled = false;
    for (let j = cj - SIDE / 2; j < cj + SIDE / 2; j++) for (let i = ci - SIDE / 2; i < ci + SIDE / 2; i++) { const k = i + ',' + j; if (have[wrap(j, SIDE) * SIDE + wrap(i, SIDE)] !== k) want.push([i, j, Math.hypot(i + 0.5 - ci, j + 0.5 - cj)]); }
    want.sort((a, b) => b[2] - a[2]); /* (the nearest first, from the end) */ first = want.filter((q) => { const l = last[slotOf(q[0], q[1])]; return !l || l[0] !== q[0] || l[1] !== q[1]; });
  }
  /** what one sees of the land at a place from up there: c its colour, and how high it lies, whether it is wood */
  const L = { wd: null, tone: null, is: '', h: 0 };
  function look(s, x, z) {
    const b = biome(s), wd = s.bed > 0.3 || s.h < 0.1 ? null : s.bloom > 0.35 ? null : WOOD[b]; L.is = b; L.wd = wd; L.tone = wd && b === 'forest' ? woodTone(x, z) : null; L.h = Math.max(s.salt || s.fire > 0.5 ? 0.4 : -9, s.h);
    groundColor(s, x, z, c, CELL); if (s.bloom > 0.35 && s.h > 0.2) { const l = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]; for (let q = 0; q < 3; q++) c[q] = (l + (c[q] - l) * 0.78) * (0.74 - 0.36 * l); } // (as deep as the grass laid over it makes it close by)
    return L;
  }
  const tint = (l, q) => 255 * Math.min(1, Math.max(0, l.wd ? c[q] * 0.25 + l.wd[q] * 0.8 * (l.tone ? l.tone[q] : 1) : c[q] * 0.92));
  function put(k, l) { for (let q = 0; q < 3; q++) C[k * 4 + q] = tint(l, q); C[k * 4 + 3] = l.wd ? 255 : 0; H[k] = half(l.h); }
  /** a square of it sketched in first: nine places of it asked, not sixty-four and every tree, and smoothly from one to the next. A phone keeps up with somebody running
   *  flat out so, and works each out in full after; what was not there yet had been sea, or some other land (V, above) */
  const G9 = new Float32Array(9 * 5), asked = new Map(), last = new Array(SIDE * SIDE).fill(null);
  function sketch(ci, cj) {
    const lap = LOOP.set ? home((ci + 0.5) * CHUNK, (cj + 0.5) * CHUNK)[2] : 0, dx = lap * LOOP.Vx, dz = lap * LOOP.Vz, h = SQ / 2;
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { 
      const o = (b * 3 + a) * 5, key = (ci * 2 + a) + ',' + (cj * 2 + b) + ',' + lap; let g = asked.get(key); // (its edges it has in common with those beside it)
      if (!g) { const x = (ci + a / 2) * CHUNK - dx, z = (cj + b / 2) * CHUNK - dz, l = look(sample(x, z), x, z); g = [tint(l, 0), tint(l, 1), tint(l, 2), l.wd ? 255 : 0, l.h]; if (asked.size > 900) asked.clear(); asked.set(key, g); }
      for (let n = 0; n < 5; n++) G9[o + n] = g[n];
    }
    for (let j = 0; j < SQ; j++) for (let i = 0; i < SQ; i++) {
      const u = (i + 0.5) / h, v = (j + 0.5) / h, a = Math.min(1, u | 0), b = Math.min(1, v | 0), p = u - a, q = v - b, o = (b * 3 + a) * 5, k = wrap(cj * SQ + j, N) * N + wrap(ci * SQ + i, N), at_ = (n) => (G9[o + n] * (1 - p) + G9[o + 5 + n] * p) * (1 - q) + (G9[o + 15 + n] * (1 - p) + G9[o + 20 + n] * p) * q;
      for (let n = 0; n < 4; n++) C[k * 4 + n] = at_(n); H[k] = half(at_(4));
    }
    last[slotOf(ci, cj)] = [ci, cj]; dirty++;
  }
  /** one square of the ground, a row at a time */
  function* square(ci, cj) {
    const out = [], lap = LOOP.set ? home((ci + 0.5) * CHUNK, (cj + 0.5) * CHUNK)[2] : 0, dx = lap * LOOP.Vx, dz = lap * LOOP.Vz; let spring = false, grown = false;
    for (let j = 0; j < SQ; j++) {
      for (let i = 0; i < SQ; i++) {
        const wi = ci * SQ + i, wj = cj * SQ + j, x = (wi + 0.5) * CELL - dx, z = (wj + 0.5) * CELL - dz, k = wrap(wj, N) * N + wrap(wi, N), s = sample(x, z), b = look(s, x, z), wd = b.wd;
        if (s.bloom > 0.35) { spring = true; if (s.h > 0.6 && !s.riv) { flowers(wi, wj, x, z, c); } } put(k, b); if (wd || b.is === 'mountain' || b.is === 'meadow' || b.is === 'beach' || b.is === 'snow') grown = true;
      }
      if (j % 3 === 2) yield;
    }
    if (grown) for (let j = 0; j < CHUNK / GROW; j++) { for (let i = 0; i < CHUNK / GROW; i++) tree(ci * (CHUNK / GROW) + i, cj * (CHUNK / GROW) + j, out); if (j % 4 === 3) yield; }
    if (spring) { blooms(ci, cj, out); for (let o = 0; o < out.length; o += TREE) if (out[o + 5] < 8) { const k = wrap(Math.floor(out[o + 2] / CELL), N) * N + wrap(Math.floor(out[o] / CELL), N); for (let q = 0; q < 3; q++) C[k * 4 + q] *= 0.6; } } // (the shade under each)
    const slot = wrap(cj, SIDE) * SIDE + wrap(ci, SIDE); if (have[slot]) trees.delete(have[slot]); last[slot] = [ci, cj]; have[slot] = ci + ',' + cj; trees.set(have[slot], out); dirty++;
  }
  return {
    colour, height, there, trees,
    /** how many aren't even sketched */ get bare() { return first.length; },
    get waiting() { return want.length + (job ? 1 : 0); }, /** and of those nearer than so many squares */ nearer(n) { return want.reduce((k, q) => k + (q[2] < n ? 1 : 0), job ? 1 : 0); },
    /** ms: how long it may work now. The pictures go up to the graphics card a few times a second at most, and once at the end */
    update(x, z, ms, dt) { return pic(() => this.go(x, z, ms, dt)); },
    go(x, z, ms, dt) {
      if (loopV !== LOOP.s) resewn(x, z); plan(x, z); const t0 = performance.now(); since += dt;
      while (performance.now() - t0 < ms) { if (first.length) { const q = first.pop(); sketch(q[0], q[1]); continue; } if (!job) { const q = want.pop(); if (!q) break; job = square(q[0], q[1]); } if (job.next().done) job = null; }
      if (dirty && (since > (first.length ? 0.35 : 0.7) || !this.waiting)) { dirty = 0; since = 0; colour.needsUpdate = height.needsUpdate = true; for (let i = 0; i < last.length; i++) shown[i] = last[i]; settled = false; }
      fade(dt);
    },
  };
}
