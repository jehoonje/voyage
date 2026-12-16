// What grows on the sea floor (해저): laid out in 32 m cells, the same for every player (seaCell), by how deep the
// water is and how steep the floor:
//
//   · seagrass meadows on the sandy shallows (1–9 m), starfish and cone shells about them
//   · coral reefs (1.5–28 m): mounds of rock ("bommies") crowded with coral — the simulator's scanned corals and
//     sponges, branching staghorn and finger corals, table corals, fans, soft corals — in every colour a reef has,
//     anemones in among them, urchins and starfish at their feet
//   · kelp forests (5–30 m): tall swaying stalks rising almost to the surface, rocks at their holdfasts, urchins
//   · walls (where the floor drops steeply, the drop-off and the canyons' sides): rock, sea fans and sponges
//   · the deep (past 35 m): a dark floor with sea pens, sponges, boulders
//   · and anywhere: a boulder, a starfish, a shell
// Only the cells round the eye are grown (nearest first), and only while the sea is near; each kind of thing is one
// instanced mesh, refilled as you go. A cell's things are worked out once and kept. The swell sways what is soft
// (kelp, grass, fans, soft corals, anemones), and the caustic light plays on all of it (underwater.js causticize).
import * as THREE from 'three';
import { sample, biome } from './world.js';
import { hash2 } from './noise.js';
import { causticize } from './underwater.js';
import * as S from './seaShapes.js';

export const FLORA_CELL = 32;
const REACH = { under: 92, above: 56 }, SCAN_CAP = 320; // m: cells grown round the eye (from above the water the floor is half lost in it)

/** the scanned corals and sponges: size range (m), share, tilt, sink, and the colours they may take */
export const REEF = {
  brainRose: { size: [0.9, 1.8], n: 4, tilt: 0.25, sink: 0.15, pal: 'brain' },
  brainPlatygyra: { size: [1.2, 2.2], n: 3, tilt: 0.08, sink: 0.12, pal: 'brain' },
  staghorn: { size: [0.9, 1.7], n: 6, tilt: 0.3, sink: 0.08, pal: 'bright' },
  elkhorn: { size: [1.8, 3.2], n: 1, tilt: 0.12, sink: 0.15, pal: 'warm', lift: 1.6 },
  organPipe: { size: [0.5, 1.0], n: 4, tilt: 0.3, sink: 0.1, pal: 'red', lift: 1.3 },
  barrelSponge: { size: [1.3, 2.4], n: 2, tilt: 0.06, sink: 0.1, pal: 'sponge' },
  tubeSponge: { size: [0.6, 1.2], n: 5, tilt: 0.2, sink: 0.05, pal: 'sponge' },
  tridacna: { size: [0.25, 0.45], n: 3, tilt: 0.2, sink: 0.25, pal: 'clam' },
  pocillopora: { size: [0.45, 0.9], n: 7, tilt: 0.3, sink: 0.1, pal: 'bright' },
};
/** a reef's colours (multiplied into what each thing already is) */
export const PALETTES = {
  bright: [0xff6fa8, 0xb77cff, 0x5aa8ff, 0x3fe0c8, 0xa8f04a, 0xffd23f, 0xff8a3d, 0xff5a7a],
  warm: [0xe09050, 0xd8b060, 0xb88848, 0xe07a60, 0xc8a050],
  red: [0xff4a4a, 0xe83a5a, 0xff7a4a],
  brain: [0x78b850, 0xc8b040, 0xa87a48, 0x60a880, 0xb86a88],
  sponge: [0xffd040, 0xff8a40, 0xc060ff, 0x60b8ff, 0xff6aa0],
  clam: [0x60c8ff, 0x7a70ff, 0x40e0b0],
  table: [0x7a9060, 0x98784e, 0x5a9090, 0x8a7a50, 0x6a8a70],
  fan: [0xff4a3a, 0xff8a2a, 0xc04aff, 0xffd03a, 0xff6ab0],
  soft: [0xffb0d0, 0xd0a8ff, 0xfff0c8, 0xffb070, 0xa8e8ff],
  rock: [0x8a8478, 0x7a8072, 0x857a82, 0x6e786c, 0x908472],
  algae: [0x5a7444, 0x9a6a86, 0x6a7850], // (green turf, coralline pink)
  star: [0xff6a2a, 0xe83a3a, 0x4a7aff, 0xb050e0, 0xffb030],
  urchin: [0x3a2040, 0x502a5a, 0x2a2a38, 0x7a3050],
  shell: [0xf0d8b0, 0xe8b890, 0xfff0e0],
  grass: [0x6a9a40, 0x7aa848, 0x5a8a38],
  pen: [0xffd8f0, 0xd8f0ff, 0xfff0c8],
  ane: [0xff6f9a, 0xff8c4a, 0xb07cff, 0x6fe0a0, 0xffc04a, 0xe84a6a],
};

const seaDepth = (x, z) => { const s = sample(x, z); return biome(s) === 'sea' ? -s.h : -1; };
const slopeAt = (x, z, e = 4) => Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);

/** what sea floor cell (i, j) is: { kind: 'reef' | 'kelp' | 'meadow' | 'wall' | 'deep' | 'sand' | null, x, z, d } */
export function seaCell(i, j) {
  const x = (i + 0.5) * FLORA_CELL, z = (j + 0.5) * FLORA_CELL, d = seaDepth(x, z);
  if (d < 1) return { i, j, x, z, d, kind: null };
  const r = hash2(i * 3 + 101, j * 7 - 33), sl = slopeAt(x, z, 6);
  let kind = 'sand';
  if (sl > 0.45 && d > 5) kind = 'wall';
  else if (d > 35) kind = 'deep';
  else if (d > 1.5 && d < 28 && r > (d < 18 ? 0.5 : 0.72)) kind = 'reef';
  else if (d > 5 && d < 30 && r < 0.22) kind = 'kelp';
  else if (d < 9 && r < 0.42) kind = 'meadow';
  return { i, j, x, z, d, kind };
}

/* ---------- the shapes and their materials ---------- */
/** a sway in the swell: what is higher up moves more */
function swayer(key, amount, stiff, freq = 1) {
  const fn = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 ip = vec3(0.);
    #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
    #endif
    float ph = ip.x * .07 + ip.z * .05, hk = pow(max(position.y, 0.), ${stiff.toFixed(2)}), tt = uCausT * ${freq.toFixed(2)};
    transformed.x += (sin(tt * .7 + ph) * .7 + sin(tt * 1.9 + ph * 3.) * .3) * hk * ${amount.toFixed(3)};
    transformed.z += (cos(tt * .6 + ph * 1.3) * .6 + sin(tt * 1.5 + ph * 2.) * .25) * hk * ${amount.toFixed(3)};
  }`);
  };
  fn.key = key;
  return fn;
}
const KINDS = {
  // key: [geometry, cap, sway (amount, stiffness, pace) | undefined, double-sided, glows]
  rock0: [() => S.rockGeometry(0), 1100], rock1: [() => S.rockGeometry(1), 1100], rock2: [() => S.rockGeometry(2), 900],
  branchA: [() => S.branchCoral(11, { levels: 3, spread: 0.6 }), 1300],
  branchB: [() => S.branchCoral(23, { levels: 3, spread: 0.4, bushy: true, thick: 0.06 }), 1100],
  branchC: [() => S.branchCoral(37, { levels: 3, spread: 0.75, thick: 0.04 }), 1100],
  table: [() => S.tableCoral(5), 700],
  fan: [() => S.seaFan(7), 900, [0.12, 1.5, 1.3], true],
  fanB: [() => S.seaFan(19), 800, [0.12, 1.5, 1.3], true],
  soft: [() => S.softCoral(3), 900, [0.07, 1.8, 0.9]],
  softB: [() => S.softCoral(29), 800, [0.07, 1.8, 0.9]],
  grass: [() => S.seagrass(9), 3600, [0.22, 1.6, 1.6], true],
  kelp: [() => S.kelpGeometry(), 900, [0.5, 1.6, 1], true],
  ane: [() => S.anemoneGeometry(), 1200, [0.3, 2.0, 1.2]],
  star: [() => S.starfish(), 900],
  urchin: [() => S.urchin(), 1000],
  shell: [() => S.coneShell(), 600],
  pen: [() => S.seaPen(), 400, [0.1, 1.4, 0.8], false, true],
};

/**
 * scene; models: createSeaModels(). update(px, pz, on, night, under) each frame: on = the sea is near (grow the cells
 * round (px, pz)); under = the eye is under the water (it reaches further down there).
 */
export function createSeaFlora(scene, models) {
  const group = new THREE.Group();
  group.name = 'seaFlora';
  scene.add(group);
  const dummy = new THREE.Object3D(), tmpC = new THREE.Color();

  const mesh = {};
  for (const [key, [make, cap, sway, two, glow]] of Object.entries(KINDS)) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: two ? THREE.DoubleSide : THREE.FrontSide });
    if (glow) { mat.emissive = new THREE.Color(0x6a4a8a); mat.emissiveIntensity = 0.4; }
    causticize(mat, sway ? swayer(key, ...sway) : undefined);
    const im = new THREE.InstancedMesh(make(), mat, cap);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false;
    group.add(im);
    mesh[key] = im;
  }
  // the scanned corals: one instanced mesh per part, made once the scans are in
  let corals = null; // key → [InstancedMesh]
  function makeCorals() {
    corals = {};
    for (const key of Object.keys(REEF)) {
      const b = models.get(key); if (!b) continue;
      corals[key] = b.parts.map((p) => {
        const mats = (Array.isArray(p.material) ? p.material : [p.material]).map((m) => { const mm = m.clone(); mm.color.setScalar(1.05 * (REEF[key].lift || 1)); return causticize(mm); });
        const im = new THREE.InstancedMesh(p.geometry, mats.length > 1 ? mats : mats[0], SCAN_CAP);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SCAN_CAP * 3).fill(1), 3);
        im.count = 0; im.frustumCulled = false; group.add(im);
        return im;
      });
    }
  }

  // what grows in each cell, worked out once (the scanned corals only once their scans are in): [kind, matrix, colour]
  const cache = new Map();
  function cellItems(i, j) {
    const key = i + ',' + j + (corals ? 'c' : '');
    let c = cache.get(key);
    if (c) return c;
    if (cache.size > 700) cache.clear();
    c = [];
    const cell = seaCell(i, j);
    if (!cell.kind) { cache.set(key, c); return c; }
    let q = 0;
    const R = () => hash2(i * 131 + q * 7919, j * 197 - (q++) * 104729);
    const pick = (pal) => { const P = PALETTES[pal]; return P[Math.floor(R() * P.length) % P.length]; };
    const put = (kind, x, y, z, sx, sy, sz, ry, color, rx = 0, rz = 0) => {
      dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
      c.push([kind, dummy.matrix.clone(), color]);
    };
    const inCell = (spread = 1) => [cell.x + (R() - 0.5) * FLORA_CELL * spread, cell.z + (R() - 0.5) * FLORA_CELL * spread];
    const floorAt = (x, z) => { const d = seaDepth(x, z); return d < 0.6 ? null : -d; };
    const rock = (x, z, size, y0) => {
      const y = y0 ?? floorAt(x, z); if (y === null) return null;
      const sx = size * (0.8 + R() * 0.5), sy = size * (0.5 + R() * 0.5), sz = size * (0.8 + R() * 0.5);
      put('rock' + Math.floor(R() * 3), x, y - size * 0.12, z, sx, sy, sz, R() * 6.28, R() < 0.5 ? pick('rock') : pick('algae'));
      return { x, z, y, sx, sy, sz };
    };
    // something growing at (x, y, z): a coral (scanned or made), a fan, a soft coral, an anemone...
    const coral = (x, y, z, scale = 1) => {
      const w = R();
      if (corals && w < 0.3) {
        const keys = Object.keys(REEF), weights = keys.map((k) => REEF[k].n), tot = weights.reduce((a, b) => a + b, 0);
        let u = R() * tot, k0 = keys[0];
        for (let n = 0; n < keys.length; n++) { u -= weights[n]; if (u <= 0) { k0 = keys[n]; break; } }
        if (corals[k0]) { const Rf = REEF[k0], sz = (Rf.size[0] + R() * (Rf.size[1] - Rf.size[0])) * scale; put('scan:' + k0, x, y - Rf.sink * sz, z, sz, sz, sz, R() * 6.28, pick(Rf.pal), (R() - 0.5) * Rf.tilt, (R() - 0.5) * Rf.tilt); return; }
      }
      const sz = (0.5 + R() * 0.7) * scale;
      if (w < 0.48) put(['branchA', 'branchB', 'branchC'][Math.floor(R() * 3)], x, y - 0.05, z, sz * (0.9 + R() * 0.4), sz, sz * (0.9 + R() * 0.4), R() * 6.28, pick('bright'));
      else if (w < 0.56) put('table', x, y - 0.05, z, sz * 1.6, sz * 1.1, sz * 1.6, R() * 6.28, pick('table'));
      else if (w < 0.72) put(R() < 0.5 ? 'fan' : 'fanB', x, y - 0.05, z, sz * 1.4, sz * 1.5, sz * 1.4, R() * 6.28, pick('fan'));
      else if (w < 0.86) put(R() < 0.5 ? 'soft' : 'softB', x, y - 0.05, z, sz, sz * 0.9, sz, R() * 6.28, pick('soft'));
      else put('ane', x, y - 0.03, z, sz * 0.7, sz * 0.7 * (0.8 + R() * 0.4), sz * 0.7, R() * 6.28, pick('ane'));
    };
    const small = (n, kinds) => {
      for (let k = 0; k < n; k++) {
        const [x, z] = inCell(), y = floorAt(x, z); if (y === null) continue;
        const kind = kinds[Math.floor(R() * kinds.length)];
        if (kind === 'star') put('star', x, y + 0.01, z, 0.18 + R() * 0.14, 0.18, 0.18 + R() * 0.14, R() * 6.28, pick('star'));
        else if (kind === 'urchin') put('urchin', x, y, z, 0.14 + R() * 0.1, 0.14 + R() * 0.08, 0.14 + R() * 0.1, R() * 6.28, pick('urchin'));
        else if (kind === 'shell') put('shell', x, y, z, 0.1 + R() * 0.08, 0.1, 0.1 + R() * 0.08, R() * 6.28, pick('shell'));
        else if (kind === 'rock') rock(x, z, 0.3 + R() * 0.9);
      }
    };

    if (cell.kind === 'reef') {
      // two to four mounds of rock, coral thick on and round them
      const nb = 3 + Math.floor(R() * 3);
      for (let b = 0; b < nb; b++) {
        const [bx, bz] = inCell(0.85), by = floorAt(bx, bz); if (by === null) continue;
        const rad = 3 + R() * 5;
        const nr = 5 + Math.floor(R() * 6);
        for (let k = 0; k < nr; k++) {
          const a = R() * 6.28, rr = R() * rad * 0.7, x = bx + Math.cos(a) * rr, z = bz + Math.sin(a) * rr;
          const size = (1.2 + R() * 1.8) * (1 - rr / rad * 0.5);
          const r = rock(x, z, size); if (!r) continue;
          // corals on the rock's top
          const nc = 3 + Math.floor(R() * 5);
          for (let m = 0; m < nc; m++) {
            const aa = R() * 6.28, tt = Math.sqrt(R()) * 0.75;
            const cx = r.x + Math.cos(aa) * tt * r.sx * 0.5, cz = r.z + Math.sin(aa) * tt * r.sz * 0.5;
            const cy = r.y - r.sx * 0.12 + 0.08 + r.sy * 0.5 * Math.sqrt(Math.max(0, 1 - tt * tt)) * 0.9;
            coral(cx, cy, cz, 0.7 + R() * 0.5);
          }
        }
        // and on the sand round it
        const ns = 16 + Math.floor(R() * 14);
        for (let k = 0; k < ns; k++) {
          const a = R() * 6.28, rr = rad * (0.6 + R() * 0.9), x = bx + Math.cos(a) * rr, z = bz + Math.sin(a) * rr, y = floorAt(x, z);
          if (y !== null) coral(x, y, z, 0.8 + R() * 0.5);
        }
      }
      small(10, ['star', 'urchin', 'urchin', 'shell', 'rock']);
    } else if (cell.kind === 'kelp') {
      const n = 18 + Math.floor(R() * 18);
      for (let k = 0; k < n; k++) {
        const [x, z] = inCell(), y = floorAt(x, z); if (y === null || -y < 3) continue;
        const d = -y, tall = Math.min(22, d - 0.8) * (0.75 + R() * 0.25);
        const w = 1.6 + R() * 1.4;
        put('kelp', x, y - 0.1, z, w, tall, w, R() * 6.28, 0xffffff);
        if (R() < 0.35) rock(x + (R() - 0.5), z + (R() - 0.5), 0.4 + R() * 0.6);
      }
      small(14, ['urchin', 'urchin', 'star', 'rock', 'rock']);
    } else if (cell.kind === 'meadow') {
      // seagrass in drifts (thicker in the middle of each)
      const nd = 2 + Math.floor(R() * 3);
      for (let b = 0; b < nd; b++) {
        const [cx, cz] = inCell(0.7), rad = 5 + R() * 8;
        const n = 50 + Math.floor(R() * 60);
        for (let k = 0; k < n; k++) {
          const a = R() * 6.28, rr = rad * Math.sqrt(R()), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, y = floorAt(x, z);
          if (y === null || -y < 0.9) continue;
          const sz = (0.45 + R() * 0.45) * (1 - rr / rad * 0.4);
          put('grass', x, y - 0.02, z, sz * 1.3, sz * (1.1 + R() * 0.6), sz * 1.3, R() * 6.28, pick('grass'));
        }
      }
      small(12, ['star', 'shell', 'shell', 'star']);
      if (R() < 0.5) { const [x, z] = inCell(); const y = floorAt(x, z); if (y !== null) coral(x, y, z); }
    } else if (cell.kind === 'wall') {
      // rock all along the wall, fans and sponges standing out from it
      const n = 14 + Math.floor(R() * 10);
      for (let k = 0; k < n; k++) {
        const [x, z] = inCell(), y = floorAt(x, z); if (y === null) continue;
        if (R() < 0.45) rock(x, z, 1 + R() * 2.4);
        else {
          const w = R();
          if (w < 0.5) put(R() < 0.5 ? 'fan' : 'fanB', x, y - 0.1, z, 1 + R() * 1.2, 1.1 + R() * 1.3, 1 + R() * 1.2, R() * 6.28, pick('fan'));
          else if (w < 0.75) put(R() < 0.5 ? 'soft' : 'softB', x, y - 0.05, z, 0.7 + R() * 0.6, 0.6 + R() * 0.6, 0.7 + R() * 0.6, R() * 6.28, pick('soft'));
          else coral(x, y, z, 1);
        }
      }
      small(6, ['urchin', 'star']);
    } else if (cell.kind === 'deep') {
      const n = 10 + Math.floor(R() * 10);
      for (let k = 0; k < n; k++) {
        const [x, z] = inCell(), y = floorAt(x, z); if (y === null) continue;
        const w = R();
        if (w < 0.5) put('pen', x, y - 0.05, z, 0.5 + R() * 0.4, 0.6 + R() * 0.7, 0.5 + R() * 0.4, R() * 6.28, pick('pen'));
        else if (w < 0.7 && corals && corals.barrelSponge) { const sz = 1 + R() * 1.4; put('scan:barrelSponge', x, y - 0.1 * sz, z, sz, sz, sz, R() * 6.28, pick('sponge')); }
        else rock(x, z, 0.8 + R() * 2.5);
      }
      small(6, ['urchin', 'star']);
    } else { // bare sand: now and then a boulder, a starfish, a shell
      if (R() < 0.35) { const [x, z] = inCell(); rock(x, z, 1 + R() * 2.2); }
      small(Math.floor(R() * 6), ['star', 'shell', 'urchin', 'rock']);
      if (R() < 0.25) { const [x, z] = inCell(); const y = floorAt(x, z); if (y !== null && -y > 1.2) coral(x, y, z); }
    }
    cache.set(key, c);
    return c;
  }

  let at = null, dirty = false, reach = REACH.above, lookYaw = null;
  const look = { x: 0, z: 1 };
  function grow(px, pz) {
    const ci = Math.floor(px / FLORA_CELL), cj = Math.floor(pz / FLORA_CELL), R = Math.ceil(reach / FLORA_CELL);
    const n = {};
    for (const k of Object.keys(mesh)) n[k] = 0;
    if (corals) for (const k of Object.keys(corals)) n['scan:' + k] = 0;
    // nearest first (so what a full mesh leaves out is the far side)
    const cells = [];
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      const dx = (i + 0.5) * FLORA_CELL - px, dz = (j + 0.5) * FLORA_CELL - pz, d = Math.hypot(dx, dz);
      // (out of sight behind the eye: left out, all but what is close by)
      if (d <= reach + FLORA_CELL * 0.7 && (d < 44 || (dx * look.x + dz * look.z) / d > -0.25)) cells.push([d, i, j]);
    }
    cells.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of cells) {
      for (const [kind, m, col] of cellItems(i, j)) {
        if (kind.startsWith('scan:')) {
          const ims = corals && corals[kind.slice(5)]; if (!ims || n[kind] >= SCAN_CAP) continue;
          for (const im of ims) { im.setMatrixAt(n[kind], m); im.setColorAt(n[kind], tmpC.set(col)); }
          n[kind]++;
        } else {
          const im = mesh[kind]; if (!im || n[kind] >= im.instanceMatrix.count) continue;
          im.setMatrixAt(n[kind], m); im.setColorAt(n[kind], tmpC.set(col)); n[kind]++;
        }
      }
    }
    for (const [k, im] of Object.entries(mesh)) { im.count = n[k]; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    if (corals) for (const [k, ims] of Object.entries(corals)) for (const im of ims) { im.count = n['scan:' + k] || 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
  }

  return {
    group,
    get counts() {
      const out = {};
      for (const [k, im] of Object.entries(mesh)) out[k] = im.count;
      out.coral = corals ? Object.values(corals).reduce((a, ims) => a + (ims[0] ? ims[0].count : 0), 0) : 0;
      return out;
    },
    /** testing aid: what cell (i, j) holds */
    cellItems,
    /** on: the sea is near; under: the eye is under the water. Regrown when the eye has gone a cell on */
    update(px, pz, on, night = 0, under = false, camera = null) {
      group.visible = on;
      if (!on) return;
      models.want();
      if (!corals && models.ready) { makeCorals(); dirty = true; }
      mesh.ane.material.emissive.setRGB(0.1, 0.05, 0.08).multiplyScalar(0.4 + night * 1.6); // (by night they glow a little)
      mesh.pen.material.emissiveIntensity = 0.4 + night * 1.2;
      const want = under ? REACH.under : REACH.above;
      if (want !== reach) { reach = want; dirty = true; }
      if (camera) { // which way the eye looks (regrown when it has turned a good way)
        const e = camera.matrixWorld.elements, fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz) || 1, yaw = Math.atan2(fx, fz);
        if (lookYaw === null || Math.abs(Math.atan2(Math.sin(yaw - lookYaw), Math.cos(yaw - lookYaw))) > 0.45) { lookYaw = yaw; look.x = fx / l; look.z = fz / l; dirty = true; }
      }
      const ci = Math.floor(px / FLORA_CELL), cj = Math.floor(pz / FLORA_CELL);
      if (dirty || !at || at[0] !== ci || at[1] !== cj) { at = [ci, cj]; dirty = false; grow(px, pz); }
    },
  };
}
