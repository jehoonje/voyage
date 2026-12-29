// The hidden way over, to the eye (숨은 문): post.js bends what is seen through it, from what this says each frame: how much of it
// shows from where the eye is (gate.js seen), and how much white light comes through, more the nearer one is. Nothing of its own
// stands in either scene, and off its line nothing at all is done.
import * as THREE from 'three';
import { gate, seen, byGate, HALF, UP } from './gate.js';
import { rolled } from './bend.js';
import { near, roadY, roadZ } from './land.js';
import { sstep } from '../noise.js';

export function createGateView() {
  let k = 0, want = 0; const G = { k: 0, white: 0, at: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), n: new THREE.Vector3() };
  /** dt on, for an eye that is so far short of it, off its line and up. Null: nothing to draw */
  function show(dt, before, side, up, may) {
    want = may ? seen(before, side, up) : 0; k += (want - k) * Math.min(1, dt * 5); if (want === 0 && k < 0.01) k = 0; if (k <= 0) return null;
    G.k = k; G.white = 0.1 + 0.75 * sstep(24, 5, Math.hypot(before, side)); return G;
  }
  return {
    /** how much of it one sees just now */
    get k() { return want; },
    /** at home, for an eye at p */
    home(dt, p, may) {
      const g = gate(), q = byGate(p.x, p.z), o = show(dt, -q.on, q.side, p.y - g.y, may); if (!o) return null;
      o.at.set(g.x, g.y + UP, g.z); o.x.set(g.c, 0, -g.s).divideScalar(HALF.w); o.y.set(0, 1 / HALF.h, 0); o.n.set(g.s, 0, g.c); return o;
    },
    /** in there (the bend set): it stands across the road at u = 0, to be seen and gone through from either side */
    inside(dt, p, may) {
      const u = near(p.x), side = u < 0 ? -1 : 1, y = roadY(0), o = show(dt, Math.abs(u), p.z - roadZ(0), p.y - y, may); if (!o) return null;
      const a = rolled(p.x - u, y + UP, roadZ(0), o.at); o.x.set(0, 0, side / HALF.w); o.y.set(-Math.sin(a), Math.cos(a), 0).divideScalar(HALF.h); o.n.set(-Math.cos(a), -Math.sin(a), 0).multiplyScalar(side); return o;
    },
  };
}
