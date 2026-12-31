// The great meadows' firs too far off for the chunks to have them (멀리 선 전나무): the same trees at the same places, each its own size,
// girth, turn and green (chunks.js 'spire'), cut to the same spire (treeModels.js SPIRE) out of a few skirts of solid triangles,
// nothing see-through; past some 340 m of fewer still. Where the real ground stands they step back for the real ones.
import * as THREE from 'three';
import { firsIn } from './greatMeadows.js';
import { sample } from './world.js';
import { SPIRE } from './treeModels.js';
import { TINT } from './vegetation.js';
import { treeGirth, treeStretch } from './forestry.js';
import { beaconClear, CLEAR } from './beacons.js';
import { CHUNK } from './reach.js';

const TILE = 256, REACH = 1120, NEAR = 340, STEP = 20; // m
const FIR = [0.07, 0.155, 0.075]; // (what the near firs' sprays come to from here)

/** a spire of n skirts, each m points round, ragged at its hem (the lowest reaching a little into the ground: far off that lies lower than it is, farland.js) */
export function spireShape(n, m, seed = 5) {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, pos = [], nor = [], col = [], ix = [];
  const at = (a, r, y, ny, k) => { const l = Math.hypot(1, ny); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nor.push(Math.cos(a) / l, ny / l, Math.sin(a) / l); col.push(FIR[0] * k, FIR[1] * k, FIR[2] * k); return pos.length / 3 - 1; };
  const H = SPIRE.top + 0.2 - SPIRE.foot;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = Math.min(1, (i + 1.55) / n), last = i === n - 1, y0 = SPIRE.foot + H * t0, y1 = last ? SPIRE.top + 0.2 : SPIRE.foot + H * t1, r0 = SPIRE.wide(t0 + 0.02), r1 = last ? 0 : SPIRE.wide(t1) * 0.62, turn = i * 2.4, lit = 0.86 + 0.34 * t0, low = [], high = [];
    for (let k = 0; k < m; k++) { const a = turn + (k / m) * 6.2832; low.push(at(a, r0 * (0.94 + rnd() * 0.26), y0 - (i ? rnd() * 0.3 : 1.3), 0.34, lit * (0.9 + 0.3 * rnd()))); if (!last) high.push(at(a, r1, y1, 0.5, lit * 0.5)); }
    const tip = last ? at(0, 0, y1, 1, 1.15) : 0;
    for (let k = 0; k < m; k++) { const j = (k + 1) % m; if (last) ix.push(low[k], tip, low[j]); else ix.push(low[k], high[k], low[j], low[j], high[k], high[j]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g;
}

export function createLeaFirs(scene, tReady) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tReady = tReady;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tReady;').replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec2 at = instanceMatrix[3].xz; ivec2 ch = ivec2(floor(at / ${CHUNK}.)); // (the real one stands: farland.js, the same table)
    if (texelFetch(tReady, ch & 15, 0).r > .5 && all(lessThan(abs(at - cameraPosition.xz), vec2(${CHUNK * 7}.)))) transformed = vec3(0., -400., 0.); }`);
  };
  mat.customProgramCacheKey = () => 'lea-firs';
  const made = [[spireShape(6, 7), 420], [spireShape(3, 5, 9), 2200]].map(([g, max]) => { const m = new THREE.InstancedMesh(g, mat, max); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.name = 'lea-firs'; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; });
  const tiles = new Map(), o = new THREE.Object3D(), c = new THREE.Color(); let lx = 1e9, lz = 1e9, dirty = false, on = false;
  /** a tile's firs: x, y, z, its number, each */
  function tile(i, j) {
    const l = firsIn(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE), out = [];
    for (const [x, z, rr] of l) { const s = sample(x, z); if (s.lea <= 0.3 || beaconClear(x, z) < CLEAR) continue; out.push(x, s.h - 0.15, z, rr); }
    return new Float64Array(out);
  }
  function lay(px, pz) {
    const n = [0, 0], R2 = REACH * REACH;
    for (const [key, T] of tiles) {
      if (Math.hypot(T.x - px, T.z - pz) > REACH + TILE * 1.6) { tiles.delete(key); continue; }
      const L = T.l;
      for (let q = 0; q < L.length; q += 4) {
        const dx = L[q] - px, dz = L[q + 2] - pz, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
        const k = d2 < NEAR * NEAR && n[0] < made[0].instanceMatrix.count ? 0 : 1, m = made[k]; if (n[k] >= m.instanceMatrix.count) continue;
        const rr = L[q + 3], sc = (0.75 + rr * 0.6) * SPIRE.size, w = sc * treeGirth(rr, 'spire'), v = 0.82 + rr * 0.36, hue = ((rr * 13.37) % 1) - 0.5, b = TINT.pine;
        o.position.set(L[q], L[q + 1], L[q + 2]); o.rotation.set(0, rr * 6.283, 0); o.scale.set(w, sc * treeStretch(rr, 'spire'), w); o.updateMatrix(); m.setMatrixAt(n[k], o.matrix);
        m.setColorAt(n[k]++, c.setRGB(b[0] * v * (1 + 0.16 * hue), b[1] * (0.9 + rr * 0.2), b[2] * v * (1 - 0.22 * hue)));
      }
    }
    made.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * a.itemSize); a.needsUpdate = true; } });
  }
  return {
    made, tiles,
    /** near: 0..1 in the meadows (or about to be); all: every tile now (behind the travel screen) */
    update(px, pz, near, all = false) {
      if (near <= 0) { if (on) { on = false; tiles.clear(); for (const m of made) { m.count = 0; m.visible = false; } lx = 1e9; } return; }
      on = true;
      const ci = Math.floor(px / TILE), cj = Math.floor(pz / TILE), r = Math.ceil(REACH / TILE);
      let best = null, bd = 1e9;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        const x = (i + 0.5) * TILE, z = (j + 0.5) * TILE, d = Math.hypot(x - px, z - pz); if (d > REACH + TILE * 0.7 || tiles.has(i + ',' + j)) continue;
        if (all) { tiles.set(i + ',' + j, { x, z, l: tile(i, j) }); dirty = true; } else if (d < bd) { bd = d; best = [i, j, x, z]; }
      }
      if (best) { tiles.set(best[0] + ',' + best[1], { x: best[2], z: best[3], l: tile(best[0], best[1]) }); dirty = true; } // (one a frame)
      if ((dirty && !best) || Math.hypot(px - lx, pz - lz) > STEP) { dirty = !!best; lx = px; lz = pz; lay(px, pz); }
    },
  };
}
