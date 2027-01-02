// GREEN SWELL as it is seen (파도치는 초원): a great meadow under a noon sky, its whole land going in waves, and in the midst of it the one hill that lies
// still, with the lone tree on it. Everything that stands there goes up and down with the land (swell.js heaved).
import { landscape, seeded } from './landscape.js';
import { groundMaterial } from './sward.js';
import * as LAND from './swellLand.js';
import * as THREE from 'three';
import { LONE, TYPES } from '../vegetation.js';
import { TREE } from './swellLand.js';
import { SIZE } from '../leaTree.js';

export function createSwellPlace({ renderer, C, Q }) {
  const P = landscape({ renderer, C, Q, LAND, time: 0.417, cover: 0.5, light: 1, grass: true, heap: 5.5, ground: (way) => groundMaterial({ way, at: LAND.at, U: P0.U, heave: C.swell, uSwT: P0.uSw }),
    sky(x, z, o) { o.meadow = 1; o.near = 190; o.far = 2200; o.clear = 1300; o.end = 1850; } }), P0 = P;
  const rnd = seeded(23); P.firs(() => true, 1500, () => { const l = [], o = {}; for (const _ of P.between(2, (i, lo, hi) => { if (hi - lo < 16 || rnd() < 0.45) return; P.onto(i, lo + 7 + rnd() * (hi - lo - 14), o); l.push([o.x, o.y - 0.2, o.z, rnd(), P.lay().sunAt(o.x, o.z)]); })) void _; return l; }); P.stones(0x6f6a62);
  P.add(function* () { // what stands on the land between the way and its alley: boulders and bushes, that one sees where it begins
    const rocks = [], low = [], o = {}; yield* P.between(1, (i, lo, hi, e) => { const v = 0.7 + 0.35 * rnd(); if (e % 4 === 0 || hi - lo < 10) { P.onto(i, lo + 2.5 + rnd() * (hi - lo - 5), o); const k = 0.9 + rnd() * 2.1; rocks.push({ ...o, y: o.y - 0.2, a: rnd() * 6.28, sx: k, sy: k * (0.7 + rnd() * 0.5), c: [v, v, v * 0.96] }); } P.onto(i, lo + 2 + rnd() * (hi - lo - 4), o); const k = 0.9 + rnd() * 1.1; low.push({ ...o, y: o.y - 0.15, a: rnd() * 6.28, sx: k, sy: k * 0.9, c: [v * 0.9, v, v * 0.7] }); });
    yield* P.plant(TYPES.rock, rocks, { see: 500 }); yield* P.plant(TYPES.bush, low, { see: 260 });
  }, 0.4);
  P.add(function* () { // the lone tree, as it stands out there (leaTree.js)
    const [trunk, leaves] = LONE, y = TREE.y - 0.12, one = (c) => [{ x: 0, y, z: 0, a: 1.7, sx: SIZE, c }]; yield* P.plant([trunk], one([0.8, 0.76, 0.72])); yield* P.plant([leaves], one([0.5, 0.66, 0.46]));
    const g = new THREE.IcosahedronGeometry(1, 3), A = g.attributes.position; for (let i = 0; i < A.count; i++) { const a = A.getX(i), b = A.getY(i), c = A.getZ(i), k = 1 + 0.1 * Math.sin(a * 7 + 1) * Math.sin(b * 8) + 0.08 * Math.sin(c * 9 + a * 4); A.setXYZ(i, a * k * 5.4, Math.max(-0.45, b * k) * 3.1, c * k * 5.1); } g.computeVertexNormals(); g.translate(0, 7.1, 0); g.scale(SIZE, SIZE, SIZE); g.translate(0, y, 0); P.put(g, new THREE.MeshLambertMaterial({ color: new THREE.Color(0.035, 0.085, 0.03) }), 'tree-heart'); // (from afar its leaves are finer than a pixel: a dark heart fills the crown)
  }, 0.2);
  P.leave(); return P;
}
