// CANOPY SPLIT as it is seen (숲과 정글): a forenoon under great trees, the light coming down between them; the lakes green and still; old giants fallen across
// the way; and where it parts, a thicket on the moss.
import * as THREE from 'three';
import { landscape, seeded, rough } from './landscape.js';
import { earthMaterial } from './earth.js';
import * as LAND from './canopyLand.js';
import { TYPES } from '../vegetation.js';

const bark = (x, y, z, u, v) => { const k = 0.8 + 0.25 * rough(x * 0.9 + z, y * 0.35), g = Math.max(0, Math.min(1, 0.45 + 0.5 * rough(x * 0.4, y * 0.3 + z * 0.4))); return [(0.34 - 0.14 * g) * k, (0.26 + 0.1 * g) * k, (0.16 - 0.08 * g) * k]; }, moss = (x, y, z) => { const k = 0.8 + 0.25 * rough(x * 0.5, z * 0.5 + y); return [0.2 * k, 0.33 * k, 0.07 * k]; };

export function createCanopyPlace({ renderer, C, Q }) {
  const P = landscape({ renderer, C, Q, LAND, time: 0.352, cover: 0.46, stuff: ['moss', 0.3], ground: (way) => earthMaterial({ kind: 'moss', way, U: P0.U }), sea: { deep: [0.012, 0.075, 0.06], pale: [0.12, 0.25, 0.12], glass: [0.42, 0.62, 0.4] },
    lift(o, x, z) { o.up = LAND.roof(x, z, o.h, o.d); o.h += o.up; o.kind = o.up / 21; },
    sky(x, z, o) { o.meadow = 0; o.near = 70; o.far = 900; o.clear = 600; o.end = 1500; o.mist = 9; } }), P0 = P, rnd = seeded(77), W = {};
  const at = (i, w, o) => { o.x = C.x[i] + C.nx[i] * w; o.z = C.z[i] + C.nz[i] * w; return o; }, sunny = (x, z) => 0.6 + 0.4 * P.lay().sunAt(x, z);
  /* the stems one could run into: old ones, broad at the foot, with the wood's roof on top of them */
  P.add(function* () {
    const crown = [], list = C.posts.filter((o) => o.what === 3), g = new THREE.BufferGeometry(), pos = [], col = [], ix = [], A = 30, Y = 14; for (let j = 0; j <= Y; j++) for (let i = 0; i <= A; i++) { const v = j / Y, h = v * v * 30, a = (i / A) * Math.PI * 2, foot = Math.exp(-h / 2.6), r = (0.5 + 0.12 * (1 - v)) * (1 + 0.07 * Math.sin(a * 5 + h * 0.3)) + foot * (0.34 + 0.34 * Math.max(0, Math.cos(a * 5 + 0.6)) ** 1.5), x = Math.cos(a) * r, z = Math.sin(a) * r, c = bark(x * 3, h, z * 3); pos.push(x, h - 0.6, z); col.push(c[0] * 1.25, c[1] * 1.2, c[2] * 1.2); } for (let j = 0; j < Y; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const l = list.map((o, i) => { const y = C.stillAt(o.i * C.step, o.w); crown.push({ x: o.x, y: y - 3, z: o.z, a: i * 2.3, sx: 2.5, sy: 2.9, c: [0.95, 1, 0.9] }); return { x: o.x, y, z: o.z, a: i * 1.7, sx: o.r, sy: 1 }; });
    yield* P.plant([[g, mat]], l, { cast: true, own: true, name: 'stems' }); yield* P.plant(TYPES.jungle.slice(1), crown, { see: 420 });
  }, 0.3);
  P.fins((u) => 1.1 * Math.sin(Math.PI * u) ** 0.5, moss, 1.8, false);
  /* fallen giants, lying across the way from bank to bank */
  P.add(function* () {
    const a = {}, b = {}; for (const f of [0.085, 0.36, 0.61, 0.79, 0.93]) { let i = Math.round(f * C.n); for (let e = 0; e < 90 && (C.wetAt(i * C.step, 0) || Math.abs(C.k[i]) > 0.004 || (C.isleAt && C.isleAt[i])); e++) i++; i %= C.n; const s = i * C.step; const L = C.L[i] + 13, R = C.R[i] + 15, hi = 14 + rnd() * 3, lo = 11 + rnd() * 2, sk = (rnd() - 0.5) * 16, flip = rnd() < 0.5; C.place(s + sk, L, a); C.place(s - sk, -R, b); const y0 = C.stillAt(s, 0), dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      P.rock((u, v) => { const q = v * Math.PI * 2, k = flip ? 1 - u : u, r = (1.25 + 1.0 * k + 0.9 * Math.max(0, k - 0.9) * 10 * 0.5) * (1 + 0.09 * rough(u * 22, v * 7)), y = y0 + (flip ? lo + (hi - lo) * u : hi + (lo - hi) * u) + 1.6 * Math.sin(u * Math.PI), o = -0.08 * len + u * len * 1.16; return [a.x + ux * o - uz * Math.cos(q) * r, y + Math.sin(q) * r, a.z + uz * o + ux * Math.cos(q) * r]; }, 46, 12, (x, y, z, u, v) => (Math.sin(v * Math.PI * 2) > 0.2 ? moss(x, y, z) : bark(x, y, z)), 'fallen', { castShadow: true }); yield; }
  }, 0.3);
  /* the wood itself: great trees from a few steps off the way on, younger ones between, and on the floor what grows in their shade */
  P.add(function* () {
    const trees = [], leaf = [], fern = [], bush = [], big = [], tops = [], o = {}, clear = (x, z, d) => { const w = P.lay().way(x, z, W); return !w || w.d > d; }, N = C.n; let n = 0;
    for (const o2 of C.isles) for (let e = 3; e < o2.m - 2; e++) { const i = (o2.i0 + e) % N, t = C.isleAt[i]; if (!t) continue; const w = (t.lo + t.hi) / 2, half = (t.hi - t.lo) / 2; for (let c = 0; c < 3; c++) { at(i, w + (rnd() - 0.5) * 2 * Math.max(0, half - 1), o); const y = C.stillAt(i * C.step, 99) * 0 + C.stillAt(i * C.step, t.lo - 1) + 0.7, v = sunny(o.x, o.z) * (0.85 + rnd() * 0.3), k = 1 + rnd() * 0.9; (rnd() < 0.45 ? leaf : rnd() < 0.6 ? fern : bush).push({ x: o.x, y, z: o.z, a: rnd() * 6.28, sx: k, sy: k, c: [v, v, v] }); } if (e % 6 === 3 && half > 3) { at(i, w, o); const k = 1.9 + rnd() * 0.8, v = sunny(o.x, o.z); trees.push({ x: o.x, y: C.stillAt(i * C.step, t.lo - 1), z: o.z, a: rnd() * 6.28, sx: k, sy: k * 1.15, c: [v, v, v] }); } }
    for (let i = 0; i < N; i += 5) for (const sd of [1, -1]) { // (those that lean out over the way)
      if ((++n & 15) === 0) yield; if (rnd() < 0.12) continue; const j = (i + (sd > 0 ? 0 : 2)) % N, edge = sd > 0 ? C.L[j] : C.R[j], d = 3.6 + rnd() * 3; at(j, sd * (edge + d), o); if (!clear(o.x, o.z, 3)) continue; const q = P.lay().lay(o.x, o.z), h = q.h - q.up; if (h < 0.5) continue; const k = 2.5 + rnd() * 0.9, v = sunny(o.x, o.z) * (0.82 + rnd() * 0.3), lean = 0.2 + rnd() * 0.16, ax = C.nx[j] * sd, az = C.nz[j] * sd;
      trees.push({ x: o.x, y: h - 0.5, z: o.z, a: 0, sx: k, sy: k * (1.05 + rnd() * 0.25), lean: ax * lean, tilt: -az * lean, c: [v * (0.9 + rnd() * 0.2), v, v * 0.88] }); }
    for (let i = 0; i < N; i++) for (const sd of [1, -1]) {
      if ((++n & 63) === 0) yield; const edge = sd > 0 ? C.L[i] : C.R[i];
      for (const [every, d0, d1, s0, s1] of [[9, 5, 9, 1.5, 2.2], [6, 11, 22, 1.9, 2.9]]) { if ((i + sd * 3 + every * 7) % every) continue; at(i, sd * (edge + d0 + rnd() * (d1 - d0)), o); const x = o.x + (rnd() - 0.5) * 8, z = o.z + (rnd() - 0.5) * 8; if (!clear(x, z, d0 - 0.5)) continue; const q = P.lay().lay(x, z), h = q.h - q.up; if (h < 0.7) continue; const k = s0 + rnd() * (s1 - s0), v = sunny(x, z) * (0.82 + rnd() * 0.3); trees.push({ x, y: h - 0.2, z, a: rnd() * 6.28, sx: k, sy: k * (1 + rnd() * 0.35), c: [v * (0.9 + rnd() * 0.2), v, v * 0.88] }); }
      if ((i + sd * 2) % 4 === 0) { const d = 23 + rnd() * 20; at(i, sd * (edge + d), o); const q = P.lay().lay(o.x, o.z), k = 2.2 + rnd() * 1.5, v = sunny(o.x, o.z) * (0.8 + rnd() * 0.35); if (q.up > 9) tops.push({ x: o.x, y: q.h - k * 7.6, z: o.z, a: rnd() * 6.28, sx: k * 1.15, sy: k, c: [v * (0.85 + rnd() * 0.25), v, v * 0.8] }); } // (crowns on the roof)
      if ((i + sd) % 2 === 0) { const d = 8 + rnd() * 16; at(i, sd * (edge + d), o); const q = P.lay().lay(o.x, o.z), h = q.h - q.up; if (clear(o.x, o.z, 7) && h > 0.6) { const k = 2.6 + rnd() * 2.6, v = sunny(o.x, o.z) * (0.6 + rnd() * 0.3); big.push({ x: o.x, y: h - 0.3 + rnd() * d * 0.32, z: o.z, a: rnd() * 6.28, sx: k * 1.15, sy: k, c: [v * 0.85, v, v * 0.7] }); } }
      for (let c = 0; c < 2; c++) { const d = 1.6 + 16 * rnd() ** 1.8; at(i, sd * (edge + d), o); const x = o.x + (rnd() - 0.5) * 6, z = o.z + (rnd() - 0.5) * 6; if (!clear(x, z, 1.4)) continue; const q = P.lay().lay(x, z), h = q.h - q.up; if (h < 0.4) continue; const r = rnd(), k = 1 + rnd() * 1.2, v = sunny(x, z) * (0.8 + rnd() * 0.35); (r < 0.4 ? leaf : r < 0.75 ? fern : bush).push({ x, y: h - 0.1, z, a: rnd() * 6.28, sx: k, sy: k, c: [v, v, v * 0.92] }); }
    }
    yield* P.plant(TYPES.jungle, trees, { see: 330, tile: 128 }); yield* P.plant([TYPES.jungle[1]], tops, { see: 420, tile: 128, name: 'crowns' }); yield* P.plant(TYPES.bigleaf, leaf, { see: 170, tile: 128 }); yield* P.plant(TYPES.fern, fern, { see: 150, tile: 128 }); yield* P.plant(TYPES.bush, bush, { see: 190, tile: 128 }); yield* P.plant(TYPES.bush, big, { see: 330, tile: 128, name: 'thicket' });
  }, 3);
  /* the light that comes down between the crowns */
  P.add(function* () {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), m = new THREE.ShaderMaterial({ uniforms: { uT: P.U.uT, uSun: P.U.uSun }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU; varying float vA, vS; void main(){ vU = uv; vec4 w = instanceMatrix * vec4(position, 1.), v = viewMatrix * w; vS = fract(instanceMatrix[3].x * .37); vec3 n = normalize(instanceMatrix[2].xyz), e = normalize(cameraPosition - instanceMatrix[3].xyz); vA = smoothstep(14., 60., -v.z) * smoothstep(330., 190., -v.z) * smoothstep(.08, .5, abs(dot(n, e))); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec2 vU; varying float vA, vS; uniform float uT; uniform vec3 uSun; void main(){ float x = abs(vU.x * 2. - 1.), a = (1. - x * x) * (.55 + .45 * sin(vU.x * 23. + vS * 9. + uT * .25)) * smoothstep(0., .2, vU.y) * smoothstep(1., .6, vU.y); gl_FragColor = vec4(uSun * vec3(1., .96, .72) * a * vA * .17, 1.); }' });
    const l = [], M = new THREE.Matrix4(), up = P.sun.clone().normalize(), side = new THREE.Vector3(), nn = new THREE.Vector3(), o = {}; if (up.y < 0.5) { const f = Math.sqrt((1 - 0.25) / (up.x * up.x + up.z * up.z)); up.set(up.x * f, 0.5, up.z * f); }
    for (let i = 0; i < C.n; i += 5) { if (rnd() < 0.3) continue; const sd = rnd() < 0.5 ? 1 : -1; at(i, sd * ((sd > 0 ? C.L[i] : C.R[i]) * (0.3 + rnd() * 0.9)), o); const y = C.stillAt(i * C.step, 0), a = rnd() * 6.28; side.set(Math.cos(a), 0, Math.sin(a)); nn.crossVectors(side, up).normalize(); side.crossVectors(up, nn).normalize(); l.push(M.clone().makeBasis(side.clone().multiplyScalar(5 + rnd() * 8), up.clone().multiplyScalar(42), nn).setPosition(o.x, y - 1, o.z)); }
    const mesh = new THREE.InstancedMesh(g, m, l.length); l.forEach((q, i) => mesh.setMatrixAt(i, q)); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 4; mesh.name = 'shafts'; P.scene.add(mesh); P.hide.push(mesh); yield;
  }, 0.2);
  P.leave(); return P;
}
