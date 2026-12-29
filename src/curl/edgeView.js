// The edge of the hills while they stand curled up (일렁이는 가장자리): all along it the air shimmers, a low curtain of it, by which one sees
// where one goes in and comes out. The same air as the hidden way in the autumn walk (../roll/gateView.js, ../post.js), only long: the
// piece of it nearest the eye is drawn. Nothing stands in the scene for it, and away from the edge nothing is done.
import * as THREE from 'three';
import { BLOSSOM } from '../blossom.js';
import { sstep } from '../noise.js';
import { BEND, curled } from './bend.js';
import { EDGE, LOOP } from './loop.js';

export const SEEN = 130, WIDE = 46, HIGH = 7.5; // m: from how far off it begins to show; half as long as the piece drawn; half as high
export function createEdgeView(ground) {
  let k = 0, y = 0, asked = 0; const G = { k: 0, white: 0, wide: WIDE, on: 0, at: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), n: new THREE.Vector3() }, X = new THREE.Vector3(), Y = new THREE.Vector3();
  const turn = (v, a) => { const s = v.x * BEND.sx + v.z * BEND.sz, c = Math.cos(a), i = Math.sin(a), d = s * c - v.y * i - s; const up = s * i + v.y * c; v.x += d * BEND.sx; v.z += d * BEND.sz; v.y = up; return v; }; // (the way a thing's sides point, up on the wall)
  return {
    get k() { return k; },
    /** for an eye at p (as it is drawn: LOOP's D on from its true place); may: is there a way over just now? Null: nothing to draw */
    show(dt, p, may) {
      const dx = p.x - LOOP.dx - BLOSSOM.x, dz = p.z - LOOP.dz - BLOSSOM.z, r = Math.hypot(dx, dz), off = Math.abs(r - EDGE), want = may ? 1 - sstep(SEEN * 0.55, SEEN, off) : 0;
      k += (want - k) * Math.min(1, dt * 4); if (want === 0 && k < 0.01) k = 0; if (k <= 0) return null;
      const c = dx / r, s = dz / r, x = BLOSSOM.x + c * EDGE, z = BLOSSOM.z + s * EDGE; if ((asked -= dt) <= 0) { asked = 0.2; const h = ground(x, z), g = (ground(x - s * 16, z + c * 16) + ground(x + s * 16, z - c * 16)) / 2; y += (Math.max(0, h * 0.6 + g * 0.4) - y) * (Math.abs(h - y) > 12 ? 1 : 0.4); }
      G.k = k; G.white = 0.08 + 0.5 * sstep(26, 4, off); G.on = Math.atan2(s, c) * EDGE; G.at.set(x + LOOP.dx, y + HIGH - 2, z + LOOP.dz); X.set(-s, 0, c); Y.set(0, 1, 0); G.n.set(c, 0, s);
      if (BEND.k > 0) { const a = ((G.at.x - BEND.x) * BEND.sx + (G.at.z - BEND.z) * BEND.sz) * BEND.k; curled(G.at.x, G.at.y, G.at.z, G.at); for (const v of [X, Y, G.n]) turn(v, a); }
      G.x.copy(X).divideScalar(WIDE); G.y.copy(Y).divideScalar(HIGH); return G;
    },
  };
}
