// The great meadows' firs past where the chunks' own trees are drawn (멀리 선 전나무): the same trees at the same places, each its own
// size, girth, turn, lean and green (chunks.js 'spire'), each a picture of that very tree from the side one sees it from
// (firPicture.js, firGlsl.js), lit where it stands as the real one is. Over some twenty metres the two stand in one another, the one whole before
// the other goes (reach.js FIR_MELT, vegetation.js), so that nothing is seen to change as one walks up.
import * as THREE from 'three';
import { firsBy, firFoot, greatMeadowAt, makeLea } from './greatMeadows.js';
import { sample } from './world.js';
import { SPIRE } from './treeModels.js';
import { TINT, LEAF_LIGHT, TYPES } from './vegetation.js';
import { treeGirth, treeStretch, treeTurn } from './forestry.js';
import { palmLean } from './chunks.js';
import { beaconClear, CLEAR } from './beacons.js';
import { windTime, rimLight } from './wind.js';
import { ATMOS } from './atmos.js';
import { createFirPicture, LOW, HIGH } from './firPicture.js';
import { throng } from './throng.js';
import { firPatch } from './firGlsl.js';

const TILE = 256, REACH = 1120; // m

/** what a picture hangs on: a strip as wide as the tree is at each height, bent by the wind as the tree is */
function strip() {
  const pos = [], nor = [], ix = [], N = 4;
  for (let i = 0; i <= N; i++) for (const x of [-1, 1]) { pos.push(x, i / N, 0); nor.push(0, 1, 0); }
  for (let i = 0; i < N; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g;
}

export function createLeaFirs(scene, tReady, renderer) {
  const [[trunk, bark], [leaves, needles]] = TYPES.spire, picture = createFirPicture(renderer, [[trunk, bark.map, false], [leaves, needles.map, true]]);
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.3, alphaToCoverage: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tReady, uTime: windTime, uRim: rimLight, uSnowfall: ATMOS.snow, uFirLook: { value: picture.look }, uFirFace: { value: picture.face } });
    firPatch(sh, LEAF_LIGHT);
  };
  mat.customProgramCacheKey = () => 'lea-firs';
  const shape = strip(), tiles = new Map(), o = new THREE.Object3D(), c = new THREE.Color(); let on = false, job = null;
  /** a tile's firs, a little at a time: one mesh that stays as it is */
  function* tile(i, j) {
    const x0 = i * TILE, z0 = j * TILE, l = [], M = makeLea();
    yield* firsBy(x0, z0, x0 + TILE, z0 + TILE, l);
    const put = []; let q = 0, lo = 1e9, hi = -1e9;
    for (const [x, z, rr] of l) {
      if ((++q & 15) === 0) yield;
      greatMeadowAt(x, z, 0, M); let h = M.h; if (M.k < 1) { const s = sample(x, z); if (s.lea <= 0.3) continue; h = s.h; }
      if (beaconClear(x, z) < CLEAR) continue;
      put.push(x, firFoot(x, z, h), z, rr); lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    const n = put.length / 4, size = new Float32Array(n * 5); if (!n) return null;
    const m = new THREE.InstancedMesh(shape, mat, n);
    for (let k = 0; k < n; k++) { // (chunks.js _vegetation sets the real one out by the same sums)
      if ((k & 63) === 63) yield;
      const rr = put[k * 4 + 3], sc = (0.75 + rr * 0.6) * SPIRE.size, w = sc * treeGirth(rr, 'spire'), v = 0.82 + rr * 0.36, hue = ((rr * 13.37) % 1) - 0.5, b = TINT.spire;
      o.position.set(put[k * 4], put[k * 4 + 1], put[k * 4 + 2]); treeTurn(o.quaternion, rr, ...palmLean('spire', rr, 0, 0, null)); o.scale.set(w, sc * treeStretch(rr, 'spire'), w); o.updateMatrix(); m.setMatrixAt(k, o.matrix); size.set([put[k * 4], put[k * 4 + 1], put[k * 4 + 2], w, sc * treeStretch(rr, 'spire')], k * 5);
      m.setColorAt(k, c.setRGB(b[0] * v * (1 + 0.16 * hue), b[1] * (0.9 + rr * 0.2), b[2] * v * (1 - 0.22 * hue)));
    }
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + TILE / 2, (lo + hi) / 2 + 20, z0 + TILE / 2), TILE * 0.72 + (hi - lo) / 2 + 10);
    m.receiveShadow = true; m.name = 'lea-firs'; m.matrixAutoUpdate = false; m.renderOrder = 1; m.userData.put = size; m.visible = false; return m;
  }
  /* a wood stands many trees deep, and only the first of them are seen (throng.js): so what does show of them, the nearest first, is put together in one
     mesh, and again every step or two. Going too fast for that, or before it is done, they are all drawn, tile by tile */
  const MOST = 16000, STEP = 1.2, shown = new THREE.InstancedMesh(strip(), mat, MOST), part = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2).setUsage(THREE.DynamicDrawUsage), SHAPE = { foot: SPIRE.foot, full: SPIRE.foot + 0.85, top: SPIRE.top + 0.25, wide: 1.65 };
  shown.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3); shown.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shown.instanceColor.setUsage(THREE.DynamicDrawUsage);
  shown.geometry.setAttribute('aPart', part); shown.frustumCulled = false; shown.receiveShadow = true; shown.name = 'lea-firs'; shown.matrixAutoUpdate = false; shown.renderOrder = 1; shown.visible = false; scene.add(shown);
  let sorting = null, sx = 1e9, sy = 0, sz = 1e9, good = false, known = 0, seen = -1, since = 0; // (good: what is shown was worked out from about here)
  const M2 = new Float32Array(MOST * 16), C2 = new Float32Array(MOST * 3), P2 = new Float32Array(MOST * 2);
  function* sort(ex, ey, ez, hills) {
    let n = 0; const L = []; for (const T of tiles.values()) if (T.m && Math.hypot(T.x - ex, T.z - ez) < REACH + TILE * 0.7) { L.push(T); n += T.m.count; }
    const A = new Float32Array(n * 5), own = new Uint16Array(n), at = new Uint16Array(n); let k = 0; for (let q = 0; q < L.length; q++) { A.set(L[q].put, k * 5); for (let i = 0; i < L[q].m.count; i++, k++) { own[k] = q; at[k] = i; } } yield;
    let c = 0; const tall = HIGH - LOW, show = (i, y0, y1) => { if (c >= MOST) { c++; return; } const T = L[own[i]].m, b = at[i], a = T.instanceMatrix.array, h = T.instanceColor.array; for (let q = 0; q < 16; q++) M2[c * 16 + q] = a[b * 16 + q]; for (let q = 0; q < 3; q++) C2[c * 3 + q] = h[b * 3 + q];
      P2[c * 2] = y0 > 0 ? Math.max(0, (y0 - LOW) / tall) : 0; P2[c * 2 + 1] = Math.max(0, 1 - (y1 - LOW) / tall); c++; };
    yield* throng(A, n, ex, ey, ez, REACH + TILE, SHAPE, hills, show);
    return c;
  }
  function pick(eye, hills, all, ms) {
    const gone = Math.hypot(eye.x - sx, eye.z - sz), up = Math.abs(eye.y - sy);
    if (good && (gone > STEP * 4 || up > 1.6)) good = false; // (till it is done anew, all of them)
    since++; const more = known !== tiles.size || (hills && seen !== hills.version); // (more trees, or more of the land, than it was worked out from)
    if (!sorting && (gone > STEP || up > 0.4 || (more && (all || since > 20)))) { known = tiles.size; seen = hills ? hills.version : 0; since = 0; sorting = { it: sort(eye.x, eye.y, eye.z, hills), x: eye.x, y: eye.y, z: eye.z }; }
    if (sorting) {
      const t0 = performance.now(); let q; do q = sorting.it.next(); while (!q.done && (all || performance.now() - t0 < ms));
      if (q.done) { sx = sorting.x; sy = sorting.y; sz = sorting.z; good = false; const c = q.value, w = Math.hypot(eye.x - sorting.x, eye.z - sorting.z); if (c <= MOST && w < STEP * 3) {
        shown.instanceMatrix.array.set(M2.subarray(0, c * 16)); shown.instanceColor.array.set(C2.subarray(0, c * 3)); part.array.set(P2.subarray(0, c * 2)); shown.count = c;
        for (const [b, z] of [[shown.instanceMatrix, 16], [shown.instanceColor, 3], [part, 2]]) { b.clearUpdateRanges(); b.addUpdateRange(0, c * z); b.needsUpdate = true; }
        good = true; } sorting = null; }
    }
    shown.visible = good && shown.count > 0; return good;
  }
  const away = (T) => { if (T.m) { scene.remove(T.m); T.m.dispose(); } };
  return {
    material: mat, shape, tiles, picture, shown, get state() { return { good, sorting: !!sorting, x: sx, z: sz, pieces: shown.count }; },
    /** near: 0..1 in the meadows (or about to be); all: every tile now (behind the travel screen); eye: where one looks from; hills: what these hide (skyline.js) */
    update(px, pz, near, all = false, eye = null, hills = null, ms = 0.7) {
      if (near <= 0) { if (on) { on = false; job = null; for (const T of tiles.values()) away(T); tiles.clear(); shown.visible = good = false; sorting = null; } return; }
      on = true; picture.paint();
      const ci = Math.floor(px / TILE), cj = Math.floor(pz / TILE), r = Math.ceil(REACH / TILE), t0 = performance.now();
      for (const [key, T] of tiles) if (Math.hypot(T.x - px, T.z - pz) > REACH + TILE * 1.6) { away(T); tiles.delete(key); }
      do {
        if (!job) {
          let bd = 1e9;
          for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
            const x = (i + 0.5) * TILE, z = (j + 0.5) * TILE, d = Math.hypot(x - px, z - pz); if (d > REACH + TILE * 0.7 || d >= bd || tiles.has(i + ',' + j)) continue;
            bd = d; job = { key: i + ',' + j, x, z, it: null, i, j };
          }
          if (!job) break; job.it = tile(job.i, job.j);
        }
        const q = job.it.next(); if (q.done) { tiles.set(job.key, { x: job.x, z: job.z, m: q.value, put: q.value && q.value.userData.put }); if (q.value) scene.add(q.value); job = null; }
      } while (all || performance.now() - t0 < ms);
      const few = eye && pick(eye, hills, all, job ? 0.3 : 0.6); for (const T of tiles.values()) if (T.m) T.m.visible = !few && Math.hypot(T.x - px, T.z - pz) < REACH + TILE * 0.7;
    },
  };
}
