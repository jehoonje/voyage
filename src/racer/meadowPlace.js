// MIRROR MEADOW as it is seen (초원과 소금사막): a great meadow on a clear morning, and the salt flat with the sky lying in it. What it is made of is the home
// world's: its land (meadowLand.js), its grass and wind (sward.js), its firs (leaFirs.js' pictures), its stone.
import * as THREE from 'three';
import { createPlace } from './place.js';
import { createLay } from './placeLand.js';
import { groundMaterial, createSward } from './sward.js';
import { createSaltMirror, lightOnly } from './saltMirror.js';
import * as LAND from './meadowLand.js';
import { MEADOW, FLAT, lie } from './meadowLand.js';
import { firsBy, firFoot } from '../greatMeadows.js';
import { SPIRE } from '../treeModels.js';
import { TINT, LEAF_LIGHT, TYPES } from '../vegetation.js';
import { treeGirth, treeStretch, treeTurn } from '../forestry.js';
import { palmLean } from '../chunks.js';
import { rimLight } from '../wind.js';
import { ATMOS } from '../atmos.js';
import { createFirPicture, FW, FH } from '../firPicture.js';
import { firPatch } from '../firGlsl.js';
import { ease } from './way.js';

const TIME = 0.265, FIRS = 1500; // (the hour; m from the way: no fir further off)

export function createMeadowPlace({ renderer, C, Q }) {
  const P = createPlace({ renderer, time: TIME, cover: 0.42, sky(x, z, o) { const d = Math.hypot(x - FLAT.x, z - FLAT.z), k = ease(FLAT.r - 120, FLAT.r + 420, d); o.meadow = 0.3 + 0.7 * k; o.near = 200; o.far = 2300; o.clear = 1500; o.end = 1900; } });
  const { scene, env, U } = P, trash = [], more = Q.shadowMap >= 2048 ? 1.3 : Q.light ? 1 : 0.5; const uWhole = { value: 0 }; let lay = null, sward = null, mirror = null, hide = [];
  P.env.follow(TIME); P.env.setMeadow(1); P.env.update(0, performance.now(), 0, 0, 0, null, {}, P.wx); const sun = env.skyUniforms.uDir.value.clone();

  P.add(function* () { lay = createLay(C, LAND, { sun }); yield* lay.shine(); }, 2);
  P.add(function* () { const out = [], mat = groundMaterial({ at: MEADOW, U }); yield* lay.squares(out); for (const g of out) { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.name = 'land'; scene.add(m); } }, 7);
  P.add(function* () {
    const out = { parts: [], tex: null }, mat = groundMaterial({ way: true, at: MEADOW, U }); yield* lay.band(out, (s, c) => c.set(C.sectors[C.sectorAt(s)].tint)); for (const g of out.parts) { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.name = 'way'; scene.add(m); }
    sward = createSward(C, out.tex, { at: MEADOW, U, more }); scene.add(sward.group); for (const t of Object.values(out.tex)) trash.push(t); hide.push(sward.group);
  }, 1);
  P.add(function* () { mirror = createSaltMirror({ renderer, env, lie, at: FLAT, U }); scene.add(mirror.mesh); hide.push(env.water, ...scene.children.filter((o) => o.name === 'sky' || o.isPoints)); yield; }, 1);
  /* the firs, each a picture of the very tree (leaFirs.js) */
  P.add(function* () {
    const [[trunk, bark], [leaves, needles]] = TYPES.spire, picture = createFirPicture(renderer, [[trunk, bark.map, false], [leaves, needles.map, true]], 0.5), none = new THREE.DataTexture(new Uint8Array(16 * 16 * 4), 16, 16); none.needsUpdate = true; trash.push(none, picture);
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.3, alphaToCoverage: true }); mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tReady: { value: none }, uTime: U.uT, uRim: rimLight, uSnowfall: ATMOS.snow, uFirLook: { value: picture.look }, uFirFace: { value: picture.face }, uWhole }); firPatch(sh, LEAF_LIGHT); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWhole;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (uWhole > .5) gl_FragColor.a = 1.;'); sh.fragmentShader = sh.fragmentShader.replace(`vec2(${FW.toFixed(4)}, ${FH.toFixed(4)})`, `vec2(${(FW / 2).toFixed(4)}, ${(FH / 2).toFixed(4)})`); }; mat.customProgramCacheKey = () => 'racer-firs';
    const pos = [], ix = [], nor = []; for (let i = 0; i <= 4; i++) for (const x of [-1, 1]) { pos.push(x, i / 4, 0); nor.push(0, 1, 0); } for (let i = 0; i < 4; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const [x0, z0, x1, z1] = lay.box, TILE = 512, M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), b = TINT.spire, W = {};
    for (let tz = Math.floor((z0 - FIRS) / TILE); tz * TILE < z1 + FIRS; tz++) for (let tx = Math.floor((x0 - FIRS) / TILE); tx * TILE < x1 + FIRS; tx++) {
      const l = []; yield* firsBy(MEADOW.x + tx * TILE, MEADOW.z + tz * TILE, MEADOW.x + (tx + 1) * TILE, MEADOW.z + (tz + 1) * TILE, l); const put = [];
      for (const [wx, wz, rr] of l) { const x = wx - MEADOW.x, z = wz - MEADOW.z; if (Math.max(x0 - x, x - x1, z0 - z, z - z1) > FIRS || LAND.meadowAt(x, z) < 0.98) continue; const w = lay.way(x, z, W); if (w && w.d < 9) continue; const o = lay.lay(x, z); if (!o.s || o.s.lea <= 0.3) continue; put.push([x, firFoot(wx, wz, o.h), z, rr, lay.sunAt(x, z)]); if ((put.length & 63) === 63) yield; }
      if (!put.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); g.setAttribute('aPart', new THREE.InstancedBufferAttribute(new Float32Array(put.length * 2), 2));
      const m = new THREE.InstancedMesh(g, mat, put.length); put.forEach(([x, y, z, rr, lit], i) => { const sc = (0.75 + rr * 0.6) * SPIRE.size, w = sc * treeGirth(rr, 'spire'), v = (0.82 + rr * 0.36) * (0.5 + 0.5 * lit), hue = ((rr * 13.37) % 1) - 0.5; treeTurn(q, rr, ...palmLean('spire', rr, 0, 0, null)); m.setMatrixAt(i, M4.compose(p.set(x, y, z), q, s.set(w, sc * treeStretch(rr, 'spire'), w))); m.setColorAt(i, c.setRGB(b[0] * v * (1 + 0.16 * hue), b[1] * (0.9 + rr * 0.2) * (0.5 + 0.5 * lit), b[2] * v * (1 - 0.22 * hue))); });
      m.computeBoundingSphere(); m.boundingSphere.radius += 30; m.matrixAutoUpdate = false; m.renderOrder = 1; m.name = 'firs'; scene.add(m); yield;
    }
    picture.paint();
  }, 3);
  /* the few stones by the way */
  P.add(function* () {
    const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), list = C.posts; for (const [geo, mat] of TYPES.rock) { const g = geo.clone(); g.computeBoundingBox(); const b = g.boundingBox, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2; g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1)); const m = new THREE.InstancedMesh(g, mat, list.length); list.forEach((o, i) => { const k = (o.r * 1.2) / w; m.setMatrixAt(i, M4.compose(new THREE.Vector3(o.x, C.groundAt(o.i * C.step, o.w) - o.r * 0.35, o.z), q.setFromAxisAngle(up, i * 2.1), new THREE.Vector3(k, k * 1.4, k))); m.setColorAt(i, new THREE.Color(1, 1, 1)); }); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = 'stones'; mat.userData.shared = true; scene.add(m); } yield;
  }, 0.2);

  const Qn = {}; let me = null, all = []; const wash = U.uMe.value;
  /** race: whose craft lay the grass flat and draw wakes on the water (to be told once all that is drawn of it is there) */
  P.race = (r) => { me = r.you; all = r.all; lightOnly(scene); };
  P.tick = (dt, now, cam) => {
    void now; const q = me ? C.locate(cam.position.x, cam.position.z, me.i, Qn) : null; if (sward && q) { sward.at(q.s, q.w); } if (me) { U.uFast.value += (Math.max(0, Math.min(1, (me.v - 60) / 110)) - U.uFast.value) * Math.min(1, dt * 3); wash.set(me.x, me.z, Math.max(0, 1 - Math.max(0, me.up - 1.5) / 5) * Math.min(1, me.v / 60), 0); }
    if (mirror) { let n = 0; for (const c of all) { if (n >= 4) break; if (c !== me && Math.hypot(c.x - cam.position.x, c.z - cam.position.z) > 160) continue; const l = Math.hypot(c.vx, c.vz) || 1; mirror.wake[n].set(c.x, c.z, c.vx / l, c.vz / l); mirror.wakeK[n].x = c.wreck > 0 || l < 8 ? 0 : Math.max(0, 1 - Math.max(0, c.up - 2) / 4) * Math.min(1, l / 70); n++; } for (; n < 4; n++) mirror.wakeK[n].x = 0; }
  };
  P.before = (cam) => { if (!mirror) return; if (!mirror.near(cam)) { mirror.off(); return; } uWhole.value = 1; mirror.take(scene, cam, hide, P.air); uWhole.value = 0; }; // (uWhole: in the water's picture there are no edges to be softened: a fir is there or it is not)
  const gone = P.dispose; P.dispose = () => { if (sward) sward.dispose(); if (mirror) mirror.dispose(); for (const t of trash) t.dispose?.(); gone(); }; P.sward = () => sward; P.mirror = () => mirror; P.leave(); return P;
}
