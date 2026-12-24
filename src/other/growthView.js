// The groves and the crystal beds (growth.js), brought to the screen: herds of each shape in its three finenesses, told
// afresh as one moves where each of them stands (as rocks.js does with the rock); the little shining plants about one's
// feet; the lights that drift in a grove; and the carpet of moss under it (ground.js reads OU.uGrove).
import * as THREE from 'three';
import { OU } from './ground.js';
import { SHEETS, bakeSheet } from './stand.js';
import { grovesNear, giantsOf, growingIn, bedsNear, crystalsOf, tuftsIn, TUFT_CELL, CAPS, CLUSTERS } from './growth.js';
import { islesNear, isleThings, isleTufts } from './drift.js';
import { shroomShape, shroomMaterial, tuftShape, tuftMaterial, motes } from './mushrooms.js';
import { clusterShape, crystalMaterial } from './crystals.js';
import { LIGHT } from './land.js';
import { QUALITY } from '../quality.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, low = QUALITY === 'low';
const FAR = touch ? 5600 : 7600, WHOLE = touch ? 1500 : 2200; // m: the great ones are seen from; all of a grove, the beds
const TUFT_R = low ? 40 : touch ? 60 : 92, TUFTS = low ? 320 : touch ? 900 : 1900;

/** what one walks into and stands on (stand.js): a mushroom with its underside, so one walks and flies beneath its cap */
export function growthSheets() { for (let v = 0; v < CAPS; v++) sheetOf('shroom', v, shroomShape(v, 2)); for (let v = 0; v < CLUSTERS; v++) sheetOf('crystal', v, clusterShape(v, 1)); }
function sheetOf(kind, v, g) { SHEETS[kind][v] = bakeSheet(g.attributes.position.array, g.index ? g.index.array : null, kind === 'shroom' ? 110 : 40, kind === 'shroom', -1); }

export function createGrowth(scene, sky) {
  const group = new THREE.Group(); group.name = 'other-growth'; scene.add(group);
  const flesh = shroomMaterial(sky), stone = crystalMaterial(sky, `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`), caps = [], gems = [], all = [];
  function herd(geo, mat, max, near) {
    const g = geo.clone(), at = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); g.setAttribute(k, a); return a; }, foot = at('aFoot', 1), lit = at('aLit', 1), kin = at('aI', 4);
    const m = new THREE.InstancedMesh(g, mat, max); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = near; m.receiveShadow = near; group.add(m); const h = { m, foot, lit, kin, n: 0, max }; all.push(h); return h;
  }
  const jobs = []; let done = false;
  for (let v = 0; v < CAPS; v++) { caps[v] = []; for (const f of [0, 1, 2]) jobs.push(() => { const g = shroomShape(v, f); caps[v][f] = herd(g, flesh, [260, 90, touch ? 22 : 34][f], f === 2); if (f === 2) sheetOf('shroom', v, g); g.dispose(); }); }
  for (let v = 0; v < CLUSTERS; v++) { gems[v] = []; for (const f of [0, 1]) jobs.push(() => { const g = clusterShape(v, f); gems[v][f] = herd(g, stone, [190, 60][f], f === 1); if (f === 1) sheetOf('crystal', v, g); g.dispose(); }); }
  const tufts = [], tuftMat = tuftMaterial(OU);
  for (const v of [0, 1]) jobs.push(() => { const s = tuftShape(v), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', s.attributes.position); g.setAttribute('aT', s.attributes.aT); g.setIndex(s.index); const max = Math.round(TUFTS * (v ? 0.45 : 0.65)), put = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), how = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); g.setAttribute('aPut', put); g.setAttribute('aHow', how); g.instanceCount = 0; const m = new THREE.Mesh(g, tuftMat); m.frustumCulled = false; m.visible = false; group.add(m); tufts[v] = { m, g, put, how, max, n: 0 }; });
  const air = motes(OU, low ? 60 : touch ? 130 : 240); air.visible = false; group.add(air);
  function make(ms = 6) { const t0 = performance.now(); while (jobs.length) { jobs.shift()(); if (performance.now() - t0 > ms) break; } return (done = !jobs.length); }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), gs = [], bs = [], is = [];
  function put(h, x, y, z, sx, sy, yaw, foot, lit, a, b, c) { if (h.n >= h.max) return false; M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(sx, sy, sx)); h.m.setMatrixAt(h.n, M); h.foot.array[h.n] = foot; h.lit.array[h.n] = lit; h.kin.array.set([a, b, c, 0], h.n * 4); h.n++; return true; }
  const fine = touch ? 2.6 : 4, some = touch ? 11 : 17; // (by how large it looks: so many times its own height off)
  function set(q, x, z) {
    const d = Math.hypot(q.x - x, q.z - z);
    if (q.kind === 'shroom') { if (d > q.h * 75 + 120) return; let f = d < q.h * fine + 3 + Math.min(13, q.h * 0.4) ? 2 : d < q.h * some + 40 ? 1 : 0; const l = caps[q.v]; while (!put(l[f], q.x, q.y, q.z, q.w, q.h, q.yaw, q.y + q.h * 0.012, -1e3, q.tint, q.ph, q.h) && f > 0) f--; }
    else { if (d > q.s * 190 + 90) return; let f = d < q.s * 16 + 18 ? 1 : 0; const l = gems[q.v]; while (!put(l[f], q.x, q.y, q.z, q.s, q.s, q.yaw, q.y + q.s * 0.05, q.lit === undefined ? -1e3 : q.lit, q.tint, q.ph, q.s) && f > 0) f--; }
  }
  function place(x, z) {
    for (const h of all) h.n = 0;
    grovesNear(x, z, FAR, gs); gs.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); // (the nearest first: should there ever be too many, it is the furthest that go)
    for (let i = 0; i < 4; i++) { const g = gs[i], u = OU.uGrove.value[i]; if (g && Math.hypot(g.x - x, g.z - z) < g.r + 1600) u.set(g.x, g.z, g.r, 1); else u.set(0, 0, 0, 0); }
    for (const g of gs) { const d = Math.hypot(g.x - x, g.z - z) - g.r; for (const q of d < WHOLE ? growingIn(g) : giantsOf(g)) set(q, x, z); }
    bedsNear(x, z, WHOLE, bs); bs.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); for (const b of bs) for (const q of crystalsOf(b)) set(q, x, z);
    for (const q of islesNear(x, z, WHOLE * 1.6, is)) for (const p of isleThings(q)) set(p, x, z);
    for (const h of all) { h.m.count = h.n; h.m.visible = h.n > 0; if (!h.n) continue; for (const a of [h.m.instanceMatrix, h.foot, h.lit, h.kin]) { a.clearUpdateRanges(); a.addUpdateRange(0, h.n * a.itemSize); a.needsUpdate = true; } }
  }
  function sow(x, z) {
    for (const t of tufts) t.n = 0; const c = TUFT_CELL, i0 = Math.floor((x - TUFT_R) / c), i1 = Math.floor((x + TUFT_R) / c), j0 = Math.floor((z - TUFT_R) / c), j1 = Math.floor((z + TUFT_R) / c);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const q of tuftsIn(i, j)) sown(q, x, z);
    for (const q of islesNear(x, z, TUFT_R, is)) for (const p of isleTufts(q)) sown(p, x, z);
    for (const t of tufts) { t.g.instanceCount = t.n; t.m.visible = t.n > 0; if (t.n) for (const a of [t.put, t.how]) { a.clearUpdateRanges(); a.addUpdateRange(0, t.n * a.itemSize); a.needsUpdate = true; } }
  }
  function sown(q, x, z) { const far = TUFT_R * (0.55 + 0.45 * Math.min(1, q.s)); if (Math.hypot(q.x - x, q.z - z) > far + 14) return; const t = tufts[q.v]; if (t.n >= t.max) return; t.put.array.set([q.x, q.y, q.z, q.s], t.n * 4); t.how.array.set([q.yaw, q.tint, far], t.n * 3); t.n++; }
  let ax = 1e9, az = 1e9, bx = 1e9, bz = 1e9;
  return {
    group, make, caps, gems, tufts,
    /** fast: gone by in a blur */
    update(x, z, px = 900, fast = false, rush = 0) {
      if (!done && !make()) return;
      if (Math.hypot(x - ax, z - az) > (fast ? 500 : 14 + 60 * rush)) { ax = x; az = z; place(x, z); }
      if (!fast && rush < 0.5 && Math.hypot(x - bx, z - bz) > 12) { bx = x; bz = z; sow(x, z); }
      const g = OU.uGrove.value[0]; air.visible = !fast && g.z > 0 && Math.hypot(g.x - x, g.y - z) < g.z + 40; air.material.uniforms.uPx.value = px;
    },
    dispose() { for (const h of all) h.m.geometry.dispose(); for (const t of tufts) t.g.dispose(); air.geometry.dispose(); air.material.dispose(); tuftMat.dispose(); flesh.dispose(); stone.dispose(); scene.remove(group); },
  };
}
