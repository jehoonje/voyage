// What grows on the sea floor: kelp forests (켈프 숲), coral reefs (산호) and sea anemones (말미잘).
//
// The sea floor is laid out in 32 m cells, the same for every player (seaCell): a cell some 4–22 m down may be a kelp
// forest, one 1.5–14 m down a reef, and anemones stand about the reefs and on their own here and there. Only the
// cells round the eye are grown, and only while the sea is near; each kind is one instanced mesh, refilled as you go.
//
//   · kelp: tall olive-brown stalks with long blades, rising from the floor almost to the surface, swaying together
//     in the swell (a vertex shader, as forbiddenlink/ocean-simulator's KelpForest does)
//   · corals and sponges: the simulator's scanned reef (seaModels.js), the dried museum skeletons tinted toward
//     living colour as it does
//   · anemones: a squat column crowned with waving tentacles, in pinks, oranges, purples and greens, glowing a little
// The caustic light plays on all of them (underwater.js causticize).
import * as THREE from 'three';
import { sample, biome } from './world.js';
import { hash2 } from './noise.js';
import { causticize } from './underwater.js';

export const FLORA_CELL = 32;
const REACH = 120; // m: cells grown round the eye
const CAP = { kelp: 700, anemone: 500, coral: 220 };

/** corals and sponges: size range (m), share, tilt, sink, tint (after the simulator's REEF_PROP_PATHS) */
export const REEF = {
  brainRose: { size: [0.9, 1.8], n: 4, tilt: 0.25, sink: 0.15, tint: 0xb8a070 },
  brainPlatygyra: { size: [1.4, 2.4], n: 3, tilt: 0.08, sink: 0.12 },
  staghorn: { size: [0.8, 1.6], n: 8, tilt: 0.3, sink: 0.08, tint: 0xc89a60 },
  elkhorn: { size: [2.0, 3.5], n: 3, tilt: 0.12, sink: 0.15 },
  organPipe: { size: [0.5, 1.0], n: 4, tilt: 0.3, sink: 0.1 },
  barrelSponge: { size: [1.6, 2.6], n: 2, tilt: 0.06, sink: 0.1 },
  tubeSponge: { size: [0.6, 1.2], n: 5, tilt: 0.2, sink: 0.05, tint: 0xffd070 },
  tridacna: { size: [0.25, 0.45], n: 2, tilt: 0.2, sink: 0.25 },
  pocillopora: { size: [0.4, 0.9], n: 8, tilt: 0.3, sink: 0.1, tint: 0xd09080 },
};

const seaDepth = (x, z) => { const s = sample(x, z); return biome(s) === 'sea' ? -s.h : -1; };

/** what sea floor cell (i, j) holds: { kind: 'kelp' | 'reef' | null, x, z, d } (the same for every player) */
export function seaCell(i, j) {
  const x = (i + 0.5) * FLORA_CELL, z = (j + 0.5) * FLORA_CELL, d = seaDepth(x, z);
  const r = hash2(i * 3 + 101, j * 7 - 33);
  let kind = null;
  if (d > 4 && d < 22 && r < 0.3) kind = 'kelp';
  else if (d > 1.5 && d < 14 && r > 0.55) kind = 'reef';
  return { i, j, x, z, d, kind };
}

/** kelp: one stalk 1 m tall (scaled to the water's depth) with blades along it, vertex colours from foot to tip */
function kelpGeometry() {
  const pos = [], col = [], idx = [];
  const seg = 18;
  const base = new THREE.Color(0x3d3a18), tip = new THREE.Color(0x8a8a2e), c = new THREE.Color();
  const quad = (a, b, cc, d) => idx.push(a, b, cc, b, d, cc);
  // the stalk: a thin ribbon
  for (let s = 0; s <= seg; s++) {
    const y = s / seg, w = 0.035;
    c.copy(base).lerp(tip, y);
    pos.push(-w, y, 0, w, y, 0); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (s > 0) { const k = (s - 1) * 2; quad(k, k + 1, k + 2, k + 3); }
  }
  // the blades: long leaves off alternate sides, drooping a little outward
  for (let b = 0; b < 14; b++) {
    const y0 = 0.12 + b * 0.062, side = b % 2 ? 1 : -1, len = 0.09 + (b % 3) * 0.02, w = 0.075, turn = b * 2.1;
    const dx = Math.cos(turn), dz = Math.sin(turn);
    const k = pos.length / 3;
    c.copy(base).lerp(tip, y0 + 0.2).multiplyScalar(1.15);
    const pts = [[0, y0, 0], [dx * w * side, y0 + 0.01, dz * w * side], [dx * w * 0.4 * side, y0 + len, dz * w * 0.4 * side], [dx * w * 1.1 * side, y0 + len * 0.95, dz * w * 1.1 * side]];
    for (const p of pts) { pos.push(...p); col.push(c.r, c.g, c.b); }
    quad(k, k + 1, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** an anemone, 1 m across: a short column and two rings of tentacles curling up and out */
function anemoneGeometry() {
  const parts = [];
  const col = new THREE.CylinderGeometry(0.3, 0.36, 0.35, 12, 1);
  col.translate(0, 0.175, 0);
  parts.push(col);
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 14 : 20, r = ring ? 0.14 : 0.27;
    for (let k = 0; k < n; k++) {
      const t = new THREE.ConeGeometry(0.035, 0.42 - ring * 0.08, 5, 3);
      t.translate(0, (0.42 - ring * 0.08) / 2, 0);
      const a = (k + ring * 0.5) / n * Math.PI * 2;
      const m = new THREE.Matrix4().makeTranslation(Math.cos(a) * r, 0.33, Math.sin(a) * r)
        .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 0.35 + ring * 0.25));
      t.applyMatrix4(m);
      parts.push(t);
    }
  }
  const g = mergeGeoms(parts);
  // a colour per vertex: the column darker, the tips lighter (instance colour tints it all)
  const p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < 0.34 ? 0.55 : 0.75 + Math.min(1, (y - 0.33) / 0.42) * 0.5; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function mergeGeoms(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.getAttribute('position').count; ni += g.index ? g.index.count : g.getAttribute('position').count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    pos.set(p.array, vo * 3); nor.set(n.array, vo * 3);
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo; io += g.index.count; }
    else { for (let i = 0; i < p.count; i++) idx[io + i] = vo + i; io += p.count; }
    vo += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** a sway in the swell: what is higher up the plant moves more (k: how far, in its own units) */
function swayer(key, amount, stiff) {
  const fn = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 ip = vec3(0.);
    #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
    #endif
    float ph = ip.x * .07 + ip.z * .05, hk = pow(max(position.y, 0.), ${stiff.toFixed(2)});
    transformed.x += (sin(uCausT * .7 + ph) * .7 + sin(uCausT * 1.9 + ph * 3.) * .3) * hk * ${amount.toFixed(3)};
    transformed.z += (cos(uCausT * .6 + ph * 1.3) * .6 + sin(uCausT * 1.5 + ph * 2.) * .25) * hk * ${amount.toFixed(3)};
  }`);
  };
  fn.key = key;
  return fn;
}

/**
 * scene; models: createSeaModels(). update(px, pz, on) each frame: on = the sea is near (grow the cells round (px, pz)).
 */
export function createSeaFlora(scene, models) {
  const group = new THREE.Group();
  group.name = 'seaFlora';
  scene.add(group);
  const dummy = new THREE.Object3D(), tmpC = new THREE.Color();

  const kelpMat = causticize(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), swayer('kelp', 0.5, 1.6));
  const kelp = new THREE.InstancedMesh(kelpGeometry(), kelpMat, CAP.kelp);
  const aneMat = causticize(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000 }), swayer('ane', 0.3, 2.0));
  aneMat.emissiveIntensity = 1;
  const ane = new THREE.InstancedMesh(anemoneGeometry(), aneMat, CAP.anemone);
  for (const m of [kelp, ane]) { m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; group.add(m); }
  // corals: one instanced mesh per scan part, made once the scans are in
  let corals = null; // key → [InstancedMesh]
  function makeCorals() {
    corals = {};
    for (const key of Object.keys(REEF)) {
      const b = models.get(key); if (!b) continue;
      corals[key] = b.parts.map((p) => {
        const mats = (Array.isArray(p.material) ? p.material : [p.material]).map((m) => {
          const mm = m.clone();
          if (REEF[key].tint) mm.color.multiply(tmpC.set(REEF[key].tint)).multiplyScalar(1.25);
          return causticize(mm);
        });
        const im = new THREE.InstancedMesh(p.geometry, mats.length > 1 ? mats : mats[0], CAP.coral);
        im.count = 0; im.frustumCulled = false; group.add(im);
        return im;
      });
    }
  }

  const ANE_COLS = [0xff6f9a, 0xff8c4a, 0xb07cff, 0x6fe0a0, 0xffc04a, 0xe84a6a];
  let at = null, dirty = false;
  // what grows in each cell, worked out once (the corals' only once their scans are in): kept, and laid out from here
  const cache = new Map();
  function cellItems(i, j) {
    const key = i + ',' + j + (corals ? 'c' : '');
    let c = cache.get(key);
    if (c) return c;
    if (cache.size > 900) cache.clear();
    c = { kelp: [], ane: [], coral: [] };
    const cell = seaCell(i, j);
    const rnd = (k) => hash2(i * 131 + k * 7919, j * 197 - k * 104729);
    if (cell.kind === 'kelp') {
      const n = 16 + Math.floor(rnd(1) * 18);
      for (let k = 0; k < n; k++) {
        const x = cell.x + (rnd(k * 3 + 2) - 0.5) * FLORA_CELL, z = cell.z + (rnd(k * 3 + 3) - 0.5) * FLORA_CELL;
        const d = seaDepth(x, z);
        if (d < 3 || d > 26) continue;
        const tall = Math.min(18, d - 0.6) * (0.75 + rnd(k * 3 + 4) * 0.25);
        dummy.position.set(x, -d - 0.1, z); dummy.rotation.set(0, rnd(k + 50) * 6.28, 0);
        dummy.scale.set(1.6 + rnd(k + 60) * 1.4, tall, 1.6 + rnd(k + 60) * 1.4);
        dummy.updateMatrix(); c.kelp.push(dummy.matrix.clone());
      }
    }
    if (cell.kind === 'reef' && corals) {
      const keys = Object.keys(REEF), weights = keys.map((k) => REEF[k].n), tot = weights.reduce((a, b) => a + b, 0);
      const n = 10 + Math.floor(rnd(5) * 14);
      for (let k = 0; k < n; k++) {
        let w = rnd(k * 5 + 7) * tot, key = keys[0];
        for (let q = 0; q < keys.length; q++) { w -= weights[q]; if (w <= 0) { key = keys[q]; break; } }
        if (!corals[key]) continue;
        const x = cell.x + (rnd(k * 5 + 8) - 0.5) * FLORA_CELL * 0.9, z = cell.z + (rnd(k * 5 + 9) - 0.5) * FLORA_CELL * 0.9;
        const d = seaDepth(x, z);
        if (d < 1.2 || d > 16) continue;
        const R2 = REEF[key], sz = R2.size[0] + rnd(k * 5 + 10) * (R2.size[1] - R2.size[0]);
        dummy.position.set(x, -d - R2.sink * sz, z);
        dummy.rotation.set((rnd(k + 70) - 0.5) * R2.tilt, rnd(k + 80) * 6.28, (rnd(k + 90) - 0.5) * R2.tilt);
        dummy.scale.setScalar(sz); dummy.updateMatrix();
        c.coral.push([key, dummy.matrix.clone()]);
      }
    }
    // anemones: thick on the reefs, a few anywhere on a sandy floor 1–15 m down
    const na0 = cell.kind === 'reef' ? 10 + Math.floor(rnd(11) * 10) : cell.d > 1 && cell.d < 15 && rnd(12) < 0.35 ? 2 + Math.floor(rnd(13) * 4) : 0;
    for (let k = 0; k < na0; k++) {
      const x = cell.x + (rnd(k * 4 + 20) - 0.5) * FLORA_CELL, z = cell.z + (rnd(k * 4 + 21) - 0.5) * FLORA_CELL;
      const d = seaDepth(x, z);
      if (d < 1 || d > 18) continue;
      const sz = 0.35 + rnd(k * 4 + 22) * 0.6;
      dummy.position.set(x, -d - 0.04, z); dummy.rotation.set(0, rnd(k * 4 + 23) * 6.28, 0); dummy.scale.set(sz, sz * (0.8 + rnd(k + 99) * 0.5), sz);
      dummy.updateMatrix(); c.ane.push([dummy.matrix.clone(), ANE_COLS[Math.floor(rnd(k * 4 + 24) * ANE_COLS.length)]]);
    }
    cache.set(key, c);
    return c;
  }
  function grow(px, pz) {
    const ci = Math.floor(px / FLORA_CELL), cj = Math.floor(pz / FLORA_CELL), R = Math.ceil(REACH / FLORA_CELL);
    let nk = 0, na = 0;
    const nc = {};
    if (corals) for (const k of Object.keys(corals)) nc[k] = 0;
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      if (Math.hypot((i + 0.5) * FLORA_CELL - px, (j + 0.5) * FLORA_CELL - pz) > REACH + FLORA_CELL) continue;
      const c = cellItems(i, j);
      for (const m of c.kelp) if (nk < CAP.kelp) kelp.setMatrixAt(nk++, m);
      for (const [m, col] of c.ane) if (na < CAP.anemone) { ane.setMatrixAt(na, m); ane.setColorAt(na, tmpC.set(col)); na++; }
      for (const [key, m] of c.coral) if (nc[key] < CAP.coral) { for (const im of corals[key]) im.setMatrixAt(nc[key], m); nc[key]++; }
    }
    kelp.count = nk; ane.count = na;
    kelp.instanceMatrix.needsUpdate = true; ane.instanceMatrix.needsUpdate = true;
    if (ane.instanceColor) ane.instanceColor.needsUpdate = true;
    if (corals) for (const [k, ims] of Object.entries(corals)) for (const im of ims) { im.count = nc[k] || 0; im.instanceMatrix.needsUpdate = true; }
  }

  return {
    group,
    get counts() { return { kelp: kelp.count, anemone: ane.count, coral: corals ? Object.values(corals).reduce((a, ims) => a + (ims[0] ? ims[0].count : 0), 0) : 0 }; },
    /** on: the sea is near. Regrown when the eye has gone a cell on (or the scans have just come in) */
    update(px, pz, on, night = 0) {
      group.visible = on;
      if (!on) return;
      models.want();
      if (!corals && models.ready) { makeCorals(); dirty = true; }
      aneMat.emissive.setRGB(0.1, 0.05, 0.08).multiplyScalar(0.4 + night * 1.6); // (by night they glow a little)
      const ci = Math.floor(px / FLORA_CELL), cj = Math.floor(pz / FLORA_CELL);
      if (dirty || !at || at[0] !== ci || at[1] !== cj) { at = [ci, cj]; dirty = false; grow(px, pz); }
    },
  };
}
