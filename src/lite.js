// Lighter copies of plant geometry, for far off (chunks.js, wonderFlora.js): leaf cards thinned to about half, each
// grown so the crown stays as full against the sky; bark and trunks simplified. Same attributes as the originals, so a
// mesh only swaps which geometry it draws.
import * as THREE from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';

export const LITE_KEEP = 0.5, LITE_GROW = 1.4, LITE_TRUNK = 0.4;
const keepIt = (k) => ((k * 2654435761) >>> 0) / 4294967296 < LITE_KEEP;

/** a geometry of runs of `per` vertices (non-indexed cards: 6 a card), half of them kept, each grown round its middle */
function thin(get, n, per, attrs) {
  const runs = Math.floor(n / per), keep = [];
  for (let k = 0; k < runs; k++) if (keepIt(k)) keep.push(k);
  if (keep.length < 2) return null;
  const out = new THREE.BufferGeometry(), c = new THREE.Vector3(), v = new THREE.Vector3();
  for (const name in attrs) {
    const a = attrs[name], w = a.itemSize, arr = new Float32Array(keep.length * per * w);
    keep.forEach((k, j) => { for (let i = 0; i < per; i++) { const src = get(k * per + i); for (let e = 0; e < w; e++) arr[(j * per + i) * w + e] = a.getComponent(src, e); } });
    out.setAttribute(name, new THREE.BufferAttribute(arr, w));
  }
  const P = out.attributes.position;
  for (let j = 0; j < keep.length; j++) {
    c.set(0, 0, 0);
    for (let i = 0; i < per; i++) c.add(v.fromBufferAttribute(P, j * per + i));
    c.multiplyScalar(1 / per);
    for (let i = 0; i < per; i++) { v.fromBufferAttribute(P, j * per + i).sub(c).multiplyScalar(LITE_GROW).add(c); P.setXYZ(j * per + i, v.x, v.y, v.z); }
  }
  out.computeBoundingSphere();
  return out;
}
/** a palm's crown, far off: thinned by whole fronds (every other one kept, each a strip of `segs` cards) rather than by
 *  single cards, which left the fronds broken into scattered pieces; each kept frond widened (1.8 across, round its
 *  own midrib) so the crown stays about as full against the sky. No more triangles than liteCards keeps (half) */
const FROND_WIDEN = 1.8;
export function liteFronds(g, segs) {
  const per = 6 * segs, n = g.attributes.position.count, fronds = Math.floor(n / per);
  if (fronds < 4 || n % per) return liteCards(g);
  const keep = []; for (let f = 0; keep.length < Math.floor(fronds / 2); f += 2) keep.push(f); // (no more than half: no more triangles than liteCards)
  const out = new THREE.BufferGeometry(), A = g.attributes;
  for (const name in A) {
    const a = A[name], w = a.itemSize, arr = new Float32Array(keep.length * per * w);
    keep.forEach((f, j) => { for (let i = 0; i < per; i++) for (let e = 0; e < w; e++) arr[(j * per + i) * w + e] = a.getComponent(f * per + i, e); });
    out.setAttribute(name, new THREE.BufferAttribute(arr, w));
  }
  // a card's six corners are a, b, c, a, c, d (a, d at its near end, b, c at its far end): each pushed out from the
  // middle of its own end
  const P = out.attributes.position, v = new THREE.Vector3(), o = new THREE.Vector3(), mid = new THREE.Vector3();
  for (let c0 = 0; c0 < P.count; c0 += 6) {
    const near = mid.clone().fromBufferAttribute(P, c0).add(o.fromBufferAttribute(P, c0 + 5)).multiplyScalar(0.5);
    const far = new THREE.Vector3().fromBufferAttribute(P, c0 + 1).add(o.fromBufferAttribute(P, c0 + 2)).multiplyScalar(0.5);
    for (const [i, m] of [[0, near], [3, near], [5, near], [1, far], [2, far], [4, far]]) {
      v.fromBufferAttribute(P, c0 + i).sub(m).multiplyScalar(FROND_WIDEN).add(m);
      P.setXYZ(c0 + i, v.x, v.y, v.z);
    }
  }
  out.computeBoundingSphere();
  return out;
}
/** a cabbage tree's crown, far off: every tuft kept (a whole tuft gone leaves a bare branch end), two of its three cards,
 *  each grown a little round its middle. Two thirds of the cards: still well under the coconut palm's far crown */
export function liteTufts(g, per = 3) {
  const n = g.attributes.position.count, cards = n / 6;
  if (cards % per) return liteCards(g);
  return thinKeep(g, (k) => k % per !== per - 1, 1.25);
}
function thinKeep(g, keepCard, grow) {
  const A = g.attributes, n = A.position.count / 6, keep = [];
  for (let k = 0; k < n; k++) if (keepCard(k)) keep.push(k);
  const out = new THREE.BufferGeometry();
  for (const name in A) {
    const a = A[name], w = a.itemSize, arr = new Float32Array(keep.length * 6 * w);
    keep.forEach((k, j) => { for (let i = 0; i < 6; i++) for (let e = 0; e < w; e++) arr[(j * 6 + i) * w + e] = a.getComponent(k * 6 + i, e); });
    out.setAttribute(name, new THREE.BufferAttribute(arr, w));
  }
  const P = out.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let j = 0; j < keep.length; j++) {
    c.set(0, 0, 0); for (let i = 0; i < 6; i++) c.add(v.fromBufferAttribute(P, j * 6 + i)); c.multiplyScalar(1 / 6);
    for (let i = 0; i < 6; i++) { v.fromBufferAttribute(P, j * 6 + i).sub(c).multiplyScalar(grow).add(c); P.setXYZ(j * 6 + i, v.x, v.y, v.z); }
  }
  out.computeBoundingSphere();
  return out;
}
/** leaf cards: non-indexed, 6 vertices a card; or indexed, two triangles a card (as a quad is exported) */
export function liteCards(g) {
  if (g.index) return liteIndexedCards(g);
  return thin((i) => i, g.attributes.position.count, 6, g.attributes) || g;
}
/** indexed leaves: the cards found as the triangles that share vertices (each card its own little island); half the
 *  cards kept, each grown round its middle, written out unindexed. Left whole if the leaves are not such islands. */
function liteIndexedCards(g) {
  const I = g.index, tris = I.count / 3, nv = g.attributes.position.count;
  const up = new Int32Array(nv).map((_, i) => i);
  const find = (x) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  for (let t = 0; t < tris; t++) { const a = find(I.getX(t * 3)), b = find(I.getX(t * 3 + 1)), c = find(I.getX(t * 3 + 2)); up[b] = a; up[find(c)] = a; }
  const cards = new Map();
  for (let t = 0; t < tris; t++) { const r = find(I.getX(t * 3)); (cards.get(r) || cards.set(r, []).get(r)).push(t); }
  const list = [...cards.values()];
  if (list.length < 4 || tris / list.length > 8) return g; // (one big mesh, not cards: kept as it is)
  const keep = list.filter((_, k) => keepIt(k));
  let n = 0; for (const c of keep) n += c.length * 3;
  const out = new THREE.BufferGeometry(), A = g.attributes;
  for (const name in A) out.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * A[name].itemSize), A[name].itemSize));
  const P = out.attributes.position, c3 = new THREE.Vector3(), v = new THREE.Vector3();
  let o = 0;
  for (const card of keep) {
    const start = o;
    for (const t of card) for (let k = 0; k < 3; k++, o++) { const src = I.getX(t * 3 + k); for (const name in A) { const a = A[name], b = out.attributes[name]; for (let e = 0; e < a.itemSize; e++) b.array[o * a.itemSize + e] = a.getComponent(src, e); } }
    c3.set(0, 0, 0); for (let i = start; i < o; i++) c3.add(v.fromBufferAttribute(P, i)); c3.multiplyScalar(1 / (o - start));
    for (let i = start; i < o; i++) { v.fromBufferAttribute(P, i).sub(c3).multiplyScalar(LITE_GROW).add(c3); P.setXYZ(i, v.x, v.y, v.z); }
  }
  out.computeBoundingSphere();
  return out;
}
/** the same geometry with plain float attributes (unpacked, not interleaved) */
function plain(g) {
  const out = new THREE.BufferGeometry();
  for (const name in g.attributes) {
    const a = g.attributes[name], w = a.itemSize, arr = new Float32Array(a.count * w);
    for (let i = 0; i < a.count; i++) for (let e = 0; e < w; e++) arr[i * w + e] = a.getComponent(i, e);
    out.setAttribute(name, new THREE.BufferAttribute(arr, w));
  }
  if (g.index) out.setIndex(Array.from(g.index.array));
  return out;
}
/** an attribute the simplifier does not carry (a palm's aNut: which coconut a vertex belongs to) put back on the
 *  simplified mesh from the original vertex at the same place (the simplifier only takes vertices away, it moves none);
 *  false if some vertex has no such twin */
function restore(out, g, name) {
  const P = g.attributes.position, A = g.attributes[name], w = A.itemSize, at = new Map();
  const key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
  for (let i = 0; i < P.count; i++) at.set(key(P.getX(i), P.getY(i), P.getZ(i)), i);
  const Q = out.attributes.position, arr = new Float32Array(Q.count * w);
  for (let i = 0; i < Q.count; i++) {
    const j = at.get(key(Q.getX(i), Q.getY(i), Q.getZ(i)));
    if (j === undefined) return false;
    for (let e = 0; e < w; e++) arr[i * w + e] = A.getComponent(j, e);
  }
  out.setAttribute(name, new THREE.BufferAttribute(arr, w));
  return true;
}
/** a trunk or bark: simplified to about LITE_TRUNK of its triangles (kept whole if the simplifier would lose an attribute) */
export function liteTrunk(g) {
  // the simplifier welds the vertices first (a bark mesh repeats them along its seams), so how many to take away is
  // found by trying: the fewest removals that bring it down to LITE_TRUNK of its triangles
  const tri = (q) => (q.index ? q.index.count : q.attributes.position.count) / 3, want = tri(g) * LITE_TRUNK;
  const src = g;
  g = plain(g); // (packed files store attributes quantized or interleaved: the simplifier wants plain floats)
  try {
    const n = g.attributes.position.count, mod = new SimplifyModifier();
    let best = null;
    for (const f of [0.15, 0.25, 0.35, 0.45, 0.55, 0.65]) {
      const out = mod.modify(g, Math.floor(n * f));
      if (!out || !out.attributes.position || out.attributes.position.count < 8) break;
      best = out;
      if (tri(out) <= want) break;
    }
    if (!best) return src;
    for (const name in g.attributes) if (!best.attributes[name] && !restore(best, g, name)) return src;
    best.computeBoundingSphere();
    return best;
  } catch { return src; }
}
