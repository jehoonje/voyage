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
import { createFirPicture } from './firPicture.js';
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
    const n = put.length / 4; if (!n) return null;
    const m = new THREE.InstancedMesh(shape, mat, n);
    for (let k = 0; k < n; k++) { // (chunks.js _vegetation sets the real one out by the same sums)
      if ((k & 63) === 63) yield;
      const rr = put[k * 4 + 3], sc = (0.75 + rr * 0.6) * SPIRE.size, w = sc * treeGirth(rr, 'spire'), v = 0.82 + rr * 0.36, hue = ((rr * 13.37) % 1) - 0.5, b = TINT.spire;
      o.position.set(put[k * 4], put[k * 4 + 1], put[k * 4 + 2]); treeTurn(o.quaternion, rr, ...palmLean('spire', rr, 0, 0, null)); o.scale.set(w, sc * treeStretch(rr, 'spire'), w); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, c.setRGB(b[0] * v * (1 + 0.16 * hue), b[1] * (0.9 + rr * 0.2), b[2] * v * (1 - 0.22 * hue)));
    }
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + TILE / 2, (lo + hi) / 2 + 20, z0 + TILE / 2), TILE * 0.72 + (hi - lo) / 2 + 10);
    m.receiveShadow = true; m.name = 'lea-firs'; m.matrixAutoUpdate = false; m.renderOrder = 1; return m; // (after all that stands before them: what is hidden costs nothing)
  }
  /* a wood stands many trees deep, and only the first of them are seen: so the nearest are drawn first, and what lies behind them is
     passed over. Set in order again as one goes, a tile at a time */
  const OLD = new Float32Array(16 * 4096), HUE = new Float32Array(3 * 4096);
  function order(m, x, z) {
    const n = m.count, a = m.instanceMatrix.array, b = m.instanceColor.array; if (n < 24 || n > 4096) return;
    const by = Array.from({ length: n }, (_, k) => k), d = by.map((k) => (a[k * 16 + 12] - x) ** 2 + (a[k * 16 + 14] - z) ** 2); by.sort((p, q) => d[p] - d[q]);
    OLD.set(a); HUE.set(b); by.forEach((k, i) => { for (let q = 0; q < 16; q++) a[i * 16 + q] = OLD[k * 16 + q]; for (let q = 0; q < 3; q++) b[i * 3 + q] = HUE[k * 3 + q]; });
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
  const away = (T) => { if (T.m) { scene.remove(T.m); T.m.dispose(); } };
  return {
    material: mat, shape, tiles, picture,
    /** near: 0..1 in the meadows (or about to be); all: every tile now (behind the travel screen) */
    update(px, pz, near, all = false, ms = 0.7) {
      if (near <= 0) { if (on) { on = false; job = null; for (const T of tiles.values()) away(T); tiles.clear(); } return; }
      on = true; picture.paint();
      const ci = Math.floor(px / TILE), cj = Math.floor(pz / TILE), r = Math.ceil(REACH / TILE), t0 = performance.now();
      let sorted = false; // (one a frame)
      for (const [key, T] of tiles) {
        const d = Math.hypot(T.x - px, T.z - pz); if (d > REACH + TILE * 1.6) { away(T); tiles.delete(key); continue; }
        if (T.m) T.m.visible = d < REACH + TILE * 0.7;
        if (T.m && !sorted && Math.hypot(px - T.sx, pz - T.sz) > Math.max(12, d * 0.12)) { T.sx = px; T.sz = pz; order(T.m, px, pz); sorted = !all; }
      }
      do {
        if (!job) {
          let bd = 1e9;
          for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
            const x = (i + 0.5) * TILE, z = (j + 0.5) * TILE, d = Math.hypot(x - px, z - pz); if (d > REACH + TILE * 0.7 || d >= bd || tiles.has(i + ',' + j)) continue;
            bd = d; job = { key: i + ',' + j, x, z, it: null, i, j };
          }
          if (!job) break; job.it = tile(job.i, job.j);
        }
        const q = job.it.next(); if (q.done) { tiles.set(job.key, { x: job.x, z: job.z, m: q.value, sx: 1e9, sz: 1e9 }); if (q.value) scene.add(q.value); job = null; }
      } while (all || performance.now() - t0 < ms);
    },
  };
}
