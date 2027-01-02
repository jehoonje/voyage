// A map's place put together (맵 장면 짜기): what every one of them has: its land, the way through it, its blades where there is grass, its stones; and the ways to
// plant it. Each map's own file (meadowPlace.js …) says what it is made of, and adds what only it has.
import * as THREE from 'three';
import { createPlace } from './place.js';
import { createLay } from './placeLand.js';
import { createSward } from './sward.js';
import { heaved } from './swell.js';
import { createSea, laneMaterial } from './sea.js';
import { rockMaterial, N_GLSL } from './earth.js';
import { AIR } from '../airlight.js';
import { TINT, LEAF_LIGHT, TYPES } from '../vegetation.js';
import { firsBy, firFoot } from '../greatMeadows.js';
import { SPIRE } from '../treeModels.js';
import { treeGirth, treeStretch, treeTurn } from '../forestry.js';
import { palmLean } from '../chunks.js';
import { rimLight } from '../wind.js';
import { ATMOS } from '../atmos.js';
import { createFirPicture, FW, FH } from '../firPicture.js';
import { firPatch } from '../firGlsl.js';

/** ground(way): what the land is made of (way: the band of the way); grass: is there any; sea: is there any (sea.js), and its colours; light: the meadows' own light (0..1, sky.js setMeadow), for the sun's way; bio, wx, mist: place.js */
export function landscape({ renderer, C, Q, LAND, time, cover = 0.42, sky, light = 0, ground, grass = false, reach = 1900, bio, wx, lift = null, hue = null, sea = null, stuff = 'shore', heap = 0 }) {
  const P = createPlace({ renderer, time, cover, sky, bio, wx }), { scene, env, U } = P, trash = [], hide = [], far = [], heave = C.swell, uT = { value: 0 }; let lay = null, sward = null, me = null, all = [];
  env.follow(time); env.setMeadow(light); env.update(0, performance.now(), 0, 0, 0, null, P.bio, P.wx); const sun = env.skyUniforms.uDir.value.clone();
  /** what stands still of itself, but on a land that heaves goes with it */
  const W = {}, on = (mat, whole = false) => (heave ? heaved(mat, heave, uT, whole) : mat);
  const put = (g, mat, name, more = {}) => { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.name = name; Object.assign(m, more); if (heave) m.frustumCulled = false; scene.add(m); return m; };
  P.add(function* () { lay = createLay(C, LAND, { sun, reach, beside: C.beside || 100, lift, sea: !!sea, heap }); yield* lay.shine(); }, 2);
  P.add(function* () { const out = [], mat = on(ground(false)); yield* lay.squares(out); for (const g of out) { g.boundingSphere.radius += heave ? heave.high : 0; put(g, mat, 'land').frustumCulled = true; } }, 7);
  P.add(function* () {
    const out = { parts: [], wet: sea ? [] : null, tex: null }, mat = on(ground(true)); yield* lay.band(out, hue || ((s, c) => c.set(C.sectors[C.sectorAt(s)].tint))); for (const g of out.parts) put(g, mat, 'way', { receiveShadow: true }); for (const t of Object.values(out.tex)) trash.push(t); P.band = out; if (sea) { const lane = laneMaterial(U); for (const g of out.wet) put(g, lane, 'lane', { renderOrder: 2 }); }
    if (grass) { sward = createSward(C, out.tex, { at: LAND.at, U: { ...U, uSwT: uT }, heave, more: Q.shadowMap >= 2048 ? 1.3 : Q.light ? 1 : 0.5 }); scene.add(sward.group); hide.push(sward.group); }
  }, 1);

  if (sea) P.add(function* () { P.sea = createSea({ env, lie: (x, z) => { const o = LAND.lie(x, z), w = lay.way(x, z, W); if (w && w.d < 8 && !C.wetAt(w.i * C.step + 0.1, 0)) o.h = Math.max(o.h, 0.5); return o; }, box: lay.box, U, ...sea }); yield* P.sea.build(scene); env.water.visible = false; }, 2);

  /* ---------- to plant it with ---------- */
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  /** list: [{ x, y, z, a (turned), sx, sy, tilt, c: [r, g, b] }], in squares of their own, each drawn only within `see` m. parts: [[geometry, material] …] (TYPES) */
  function* plant(parts, list, { see = 1e9, tile = 256, cast = false, own = false, name = 'plants' } = {}) {
    const by = new Map(); for (const o of list) { const k = Math.floor(o.x / tile) + ',' + Math.floor(o.z / tile); let l = by.get(k); if (!l) by.set(k, (l = [])); l.push(o); }
    for (const l of by.values()) { for (const [geo, mat] of parts) {
      const g = new THREE.BufferGeometry(); g.setIndex(geo.index); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(l.length).fill(1), 1)); if (!own) mat.userData.shared = true;
      const m = new THREE.InstancedMesh(g, mat, l.length); l.forEach((o, i) => { m.setMatrixAt(i, M4.compose(p.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.tilt || 0, o.a || 0, o.lean || 0)), s.set(o.sx, o.sy ?? o.sx, o.sz ?? o.sx))); m.setColorAt(i, o.c ? col.setRGB(...o.c) : col.setRGB(1, 1, 1)); });
      if (mat.userData.depth) m.customDepthMaterial = mat.userData.depth; m.computeBoundingSphere(); m.boundingSphere.radius += heave ? heave.high : 0; m.castShadow = cast; m.receiveShadow = cast; m.matrixAutoUpdate = false; m.name = name; m.userData.keepIndex = true; scene.add(m); far.push({ m, see });
    } yield; }
  }
  const ROCK = on(rockMaterial(...[stuff].flat()));
  /** a rock of any shape: at(u, v) → [x, y, z] over nu × nv squares; hue(x, y, z, u, v) → [r, g, b] */
  const rock = (at, nu, nv, hue, name = 'rock', more = {}) => { const pos = [], c = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = at(i / nu, j / nv); pos.push(...q); c.push(...hue(...q, i / nu, j / nv)); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere(); return put(g, ROCK, name, more); };
  /** what parts the way in two, as high(u, side) m stands over it: u 0..1 along it, side: 0 the right flank, 1 the left */
  const fins = (high, hue, lean = 1.4, cast = true) => P.add(function* () { const I = {}; for (const o of C.isles) {
    const half = (u) => ((o.hi - o.lo) / 2) * Math.sqrt(Math.max(0, Math.sin(Math.PI * u))), mid = (o.lo + o.hi) / 2, foot = (s, w) => C.stillAt(s, w);
    rock((u, v) => { const s = (o.i0 + u * o.m) * C.step, h = half(u), k = v * 2 - 1, edge = Math.min(1, (1 - Math.abs(k)) * 3.2), top = high(u, v, o), n = rough(s * 0.11, v * 5) * 0.9 + rough(s * 0.34, v * 11) * 0.4, w = mid + k * h - Math.sign(k) * Math.min(h * 0.4, lean * edge * (0.7 + 0.3 * n)); C.place(s, w, I); const base = Math.min(foot(s, o.lo - 2), foot(s, o.hi + 2)); return [I.x, base - 1.5 + (top + 1.5 + (edge > 0.9 ? n * 1.6 : n * 0.5) * Math.min(1, top * 0.12)) * Math.sin(edge * Math.PI / 2) * Math.min(1, h / 2.2), I.z]; }, Math.round(o.m * 2), 22, hue, 'fin', { castShadow: cast, receiveShadow: cast }); yield; } }, 0.4);
  /** the land between the way and its alleys, every `every` samples: f(i: which, lo, hi: m left of the middle from where to where, e: how far along it, q: the alley) */
  const between = function* (every, f) { for (const q of C.alleys) for (let e = 0; e <= q.m; e += every) { const i = C.at(q.i0 + e), lo = C.between[i * 2], hi = C.between[i * 2 + 1]; if (hi - lo > 5) f(i, lo, hi, e, q); if (e % 32 < every) yield; } };
  /** a place on it: into o { x, y, z } */
  const onto = (i, w, o = {}) => { o.x = C.x[i] + C.nx[i] * w; o.z = C.z[i] + C.nz[i] * w; o.y = C.stillAt(i * C.step, w) + lay.mound(i, w); return o; };
  /** a ridge of rock along it, high(s, v) m over the way */
  const ridges = (high, hue, inset = 4) => P.add(function* () { const o = {}; for (const q of C.alleys) { let a = 0, b = q.m; const wide = (e) => { const i = C.at(q.i0 + e); return C.between[i * 2 + 1] - C.between[i * 2]; }; while (wide(a) < inset * 2 + 2) a++; while (wide(b) < inset * 2 + 2) b--;
    rock((u, v) => { const e = a + u * (b - a), k = Math.floor(e), f = e - k, i = C.at(q.i0 + k), j = C.at(q.i0 + Math.min(q.m, k + 1)), m = (c) => C.between[i * 2 + c] + (C.between[j * 2 + c] - C.between[i * 2 + c]) * f, lo = m(0) + inset, hi = m(1) - inset, s = (q.i0 + e) * C.step, g = Math.sin(Math.PI * v), edge = Math.min(1, Math.min(u, 1 - u) * 9), w = lo + (hi - lo) * v + rough(s * 0.05, v * 4) * 1.2 * g; C.place(s, w, o); return [o.x, C.stillAt(s, w) - 1 + (1 + high(s, v)) * Math.min(1, g * 1.9) * Math.sqrt(edge), o.z]; }, Math.round((b - a) * 1.5), 16, hue, 'ridge', { receiveShadow: true }); yield; } }, 0.4);
  /** what one could run into: stones of the map's own colour */
  const stones = (colour, tall = 1.25, glow = null) => P.add(function* () { const g = new THREE.IcosahedronGeometry(1, 4), a = g.attributes.position, v = new THREE.Vector3(), n3 = (x, y, z) => Math.sin(x * 2.3 + 1.1) * Math.sin(y * 2.9 - 0.7) * Math.sin(z * 2.6 + 2.2) + 0.5 * Math.sin(x * 5.1 - 1) * Math.sin(y * 4.7 + 2) * Math.sin(z * 5.6); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const k = 1 + 0.2 * n3(v.x, v.y, v.z) - 0.1 * Math.abs(Math.sin(v.x * 3.4 + v.z * 2.1)); v.multiplyScalar(k); a.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
    const own = new THREE.MeshLambertMaterial({ color: colour, flatShading: true }); if (glow) own.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uT: U.uT, uAirNoise: AIR.uAirNoise }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uAirNoise; uniform float uT; varying vec3 vP; ${N_GLSL}`).replace('#include <opaque_fragment>', `{ ${glow} }\n#include <opaque_fragment>`); }; const mat = on(own, true), l = C.posts.filter((o) => o.what === 1).map((o, i) => ({ x: o.x, z: o.z, y: C.stillAt(o.i * C.step, o.w) + o.r * 0.3, a: i * 2.1, sx: o.r * 1.12, sy: o.r * tall })); if (l.length) yield* plant([[g, mat]], l, { cast: true, own: true, name: 'stones' }); }, 0.3);
  /** the great meadows' firs as they stand out there, each a picture of the very tree (leaFirs.js). keep(x, z): is there one wanted */
  const firs = (keep = () => true, FAR = 1500, more = null) => P.add(function* () {
    const own = more ? more() : []; // (and some of our own: [x, y, z, 0..1, how lit])
    const [[trunk, bark], [leaves, needles]] = TYPES.spire, picture = createFirPicture(renderer, [[trunk, bark.map, false], [leaves, needles.map, true]], 0.5), none = new THREE.DataTexture(new Uint8Array(16 * 16 * 4), 16, 16), at = LAND.at; none.needsUpdate = true; trash.push(none, picture);
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.3, alphaToCoverage: true }); mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tReady: { value: none }, uTime: U.uT, uRim: rimLight, uSnowfall: ATMOS.snow, uFirLook: { value: picture.look }, uFirFace: { value: picture.face }, uWhole: P.whole }); firPatch(sh, LEAF_LIGHT); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWhole;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (uWhole > .5) gl_FragColor.a = 1.;').replace(`vec2(${FW.toFixed(4)}, ${FH.toFixed(4)})`, `vec2(${(FW / 2).toFixed(4)}, ${(FH / 2).toFixed(4)})`); }; mat.customProgramCacheKey = () => 'racer-firs'; on(mat, true);
    const pos = [], ix = [], nor = []; for (let i = 0; i <= 4; i++) for (const x of [-1, 1]) { pos.push(x, i / 4, 0); nor.push(0, 1, 0); } for (let i = 0; i < 4; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const [x0, z0, x1, z1] = lay.box, TILE = 512, b = TINT.spire;
    for (let tz = Math.floor((z0 - FAR) / TILE); tz * TILE < z1 + FAR; tz++) for (let tx = Math.floor((x0 - FAR) / TILE); tx * TILE < x1 + FAR; tx++) {
      const l = []; yield* firsBy(at.x + tx * TILE, at.z + tz * TILE, at.x + (tx + 1) * TILE, at.z + (tz + 1) * TILE, l); const list = [];
      for (const [wx, wz, rr] of l) { const x = wx - at.x, z = wz - at.z; if (Math.max(x0 - x, x - x1, z0 - z, z - z1) > FAR || !keep(x, z)) continue; const w = lay.way(x, z, W); if (w && w.d < 9) continue; const o = lay.lay(x, z); if (!o.s || o.s.lea <= 0.3) continue; list.push([x, firFoot(wx, wz, o.h), z, rr, lay.sunAt(x, z)]); if ((list.length & 63) === 63) yield; }
      for (const o of own) if (Math.floor(o[0] / TILE) === tx && Math.floor(o[2] / TILE) === tz) list.push(o);
      if (!list.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); g.setAttribute('aPart', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2));
      const m = new THREE.InstancedMesh(g, mat, list.length); list.forEach(([x, y, z, rr, lit], i) => { const sc = (0.75 + rr * 0.6) * SPIRE.size, w = sc * treeGirth(rr, 'spire'), v = (0.82 + rr * 0.36) * (0.5 + 0.5 * lit), h = ((rr * 13.37) % 1) - 0.5; treeTurn(q, rr, ...palmLean('spire', rr, 0, 0, null)); m.setMatrixAt(i, M4.compose(p.set(x, y, z), q, s.set(w, sc * treeStretch(rr, 'spire'), w))); m.setColorAt(i, col.setRGB(b[0] * v * (1 + 0.16 * h), b[1] * (0.9 + rr * 0.2) * (0.5 + 0.5 * lit), b[2] * v * (1 - 0.22 * h))); });
      m.computeBoundingSphere(); m.boundingSphere.radius += 30; m.matrixAutoUpdate = false; m.renderOrder = 1; m.name = 'firs'; scene.add(m); yield;
    }
    picture.paint();
  }, 3);

  /* ---------- while one races ---------- */
  const where = {}; const wash = U.uMe.value; P.whole = { value: 0 };
  /** race: whose craft lay the grass flat and draw wakes on the water (to be told once all that is drawn of it is there) */
  P.race = (r) => { me = r.you; all = r.all; if (P.raced) P.raced(r); };
  P.tick = (dt, now, cam) => {
    if (heave) uT.value = heave.now; const c = me ? C.locate(cam.position.x, cam.position.z, me.i, where) : null; if (sward && c) sward.at(c.s, c.w);
    if (me) { U.uFast.value += (Math.max(0, Math.min(1, (me.v - 60) / 110)) - U.uFast.value) * Math.min(1, dt * 3); wash.set(me.x, me.z, Math.max(0, 1 - Math.max(0, me.up - 1.5) / 5) * Math.min(1, me.v / 60), 0); }
    for (const f of far) if (f.see < 1e8) { const b = f.m.boundingSphere, d = Math.hypot(b.center.x - cam.position.x, b.center.z - cam.position.z) - b.radius; f.m.visible = d < f.see; } if (P.sea) P.sea.tell(all, me, cam); if (P.ticked) P.ticked(dt, now, cam, all, me);
  };
  const gone = P.dispose; P.dispose = () => { if (sward) sward.dispose(); for (const t of trash) t.dispose?.(); for (const f of far) f.m.dispose(); gone(); };
  return Object.assign(P, { rock, fins, between, onto, ridges, C, sun, uSw: uT, on, put, plant, stones, firs, hide, trash, lay: () => lay, sward: () => sward, AIR });
}
/** a roughness, −1.7 … 1.7, the same every time */
export const rough = (x, y) => Math.sin(x * 1.7 + 0.4) * Math.sin(y * 2.1 + 1.3) + 0.5 * Math.sin(x * 4.3 - y * 1.9 + 2) + 0.25 * Math.sin(x * 9.1 + y * 7.3);
/** numbers that are always the same: seeded(7)() → 0..1 */
export const seeded = (sd) => () => (sd = (sd * 16807) % 2147483647) / 2147483647;
