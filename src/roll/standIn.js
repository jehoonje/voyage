// A tree's stand-in for further off (먼 나무): worked out from the very tree it stands in for, so that the one can turn into the
// other as one walks up. Its crown is the real crown's own outline, a skin drawn round where that tree's leaves are, row by row
// and way by way; its trunk the real trunk, plainer. Solid, so nothing see-through is drawn over and over. And the colour
// of every tree in the wood, which the near one and the far one both wear.
import * as THREE from 'three';
import { NOISE_N, noiseTexels } from '../airlight.js';

/** points all over a thing's triangles above y0, lowest first: x, y, z, and the corner whose paint is nearest */
function pointsOf(g, y0) {
  const p = g.attributes.position.array, ix = g.index.array, out = [], W = [[0.34, 0.33, 0.33], [0.62, 0.19, 0.19], [0.19, 0.62, 0.19], [0.19, 0.19, 0.62]];
  for (let t = 0; t < ix.length; t += 3) for (const w of W) { const q = [0, 1, 2].map((a) => w[0] * p[ix[t] * 3 + a] + w[1] * p[ix[t + 1] * 3 + a] + w[2] * p[ix[t + 2] * 3 + a]); if (q[1] > y0) { q.push(ix[t + (w[1] > 0.5 ? 1 : w[2] > 0.5 ? 2 : 0)]); out.push(q); } }
  return out.sort((a, b) => a[1] - b[1]);
}
const part = (l, k) => l[Math.min(l.length - 1, Math.max(0, Math.floor(l.length * k)))];
/** which corner belongs to which limb of a trunk (its stem and its boughs are each a piece of its own): root(corner) names it */
function limbOf(p, ix) {
  const of = new Int32Array(p.length / 3), at = new Map(), root = (a) => { while (of[a] !== a) a = of[a] = of[of[a]]; return a; };
  for (let i = 0; i < of.length; i++) { const k = `${p[i * 3].toFixed(3)},${p[i * 3 + 1].toFixed(3)},${p[i * 3 + 2].toFixed(3)}`; if (at.has(k)) of[i] = at.get(k); else { at.set(k, i); of[i] = i; } }
  for (let t = 0; t < ix.length; t += 3) { const a = root(ix[t]); of[root(ix[t + 1])] = a; of[root(ix[t + 2])] = a; }
  return root;
}
/** a trunk's limbs, as points along their edges: the stem first, then its boughs, the longest first */
function limbs(g) {
  const p = g.attributes.position.array, ix = g.index.array, root = limbOf(p, ix), l = new Map(), at = (a) => [p[a * 3], p[a * 3 + 1], p[a * 3 + 2]];
  for (let t = 0; t < ix.length; t += 3) { const r = root(ix[t]); if (!l.has(r)) l.set(r, []); for (let e = 0; e < 3; e++) { const a = at(ix[t + e]), b = at(ix[t + ((e + 1) % 3)]); for (const k of [0, 0.25, 0.5, 0.75]) l.get(r).push(a.map((v, i) => v + (b[i] - v) * k)); } }
  const tall = (q) => { let a = 1e9, b = -1e9; for (const v of q) { a = Math.min(a, v[1]); b = Math.max(b, v[1]); } return b - a; }, all = [...l.values()].sort((a, b) => tall(b) - tall(a)), low = all.findIndex((q) => q.some((v) => v[1] < 0.3)); all.unshift(...all.splice(low, 1)); return all;
}
/** the middle of a limb and how thick it is, where `of` (0 there, in m or parts) is within win */
function girth(l, of, win) { const q = l.filter((v) => Math.abs(of(v)) < win), m = [0, 1, 2].map((a) => q.reduce((s, v) => s + v[a], 0) / (q.length || 1)); return { m, r: (d) => { const w = q.map((v) => { const e = v.map((c, a) => c - m[a]), along = e[0] * d[0] + e[1] * d[1] + e[2] * d[2]; return Math.sqrt(Math.max(0, e[0] ** 2 + e[1] ** 2 + e[2] ** 2 - along * along)); }).sort((a, b) => a - b); return w.length ? part(w, 0.6) : 0; } }; }

/** crown, trunk: the real ones' geometry; rows × cols: how fine. An instanced geometry with aAo: how much light gets in there; below 0: bark; and aPaint: how
 *  the leaves thereabouts differ from the crown's own colour (halved, to fit) */
export function standIn(crown, trunk, rows, cols, seed = 7) {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, L = pointsOf(crown, 1), y0 = part(L, 0.015)[1], y1 = part(L, 0.996)[1], step = (y1 - y0) / rows, slim = y1 > 11;
  const pos = [], nor = [], ao = [], ix = [], R = [], mid = [];
  for (let r = 0; r <= rows; r++) {
    const y = y0 + step * r, near = L.filter((q) => Math.abs(q[1] - y) < step * 0.9), n = near.length || 1; mid.push([near.reduce((a, q) => a + q[0], 0) / n, near.reduce((a, q) => a + q[2], 0) / n]);
    const [mx, mz] = mid[r], all = near.map((q) => Math.hypot(q[0] - mx, q[2] - mz)).sort((a, b) => a - b), whole = all.length ? part(all, 0.86) : 0.3; R.push([]);
    for (let c = 0; c < cols; c++) { const a = (c / cols) * 6.2832, l = near.filter((q) => Math.cos(Math.atan2(q[2] - mz, q[0] - mx) - a) > Math.cos(4.2 / cols)).map((q) => Math.hypot(q[0] - mx, q[2] - mz)).sort((a, b) => a - b); R[r].push((l.length > 3 ? part(l, slim ? 0.88 : 0.92) * (slim ? 0.7 : 0.85) + whole * (slim ? 0.3 : 0.15) : whole * 0.8) + 0.2); }
  }
  for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) { // (in and out by turns, as the boughs lie over one another)
    const a = ((c + (r % 2) * 0.5) / cols) * 6.2832, up = r / rows, q = (R[r][c] + (r % 2 ? R[r][(c + 1) % cols] : R[r][c])) / 2, end = r === 0 ? 0.55 : r === rows ? (slim ? 0.45 : 0.75) : 1, j = 1 + (rnd() - 0.5) * (slim ? 0.3 : 0.4), d = q * end * j, y = y0 + step * (r + (rnd() - 0.5) * 0.55) - (slim ? 0.12 * q : 0);
    pos.push(mid[r][0] + Math.cos(a) * d, y, mid[r][1] + Math.sin(a) * d); const ny = slim ? 0.28 + up * 0.35 : (up - 0.38) * 1.9, l = Math.hypot(1, ny); nor.push(Math.cos(a) / l, ny / l, Math.sin(a) / l); ao.push(Math.min(1, (0.42 + 0.5 * up) * (0.72 + 0.5 * (j - 0.83) / 0.34)));
  }
  const tip = pos.length / 3; pos.push(mid[rows][0], y1 + (slim ? 0.2 : 0.15), mid[rows][1]); nor.push(0, 1, 0); ao.push(1); pos.push(mid[0][0], y0 + step * 0.5, mid[0][1]); nor.push(0, -1, 0); ao.push(0.16);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * cols + c, b = r * cols + ((c + 1) % cols), e = a + cols, f = b + cols; if (r % 2) ix.push(a, f, b, a, e, f); else ix.push(a, e, b, b, e, f); }
  for (let c = 0; c < cols; c++) { const a = rows * cols + c, b = rows * cols + ((c + 1) % cols), e = c, f = (c + 1) % cols; ix.push(a, tip, b, e, f, tip + 1); }
  // the leaves' own paint, as the real tree has it just there
  const col = crown.attributes.color, C = [0, 1, 2].map((a) => { let m = 0; for (const q of L) m += col.getComponent(q[3], a); return m / L.length; }), paint = [];
  for (let v = 0; v < pos.length; v += 3) { let w = 0; const c = [0, 0, 0]; for (const q of L) { const d = (q[0] - pos[v]) ** 2 + (q[1] - pos[v + 1]) ** 2 + (q[2] - pos[v + 2]) ** 2; if (d > 4) continue; const k = 1 / (0.15 + d); w += k; for (let a = 0; a < 3; a++) c[a] += col.getComponent(q[3], a) * k; } for (let a = 0; a < 3; a++) paint.push(Math.min(1, (w ? c[a] / w / C[a] : 1) / 2)); }
  // the trunk: the real stem, as thick and as crooked as it is, up into the crown; and nearer by, the boughs that part from it
  const fine = cols > 7, [stem, ...boughs] = limbs(trunk), sides = fine ? 6 : 4;
  const limb = (rings, n, dark) => { // rings: middle, girth, which way it goes
    const base = pos.length / 3;
    for (const { m, r, d } of rings) { const e = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = new THREE.Vector3(...e).cross(new THREE.Vector3(...d)).normalize(), y = new THREE.Vector3(...d).cross(x); for (let c = 0; c < n; c++) { const a = (c / n) * 6.2832, nx = [0, 1, 2].map((i) => x.getComponent(i) * Math.cos(a) + y.getComponent(i) * Math.sin(a)); pos.push(...m.map((v, i) => v + nx[i] * r)); nor.push(...nx); ao.push(-dark(m[1])); paint.push(0.5, 0.5, 0.5); } }
    for (let r = 0; r + 1 < rings.length; r++) for (let c = 0; c < n; c++) { const a = base + r * n + c, b = base + r * n + ((c + 1) % n), e = a + n, f = b + n; ix.push(a, b, e, b, f, e); }
  };
  const shade = (y) => (y > y0 ? Math.max(0.35, 0.85 - (y - y0) * 0.3) : y < 0 ? 0.6 : 0.85), fork = Math.min(y0 + (y1 - y0) * 0.3, ...boughs.map((l) => Math.min(...l.map((v) => v[1])))), top = Math.min(y0 + (y1 - y0) * 0.45, Math.max(...stem.map((v) => v[1])) - 0.2);
  limb((fine ? [-0.2, 0.7, Math.max(1.6, fork), top] : [-0.2, 0.9, top]).map((y) => { const at = girth(stem, (v) => v[1] - y, 0.35); return { m: [at.m[0], y < 0 ? -0.25 : y, at.m[2]], r: Math.max(0.05, at.r([0, 1, 0])) * 1.04, d: [0, 1, 0] }; }), sides, shade);
  if (fine && !slim) for (const l of boughs) {
    const foot = l.reduce((a, v) => (v[1] < a[1] ? v : a)), far = l.reduce((a, v) => (Math.hypot(...v.map((c, i) => c - foot[i])) > Math.hypot(...a.map((c, i) => c - foot[i])) ? v : a)), way = far.map((c, i) => c - foot[i]), len = Math.hypot(...way), d = way.map((c) => c / len), along = (v) => v.reduce((q, c, i) => q + (c - foot[i]) * d[i], 0) / len;
    limb([0.06, 0.72].map((k) => { const at = girth(l, (v) => along(v) - k, 0.1); return { m: at.m, r: Math.max(0.02, at.r(d)) * 1.1, d }; }), 3, shade);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aAo', new THREE.Float32BufferAttribute(ao, 1)); g.setAttribute('aPaint', new THREE.BufferAttribute(new Uint8Array(paint.map((v) => Math.round(v * 255))), 3, true)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g;
}

/** a trunk without its smaller boughs, for where the leaves hide them: the same stem, and the longest few */
export function lighter(g, keep = 0.3) {
  const p = g.attributes.position.array, ix = g.index.array, up = new Map(), root = limbOf(p, ix);
  for (let i = 0; i < p.length / 3; i++) { const r = root(i), b = up.get(r) || [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; for (let a = 0; a < 3; a++) { b[a * 2] = Math.min(b[a * 2], p[i * 3 + a]); b[a * 2 + 1] = Math.max(b[a * 2 + 1], p[i * 3 + a]); } up.set(r, b); }
  const long = [...up].map(([r, b]) => [r, Math.hypot(b[1] - b[0], b[3] - b[2], b[5] - b[4])]).sort((a, b) => b[1] - a[1]), stay = new Set(long.slice(0, Math.max(1, Math.ceil(long.length * keep))).map((q) => q[0])), out = [];
  for (let t = 0; t < ix.length; t += 3) if (stay.has(root(ix[t]))) out.push(ix[t], ix[t + 1], ix[t + 2]);
  const o = g.clone(); o.setIndex(out); return o;
}

/* ---------- a tree's own colour ---------- */
let N = null; const fr = Math.max, mix = (a, b, k) => a + (b - a) * k, ease = (a, b, v) => { const t = Math.min(1, fr(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, fract = (v) => v - Math.floor(v);
/** the noise the shaders read (groundView.js cN), here */
function noise(x, y) { N ||= noiseTexels(); const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const t = (a, b) => N[(((b % NOISE_N) + NOISE_N) % NOISE_N * NOISE_N + ((a % NOISE_N) + NOISE_N) % NOISE_N) * 4] / 255; return mix(mix(t(i, j), t(i + 1, j), u), mix(t(i, j + 1), t(i + 1, j + 1), u), v); }
const RUST = [0.47, 0.17, 0.085], WINE = [0.33, 0.1, 0.075], FIRE = [0.66, 0.27, 0.1], GOLD = [0.66, 0.43, 0.17], DUN = [0.4, 0.27, 0.15], COPPER = [0.52, 0.225, 0.095];
/** what colour a tree is: t its own tone (0..1), where it stands, its kind (land.js KINDS). As CROWN_TONE has it (groundView.js), which paints the
 *  wood too far off for trees, but that ginkgos are gold and metasequoias copper */
export function toneOf(t, x, z, kind) {
  const a = noise(x * 0.013 + 7, z * 0.013 + 7), b = noise(x * 0.031, z * 0.031), q = fract(t * 7.31 + a * 0.9), k1 = ease(0.45, 0.8, b + (t - 0.5) * 0.5), k2 = ease(0.45, 0.7, q) * 0.8, k3 = ease(0.74, 0.9, q) * (0.35 + 0.65 * ease(0.35, 0.65, a)), k4 = ease(0.12, 0.02, fract(t * 13.7)) * 0.8, w = 0.82 + 0.36 * fract(t * 23.3);
  return [0, 1, 2].map((i) => { let c = mix(mix(mix(mix(RUST[i], WINE[i], k1), FIRE[i], k2), GOLD[i], k3), DUN[i], k4); if (kind === 2) c = mix(c, GOLD[i], 0.75); else if (kind > 2) c = mix(c, COPPER[i], 0.6); return c * w; });
}
