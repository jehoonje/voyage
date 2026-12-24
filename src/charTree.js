// The burnt trees of the burning ring (volcano.js): what a wood leaves when fire has been through it. A few stems out of one
// foot, forking and forking again, every twig bent; the bark gone to charcoal, split here and there down to the pale wood.
// Three shapes of one standing, and one that has come down. chunks.js sets them out as it does the living ones.
import * as THREE from 'three';
import { vnoise } from './noise.js';

/** one shape: indexed triangles, metres, its foot at the origin. lying: brought down, on its side */
export function charTree(seed, { tall = 7, stems = 2, forks = 4, spread = 0.42, lying = false } = {}) {
  let q = (seed * 7919 + 13) % 2147483647; const rnd = () => (q = (q * 48271) % 2147483647) / 2147483647;
  const pos = [], nor = [], uv = [], col = [], ix = [];
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), n = new THREE.Vector3();
  /** a limb along pts, thinning from r0 to r1, `sides` round */
  function tube(pts, r0, r1, sides, flare) {
    const base = pos.length / 3; let run = 0; X.set(1, 0, 0.13);
    for (let i = 0; i < pts.length; i++) {
      const t = i / (pts.length - 1), a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; Y.copy(b).sub(a).normalize(); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z).normalize();
      if (i) run += pts[i].distanceTo(pts[i - 1]); const r = (r0 + (r1 - r0) * t) * (1 + (flare ? 1.1 * Math.max(0, 1 - t * 4.5) ** 2 : 0));
      for (let k = 0; k <= sides; k++) {
        const e = (k / sides) * Math.PI * 2, rr = r * (1 + 0.16 * vnoise(Math.cos(e) * 1.7 + seed, run * 1.1 + Math.sin(e) * 1.7)); n.copy(X).multiplyScalar(Math.cos(e)).addScaledVector(Z, Math.sin(e));
        const p = pts[i]; pos.push(p.x + n.x * rr, p.y + n.y * rr, p.z + n.z * rr); nor.push(n.x, n.y, n.z); uv.push((k / sides) * (sides > 5 ? 2 : 1), run / 1.6);
        // charcoal; and where it has split, the wood
        const split = Math.max(0, vnoise(Math.cos(e) * 2.1 + seed * 3, p.y * 0.5 + Math.sin(e) * 2.1 + run * 0.25) - 0.34) * 3, w = Math.min(1, split) * (sides > 4 ? 1 : 0.35), g = 0.13 + 0.05 * vnoise(run * 3, e * 2);
        col.push(g + w * 0.62, g * 0.95 + w * 0.34, g * 0.95 + w * 0.2);
      }
    }
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sides; k++) { const a = base + i * (sides + 1) + k, b = a + sides + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  function grow(from, dir, len, r, left) {
    const N = left > 2 ? 5 : left > 0 ? 4 : 3, pts = [from.clone()], d = dir.clone(), p = from.clone();
    for (let i = 0; i < N; i++) { d.x += (rnd() - 0.5) * 0.5; d.z += (rnd() - 0.5) * 0.5; d.y += (rnd() - 0.4) * 0.34; d.normalize(); p.addScaledVector(d, len / N); pts.push(p.clone()); }
    tube(pts, r, r * (left ? 0.62 : 0.22), left > 2 ? 7 : left > 1 ? 5 : left > 0 ? 4 : 3, left === forks);
    if (!left) return;
    const kids = left > 2 ? 3 : 2 + (rnd() < 0.55 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const at = k === 0 ? pts[pts.length - 1] : pts[Math.max(1, pts.length - 1 - Math.floor(rnd() * 3))], a = rnd() * 6.283, s = spread * (0.6 + 0.9 * rnd()) * (k === 0 ? 0.6 : 1.35);
      const e = d.clone().add(new THREE.Vector3(Math.cos(a) * s, 0.12, Math.sin(a) * s)).normalize(); if (e.y < 0.05) e.y = 0.15 + 0.3 * rnd();
      grow(at, e, len * (0.6 + 0.24 * rnd()), r * (k === 0 ? 0.62 : 0.5), left - 1);
    }
  }
  for (let k = 0; k < stems; k++) { const a = (k / stems) * 6.283 + rnd() * 1.4, s = stems > 1 ? 0.2 + 0.2 * rnd() : 0.06; grow(new THREE.Vector3(Math.cos(a) * 0.13 * (stems - 1), -0.35, Math.sin(a) * 0.13 * (stems - 1)), new THREE.Vector3(Math.cos(a) * s, 1, Math.sin(a) * s).normalize(), tall * 0.36 * (1 - 0.18 * k), 0.2 * (tall / 7) * (1 - 0.22 * k), forks); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix);
  if (lying) { g.rotateZ(-1.42); g.computeBoundingBox(); g.translate(-tall * 0.42, 0.34, 0); }
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
