// Mines: a rock knoll with a timbered mouth, a tunnel of stone, and veins of iron, copper, coal and
// crystal in its walls. Walk in with E on a vein and a pick comes out of the bag; three swings and
// the seam gives up a few pieces for the bag (and XP).
//
// Where they are is a hash on a coarse grid, so a mine is in the same place on every visit and for
// every player; the mouth looks downhill, so you come upon it from open ground. Only the mines near
// the player are built, and each is one shared set of geometries with plain meshes, so a mine in
// view costs almost nothing. The walls register circles for the walker to bump into, the ceiling
// keeps the sun out, and the hiker carries a lantern while inside.
import { stonePatch } from './stoneDetail.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash2 } from './noise.js';
import { sample, biome } from './world.js';
import { models } from './glb.js';
import { t as tt } from './i18n.js';
import { sfx } from './sfx.js';
import { meetingCamps, meetingCampsReady } from './hubs.js';
import { forgetLandmarks } from './landmarks.js';

const CELL = 132; // one candidate mine per 132 m cell
const SCAN = 2; // cells searched around the player
const R = 4.6; // wall radius
const DOOR = 0.34; // half-angle of the mouth (rad)
const SLABS = 14;
const CEIL = 2.9; // ceiling height above the highest ground under the disc
const STRIKES = 3; // swings to break a seam
const SWING = 0.62; // seconds per swing
const REACH = 2.9; // how far from a vein you can work it
export const RESPOND_MS = 60e3; // a worked seam is bare for a minute, then fills in again
const deviceNow = () => Date.now();

/* ---------------------------------- materials ---------------------------------- */
const M = {
  // the knoll is one material with per-vertex colour: grey rock, warm bands, a little lichen
  // a touch of self-light in the stone keeps the knoll readable when it stands on the shaded side of
  // a slope, without lifting the braziers' warm light off it (see the adit lamp below)
  rock: stonePatch(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a342b }), { lichen: 0, streak: 0.35 }), // (the rock's grain and cracks, and seep stains down the walls: no lichen down there)
  dirt: new THREE.MeshLambertMaterial({ color: 0x4b433a }),
  wood: new THREE.MeshLambertMaterial({ color: 0x8a6640 }),
  woodDark: new THREE.MeshLambertMaterial({ color: 0x6d5035 }),
  woodLight: new THREE.MeshLambertMaterial({ color: 0x9e7a4c }),
  iron: new THREE.MeshLambertMaterial({ color: 0x8d9aa8 }),
  copper: new THREE.MeshLambertMaterial({ color: 0x8fae72 }),
  coal: new THREE.MeshLambertMaterial({ color: 0x272523 }),
  quartz: new THREE.MeshLambertMaterial({ color: 0xbfe2e8 }),
  flame: new THREE.MeshBasicMaterial({ color: 0xffb457 }),
  ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  steel: new THREE.MeshLambertMaterial({ color: 0x9aa3a8 }),
};

/* ---------------------------------- rock geometry ---------------------------------- */
// A slab of rock is a box whose coincident corners are pushed about by the same hash, so the surface
// breaks into flat faces like split stone while the piece stays closed: the walls keep the weather
// out, and the eye reads a knoll of stone rather than a stack of crates.
const ROCK_TONES = [[0xb2a998, 0x958d7e], [0xbdb2a0, 0x9e9786], [0xa79f8e, 0x8e8677]];
function rockSlab(w, h, d, seed, amp = 0.16) {
  const smooth = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const pos = smooth.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const qx = Math.round(x * 100), qy = Math.round(y * 100), qz = Math.round(z * 100);
    const n1 = hash2(qx * 3 + seed * 11, qy * 5 + qz * 7 + seed);
    const n2 = hash2(qx * 13 + qy * 2, qz * 17 + seed * 5);
    const n3 = hash2(qx * 7 + qz * 3, qy * 19 + seed * 3);
    pos.setXYZ(i, x + (n1 - 0.5) * amp * 2, y + (n2 - 0.5) * amp, z + (n3 - 0.5) * amp * 2);
  }
  const g = smooth.toNonIndexed(); // each face its own normal: split stone, not a soft lump
  g.computeVertexNormals();
  const p = g.attributes.position, colors = [];
  const [light, dark] = ROCK_TONES[seed % ROCK_TONES.length];
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    // one colour per triangle, banded with height and speckled, with lichen now and then: the eye
    // reads split stone rather than a smooth shell
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const key = Math.round((cx + cy * 1.7 + cz * 2.3) * 60);
    const n = hash2(key + seed * 31, key * 3 - seed * 7);
    const band = 0.5 + 0.5 * hash2(seed * 5 + Math.round(cy * 22), seed * 2);
    c.set(n > 0.9 ? 0x7d8a5e : (n > 0.45 ? light : dark));
    c.multiplyScalar(0.9 + 0.22 * n * (0.6 + 0.4 * band));
    for (let k = 0; k < 3; k++) colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

/** the four things a seam can hold: label, what it looks like, and what it gives */
export const ORES = {
  iron: { label: 'Iron ore', colour: 0x8d9aa8, mat: 'iron', give: [1, 3], xp: 7, hint: 'Heavy and grey; it rings under the pick' },
  copper: { label: 'Copper ore', colour: 0x8fae72, mat: 'copper', give: [1, 2], xp: 8, hint: 'Green streaks run through the stone' },
  coal: { label: 'Coal', colour: 0x272523, mat: 'coal', give: [1, 3], xp: 5, hint: 'Light and black; it smudges your hands' },
  quartz: { label: 'Crystal', colour: 0xbfe2e8, mat: 'quartz', give: [1, 2], xp: 12, hint: 'Clear and cold to hold' },
};
const ORE_LIST = Object.keys(ORES);

/* ---------------------------------- geometry helpers ---------------------------------- */
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
const crystalGeo = new THREE.ConeGeometry(0.1, 0.5, 5);

/* A mine is some forty pieces (slabs of wall and roof, boulders, timbers, the cart, the braziers), and every one was
   drawn on its own: from the beach six mines up on the hills were close to 300 draws a frame, for 50k triangles
   (jehoon's phone, Dec 28). Once a mine is whole, the pieces that never move are put together, one mesh for each kind
   of material: the same stone and wood where they stood, in a dozen draws. Copies of a model that were each given
   their own (equal) material, weathered to the same tone, count as one kind. The seams stay apart, and so does
   anything that moves or is hidden. */
const matKey = (m) => [m.type, m.name, m.color && m.color.getHexString(), m.emissive && m.emissive.getHexString(), m.map && m.map.uuid,
  m.normalMap && m.normalMap.uuid, m.roughnessMap && m.roughnessMap.uuid, m.transparent, m.opacity, m.side, m.vertexColors, m.alphaTest, m.depthWrite,
  m.depthTest, m.blending, m.roughness, m.metalness, m.flatShading, m.fog, m.onBeforeCompile, m.customProgramCacheKey()].join('|');
export function mergeStill(g, keep = new Set()) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), m4 = new THREE.Matrix4(), kinds = new Map();
  g.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isPoints || Array.isArray(o.material)) return;
    for (let p = o; p && p !== g; p = p.parent) if (keep.has(p) || !p.visible) return;
    const geo = o.geometry;
    if (geo.morphAttributes && Object.keys(geo.morphAttributes).length) return;
    if (o.matrixWorld.determinant() <= 0) return; // (a mirrored piece: its faces would turn inside out)
    const attrs = Object.keys(geo.attributes).sort().map((n) => n + geo.attributes[n].itemSize + geo.attributes[n].array.constructor.name + geo.attributes[n].normalized).join(',');
    const k = matKey(o.material) + '#' + attrs + '#' + !!geo.index + '#' + o.castShadow + o.receiveShadow + o.renderOrder + o.layers.mask + (o.customDepthMaterial ? o.customDepthMaterial.uuid : '');
    (kinds.get(k) || kinds.set(k, []).get(k)).push(o);
  });
  let merged = 0;
  for (const list of kinds.values()) {
    if (list.length < 2) continue;
    const geos = list.map((o) => { const c = new THREE.BufferGeometry(); for (const n in o.geometry.attributes) c.setAttribute(n, o.geometry.attributes[n].clone()); if (o.geometry.index) c.setIndex(o.geometry.index.clone()); return c.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)); });
    let one = null;
    try { one = mergeGeometries(geos, false); } catch { one = null; }
    for (const c of geos) c.dispose();
    if (!one) continue; // (pieces that can't be put together stay as they were)
    const a = list[0], mesh = new THREE.Mesh(one, a.material);
    mesh.castShadow = a.castShadow; mesh.receiveShadow = a.receiveShadow; mesh.renderOrder = a.renderOrder; mesh.layers.mask = a.layers.mask;
    if (a.customDepthMaterial) mesh.customDepthMaterial = a.customDepthMaterial;
    mesh.userData.merged = true; mesh.name = 'mine stone';
    for (const o of list) o.removeFromParent();
    g.add(mesh); merged += list.length;
  }
  return merged;
}

function add(parent, geo, mat, pos, rot = [0, 0, 0], sc = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  if (typeof sc === 'number') m.scale.setScalar(sc);
  else m.scale.set(sc[0], sc[1], sc[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

/** a downloaded boulder (rock kit), scaled to `size` across, weathered stone, squashed and turned as asked */
function rock(parent, x, y, z, size, rot = [0, 0, 0], squash = [1, 1, 1], mossy = false) {
  const m = models.make(mossy ? 'rockLichen' : 'boulderLarge', { fit: 'x', size, yaw: rot[1] || 0, paint: mossy ? 0xbcb4a0 : 0xb2a998 });
  if (!m) return null;
  m.position.set(x, y, z);
  m.rotation.x = rot[0] || 0;
  m.rotation.z = rot[2] || 0;
  m.scale.set(m.scale.x * squash[0], m.scale.y * squash[1], m.scale.z * squash[2]);
  parent.add(m);
  return m;
}

const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** slope (rise/run) around a point */
function slope(x, z, e = 1.6) {
  return Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
}
/** the highest and lowest ground under a disc */
function groundSpan(x, z, r) {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 15; k++) {
    const a = (k / 15) * Math.PI * 2, d = k === 0 ? 0 : r * 0.85;
    const h = sample(x + Math.cos(a) * d, z + Math.sin(a) * d).h;
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return { lo, hi };
}

/* ---------------------------------- the site ---------------------------------- */

/**
 * The mine of a grid cell, or null: rock under open sky, level enough to stand a knoll on, with the
 * mouth looking downhill. The same answer every time, for every player.
 */
export function site(ci, cj) {
  const near = hubMineCells(); // a meeting camp's own mine, a short walk from its fire
  if (near && near.has(ci + ',' + cj)) return near.get(ci + ',' + cj);
  const r = hash2(ci * 19 + 3, cj * 23 - 7);
  if (r > 0.62) return null;
  const x = (ci + 0.18 + hash2(ci + 41, cj + 11) * 0.64) * CELL;
  const z = (cj + 0.18 + hash2(ci + 73, cj + 59) * 0.64) * CELL;
  const s = sample(x, z), b = biome(s);
  if (b !== 'mountain') return null;
  if (s.h < 14 || s.h > 78) return null;
  if (slope(x, z) > 0.3) return null;
  const span = groundSpan(x, z, R);
  if (span.hi - span.lo > 0.7) return null;
  // the way out: straight downhill from the mouth
  const e = 2.4;
  const gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h;
  const g = Math.hypot(gx, gz);
  const face = g > 1e-3 ? Math.atan2(-gx, -gz) : hash2(ci, cj) * 6.283; // downhill, or any way on a flat top
  return { key: ci + ',' + cj, x, z, y: span.hi, lo: span.lo, face };
}

/* Every meeting camp has a mine of its own a short walk away (70–170 m), so a newcomer finds one without crossing
   the map: on the nearest flat, dry ground round the fire, its mouth turned toward the camp. Worked out once (the
   camps are found by looking for ground clear of mines, so while that is going on this answers nothing). */
let hubMines = null, findingHubs = false;
function hubMineCells() {
  if (hubMines) return hubMines;
  if (findingHubs) return null;
  findingHubs = true;
  try {
    const camps = meetingCamps();
    if (!meetingCampsReady()) return null; // asked while the camps themselves are being found: not yet
    const out = new Map();
    camps.forEach((h, k) => {
      for (let r = 70; r <= 170; r += 10) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2 + k * 0.7, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r, sm = sample(x, z);
          if (sm.h < 1.2 || sm.riv || slope(x, z) > 0.22) continue;
          const span = groundSpan(x, z, R);
          if (span.hi - span.lo > 0.6) continue;
          const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
          out.set(ci + ',' + cj, { key: 'camp' + k, x, z, y: span.hi, lo: span.lo, face: Math.atan2(h.x - x, h.z - z), camp: h.id });
          return;
        }
      }
    });
    hubMines = out;
    forgetLandmarks(); // cells looked at while the camps were being found must be looked at again
  } finally { findingHubs = false; }
  return hubMines;
}

/** every mine site in the cells around (px,pz), nearest first */
export function sitesNear(px, pz, scan = SCAN) {
  const ci0 = Math.floor(px / CELL), cj0 = Math.floor(pz / CELL), out = [];
  for (let dj = -scan; dj <= scan; dj++) for (let di = -scan; di <= scan; di++) {
    const s = site(ci0 + di, cj0 + dj);
    if (s) out.push(s);
  }
  return out.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
}

/* ---------------------------------- the poses ---------------------------------- */
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** both hands on the pick, up and over, then down into the seam */
function swingPose(u) {
  let armR, lean, twist;
  if (u < 0.42) { armR = -0.5 - 2.0 * ease(u / 0.42); lean = -0.1 * ease(u / 0.42); twist = 0.3 * ease(u / 0.42); }
  else if (u < 0.58) { armR = -2.5 + 1.5 * ease((u - 0.42) / 0.16); lean = -0.1 + 0.34 * ease((u - 0.42) / 0.16); twist = 0.3 * (1 - ease((u - 0.42) / 0.16)); }
  else { armR = -1.0 - 0.2 * ease((u - 0.58) / 0.42); lean = 0.24 * (1 - ease((u - 0.58) / 0.42)); twist = 0; }
  return { ...STAND,
    armRX: armR, armLX: armR + 0.28, armLZ: -0.34, armRZ: -0.2, elbowL: -0.5, elbowR: -0.2,
    lean, twist, legL: -0.22, legR: 0.24, kneeL: 0.3, kneeR: 0.22, pick: true,
  };
}

/* ---------------------------------- the mines ---------------------------------- */

export function createMines({ scene, world, P, progress, fx, hero, hasGear, onDug = null }) {
  const group = new THREE.Group();
  scene.add(group); group.name ||= 'mines'; // (?perf names it)
  const built = new Map(); // key → mine
  const worked = new Map(); // node id → device ms it comes back
  const found = new Set(); // site keys seen this session
  let act = null, scanT = 2, lanternOn = false, insideNow = false; // scanT starts due, so the first frame builds the ground you stand on

  const nodeId = (mine, i) => mine.key + ':' + i;

  /** build one mine where the site says, all at once (the ground you stand on, and the tests) */
  function build(site) {
    const it = buildSteps(site);
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  }

  /** the same, a part at a time: each yield is a place to stop for this frame (pump) */
  function* buildSteps(site) {
    const g = new THREE.Group();
    g.position.set(site.x, 0, site.z);
    group.add(g);
    yield g; // the pump hides it here, till it is whole
    const nodes = [], solids = [];

    // ---- the ring of walls: slabs laid along the arc between the two jambs, each one overlapping
    //      its neighbours, so the tunnel is properly closed and no sky shows between them
    const gap = DOOR; // half-angle of the mouth
    const arc = Math.PI * 2 - gap * 2;
    const N = SLABS;
    for (let i = 0; i < N; i++) {
      const a = site.face + gap + ((i + 0.5) / N) * arc;
      const width = (R * arc) / N + 0.62; // a hand's width of overlap either side
      const rr = R + (hash2(i, 7) - 0.5) * 0.55; // in and out a little, like stacked stone
      const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
      const gh = sample(site.x + x, site.z + z).h; // ground under this slab, world y
      const top = site.y + CEIL + 1.05; // every slab ends above the roof slab, so no flat shelf shows round the top
      const h = top - (gh - 0.7);
      // a box's width lies along local x, and a yaw of a turns that along the tangent
      add(g, rockSlab(width, h, 1.25, i * 7 + site.key.length, 0.17), M.rock, [x, gh + h / 2 - 0.7, z],
        [0, a + (hash2(i, 9) - 0.5) * 0.05, (hash2(i, 5) - 0.5) * 0.05]);
      // two circles along the slab, so the walker is stopped by the wall
      const tx = Math.cos(a), tz = -Math.sin(a);
      for (const k of [-0.8, 0.8]) {
        solids.push({ x: site.x + x + tx * k, z: site.z + z + tz * k, r: 0.6, top: Infinity, mine: site.key, kind: 'wall' });
      }
      // and two along its outer face: the slab is 1.25 m thick, and from outside the walker came in to its middle,
      // half into the stone (the ring of circles down the middle only stopped you from inside)
      const ox = Math.sin(a) * (rr + 0.62), oz = Math.cos(a) * (rr + 0.62);
      for (const k of [-0.75, 0.75]) {
        solids.push({ x: site.x + ox + tx * k, z: site.z + oz + tz * k, r: 0.62, top: Infinity, mine: site.key, kind: 'wallOut' });
      }
      if (i % 5 === 4) yield;
    }

    yield;
    // ---- the roof: overlapping slabs just under the wall tops, comfortably above the head
    const ceilY = site.y + CEIL;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const d = i === 0 ? 0 : 1.9;
      add(g, rockSlab(5.2, 0.95, 4.0, 40 + i, 0.26), M.rock, [Math.sin(a) * d, ceilY + 0.45, Math.cos(a) * d],
        [(hash2(i, 13) - 0.5) * 0.05, a * 1.3, (hash2(i, 17) - 0.5) * 0.05]);
    }
    // a ring of stone on the roof edge, so the wall does not end in a rim
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.31;
      rock(g, Math.sin(a) * 4.15, ceilY + 0.35, Math.cos(a) * 4.15, 1.3 + hash2(i, 211) * 0.5,
        [0.15, hash2(i, 213) * 6, 0.15], [1.1, 0.9, 1], i % 3 === 0);
    }
    // a cap of boulders over the roof: a rounded pile of stone, so the knoll reads as a hill from
    // outside instead of a flat-roofed box (real stones, stacked three deep, biggest at the crown)
    const capY = ceilY + 0.9;
    const RINGS = [[0, 1, 3.5], [2.2, 7, 2.7], [3.4, 9, 2.0]];
    for (const [ring, n, big] of RINGS) {
      for (let i = 0; i < n; i++) {
        const a = (i / Math.max(1, n)) * Math.PI * 2 + ring * 1.7;
        const d = ring === 0 ? 0 : ring + (hash2(i, 23 + ring * 10) - 0.5) * 0.7;
        const size = big + hash2(i, 41 + ring * 7) * 0.8;
        const x = Math.sin(a) * d, z = Math.cos(a) * d;
        const y = capY + 1.2 - (d / 3.9) * (d / 3.9) * 1.9 + hash2(i, 29) * 0.3;
        rock(g, x, y, z, size, [hash2(i, 31) * 0.5, hash2(i, 37) * 6, 0], [1.25, 0.72, 1.15], i % 4 === 1);
      }
      yield;
    }
    yield;
    // ---- a skirt of boulders at the foot, so the knoll grows out of the hill.
    //      The way in, the rails and the cart keep their own clear ground: no stone is put down
    //      within reach of them, on either side.
    const gate = { x: Math.sin(site.face) * (R + 1.2), z: Math.cos(site.face) * (R + 1.2) };
    const cartAt = { x: Math.sin(site.face) * (R + 1.4) + Math.cos(site.face) * 3.6, z: Math.cos(site.face) * (R + 1.4) - Math.sin(site.face) * 3.6 };
    for (let i = 0; i < 14; i++) {
      const a = site.face + 0.18 + (i / 14) * Math.PI * 2;
      if (Math.abs(angleDiff(a, site.face)) < gap + 1.05) continue; // keep the apron in front of the mouth clear
      const d = R + 1.1 + hash2(i, 47) * 1.5;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (Math.hypot(x - gate.x, z - gate.z) < 6.2) continue; // the gate and the rails
      if (Math.hypot(x - cartAt.x, z - cartAt.z) < 2.6) continue; // and the cart's own ground
      const gh = sample(site.x + x, site.z + z).h;
      const rs = 1.1 + hash2(i, 67) * 1.0;
      rock(g, x, gh - 0.2, z, rs, [0, hash2(i, 61) * 6, 0], [1.15, 0.7 + hash2(i, 71) * 0.3, 1], i % 5 === 2);
      solids.push({ x: site.x + x, z: site.z + z, r: rs * 0.62, top: Infinity, mine: site.key, kind: 'skirt' });
    }
    yield;
    // ---- worked ground inside: a scatter of broken stone
    for (let i = 0; i < 8; i++) {
      const a = hash2(i, 83) * 6.283, d = 0.9 + hash2(i, 89) * 3.0;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      const gh = sample(site.x + x, site.z + z).h;
      rock(g, x, gh - 0.06, z, 0.42 + hash2(i, 101) * 0.5, [0, hash2(i, 97) * 6, 0], [1.3, 0.35, 1]);
    }

    yield;
    // ---- the mouth: a real timbered mine entrance standing in the hillside, a cart on its rails
    const dx = Math.sin(site.face) * R, dz = Math.cos(site.face) * R;
    const gh0 = sample(site.x + dx, site.z + dz).h;
    const jamb = Math.sin(gap) * R; // half the clear width of the mouth
    // ---- the mouth of the knoll is left open in the stone. A shelf of rock overhangs it and two
    //      boulders frame it, so the way in reads as a natural adit under a crag; the mine's own
    //      timbering goes inside (see below). No flat facade: this is a hole in a hillside, not a shed.
    // an irregular lip of stone over the mouth: two tilted lumps tucked into the rock, not a flat beam
    for (const [k, w, d] of [[-1, 1.5, 1.3], [1, 1.4, 1.2]]) {
      const lip = add(g, rockSlab(w, 0.7, d, 91 + k * 3 + site.key.length, 0.3), M.rock,
        [dx + Math.sin(site.face) * 0.15 + Math.cos(site.face) * 1.15 * k,
          gh0 + 2.7 + hash2(k + 5, site.key.length) * 0.2,
          dz + Math.cos(site.face) * 0.15 - Math.sin(site.face) * 1.15 * k],
        [-0.4, site.face + k * 0.3, k * 0.15]);
      lip.castShadow = true;
    }
    // stone heaped against the outside of the wall, so its face is broken up to shoulder height
    for (let i = 0; i < 12; i++) {
      const a = site.face + (i / 12) * Math.PI * 2 + 0.2;
      if (Math.abs(angleDiff(a, site.face)) < DOOR + 0.5) continue;
      const d = R + 0.85 + hash2(i, 131) * 0.4;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (Math.hypot(x - gate.x, z - gate.z) < 5.4) continue;
      const gy = sample(site.x + x, site.z + z).h;
      const size = 1.5 + hash2(i, 139) * 0.9;
      rock(g, x, gy + 0.7 + hash2(i, 137) * 0.6, z, size,
        [0.2, hash2(i, 149) * 6, 0.2], [1.1, 0.95, 1], i % 3 === 0);
      solids.push({ x: site.x + x, z: site.z + z, r: size * 0.5, top: Infinity, mine: site.key, kind: 'heap' }); // (you walked into these)
    }
    for (const k of [-1, 1]) {
      const a = site.face + 0.46 * k;
      const rx = Math.sin(a) * (R + 0.35), rz = Math.cos(a) * (R + 0.35);
      const rg = sample(site.x + rx, site.z + rz).h;
      rock(g, rx, rg + 0.15, rz, 1.9 + hash2(k + 2, site.key.length) * 0.6, [0.1, a + 1.2, 0.1], [1, 1.2, 1]);
    }
    // the two jambs of the timbered mouth are solid: the walker is stopped by them, and the doorway
    // between them (jamb to jamb) stays clear the whole way in
    for (const k of [-1, 1]) {
      const px = dx + Math.cos(site.face) * jamb * 1.12 * k, pz = dz - Math.sin(site.face) * jamb * 1.12 * k;
      solids.push({ x: site.x + px, z: site.z + pz, r: 0.3, top: Infinity, mine: site.key, kind: 'post' });
    }
    yield;
    // ---- the adit is timbered like a working mine: two posts and a collar framing the opening,
    //      then a set of props and a cross beam a step inside, and crown bars above them.
    //      (a box's width runs along local x, so a yaw of the face turns it along the mouth)
    const tw = 0.28; // a pit prop, sawn square
    const postAt = jamb + 0.2;
    for (const k of [-1, 1]) {
      const px = dx + Math.cos(site.face) * postAt * k, pz = dz - Math.sin(site.face) * postAt * k;
      const gy = sample(site.x + px, site.z + pz).h;
      add(g, box(tw, 2.7, tw * 1.25), M.wood, [px, gy + 1.2, pz], [0, site.face, (hash2(k + 3, site.key.length) - 0.5) * 0.03]);
      // a short sill under it, so the post stands on stone and not in the dirt
      add(g, box(tw * 2.4, 0.16, tw * 2.4), M.woodDark, [px, gy - 0.05, pz], [0, site.face, 0]);
    }
    add(g, box(postAt * 2 + 0.9, 0.32, 0.4), M.woodDark, [dx, gh0 + 2.52, dz], [0, site.face, 0]); // the collar
    add(g, box(postAt * 2 + 0.5, 0.16, 0.28), M.woodLight, [dx, gh0 + 2.26, dz], [0, site.face, 0]); // a narrower head board
    // a lamp hung under the collar: the working's own light at the mouth, so the adit can be found
    // from a way off even where the hillside turns its back on the sun (the braziers inside are warm
    // and low; this is the one friendly point on the outside of the knoll)
    add(g, box(0.035, 0.3, 0.035), M.iron, [dx, gh0 + 2.12, dz], [0, site.face, 0]); // its chain
    add(g, box(0.26, 0.05, 0.26), M.woodDark, [dx, gh0 + 1.95, dz], [0, site.face, 0]); // the lamp's cap
    add(g, new THREE.SphereGeometry(0.085, 8, 6), M.flame, [dx, gh0 + 1.87, dz]);
    const halo = add(g, new THREE.SphereGeometry(0.3, 10, 8), M.ember, [dx, gh0 + 1.88, dz]);
    halo.castShadow = false; halo.renderOrder = 1; // a warm haze round the lamp
    // props and a cross beam just inside, catching the light of the first brazier
    for (const k of [-1, 1]) {
      const a = site.face + 0.4 * k;
      const px = Math.sin(a) * (R - 1.5), pz = Math.cos(a) * (R - 1.5);
      const gy = sample(site.x + px, site.z + pz).h;
      add(g, box(tw * 0.9, 2.25, tw), M.wood, [px, gy + 1.0, pz], [0, a, 0]);
    }
    const inner = R - 1.5, beamLen = 2 * Math.sin(0.4) * inner + 0.5;
    add(g, box(beamLen, 0.3, 0.34), M.woodDark, [Math.sin(site.face) * inner, sample(site.x + Math.sin(site.face) * inner, site.z + Math.cos(site.face) * inner).h + 2.1, Math.cos(site.face) * inner], [0, site.face, 0]);
    // crown bars running in over the head, two either side of the middle
    for (const k of [-1, 1]) {
      const px = dx + Math.cos(site.face) * 0.75 * k, pz = dz - Math.sin(site.face) * 0.75 * k;
      const gyy = sample(site.x + px, site.z + pz).h + 2.68;
      add(g, box(3.2, 0.2, 0.22), M.wood, [px, gyy, pz], [0, site.face + Math.PI * 0.5, 0]);
    }
    yield;
    // ---- a stack of sawn props outside, against the wall of the knoll
    const stackA = site.face - 0.66;
    const sx = Math.sin(stackA) * (R + 1.35), sz = Math.cos(stackA) * (R + 1.35);
    const stack = models.make('mineTimber', { fit: 'y', size: 1.15, yaw: stackA + Math.PI * 0.5 });
    if (stack) {
      stack.position.set(sx, sample(site.x + sx, site.z + sz).h, sz);
      g.add(stack);
      solids.push({ x: site.x + sx, z: site.z + sz, r: 0.95, top: Infinity, mine: site.key, kind: 'timber' });
    }
    // a cart left on the rails by the mouth, and a run of narrow-gauge track behind it
    const cart = models.make('oreCart', { fit: 'z', size: 2.3, yaw: site.face + Math.PI * 0.5 + 0.06, paint: 0xb99a6c });
    if (cart) {
      const cx = cartAt.x, cz = cartAt.z;
      cart.position.set(cx, sample(site.x + cx, site.z + cz).h - 0.02, cz);
      g.add(cart);
      // the cart is a solid thing on the rails: two circles along its length, clear of the gateway
      const cy = cart.rotation.y, sx = Math.sin(cy), sz = Math.cos(cy);
      for (const k of [-0.62, 0.62]) {
        solids.push({ x: site.x + cx + sx * k, z: site.z + cz + sz * k, r: 0.7, top: Infinity, mine: site.key, kind: 'cart' });
      }
    }
    for (let k = 0; k < 3; k++) {
      const d = 1.2 + k * 3.6;
      const px = dx + Math.sin(site.face) * d, pz = dz + Math.cos(site.face) * d;
      const track = models.make('trackPanel', { fit: 'z', size: 4, yaw: site.face });
      if (!track) break;
      track.position.set(px, sample(site.x + px, site.z + pz).h - 0.03, pz);
      g.add(track);
    }

    yield;
    // ---- braziers along the walls: real stone bowls with a live ember light in each
    for (let i = 0; i < 4; i++) {
      const a = site.face + Math.PI * (0.35 + i * 0.42);
      const x = Math.sin(a) * (R - 0.85), z = Math.cos(a) * (R - 0.85);
      const gh = sample(site.x + x, site.z + z).h;
      const b = models.make('brazier', { fit: 'y', size: 0.9, yaw: a + Math.PI });
      if (b) { b.position.set(x, gh, z); g.add(b); }
      const ember = add(g, new THREE.SphereGeometry(0.14, 6, 4), M.ember, [x, gh + 0.78, z]);
      ember.castShadow = false;
      solids.push({ x: site.x + x, z: site.z + z, r: 0.38, top: Infinity, mine: site.key, kind: 'brazier' });
    }

    yield;
    // ---- seams: four to six in the walls, plus one on the outside of the knoll
    const count = 4 + Math.floor(hash2(site.key.length, 7) * 3);
    const veins = [];
    let tries = 0;
    while (veins.length < count && tries++ < 40) {
      const i = Math.floor(hash2(tries + 1, site.key.length * 3) * SLABS);
      const a = site.face + (i / SLABS) * Math.PI * 2;
      if (Math.abs(angleDiff(a, site.face)) < DOOR + 0.16) continue; // not in the doorway
      if (veins.some((v) => Math.abs(angleDiff(v.a, a)) < 0.55)) continue; // spread them out
      veins.push({ a, kind: ORE_LIST[Math.floor(hash2(i + 5, site.key.length) * ORE_LIST.length)] });
    }
    veins.forEach((v, idx) => {
      const x = Math.sin(v.a) * (R - 0.62), z = Math.cos(v.a) * (R - 0.62);
      const gh = sample(site.x + x, site.z + z).h;
      nodes.push(makeNode(g, { id: nodeId(site, idx), kind: v.kind, lx: x, lz: z, ly: gh + 1.15, face: v.a + Math.PI, site: site.key }));
    });
    // an outcrop outside, so the rock itself looks worth the walk
    const oa = site.face + Math.PI * 0.78;
    const ox = Math.sin(oa) * (R + 1.7), oz = Math.cos(oa) * (R + 1.7);
    const ogh = sample(site.x + ox, site.z + oz).h;
    rock(g, ox, ogh - 0.1, oz, 2.6, [0, oa, 0], [1.1, 0.9, 1]);
    solids.push({ x: site.x + ox, z: site.z + oz, r: 1.45, top: Infinity, mine: site.key, kind: 'outcrop' });
    nodes.push(makeNode(g, { id: nodeId(site, veins.length), kind: ORE_LIST[Math.floor(hash2(site.key.length, 9) * ORE_LIST.length)], lx: ox, lz: oz, ly: ogh + 0.75, face: oa, site: site.key, outside: true }));

    yield;
    g.userData.stillPieces = mergeStill(g, new Set(nodes.map((n) => n.root))); // (the seams stay apart: each goes bare and fills in again)
    const mine = { ...site, g, nodes, solids, camMax: R * 0.62, ceilY };
    return mine;
  }

  /** one seam: a downloaded ore node set in the wall, with a bare socket for when it is worked */
  function makeNode(parent, info) {
    const root = new THREE.Group();
    root.position.set(info.lx, info.ly, info.lz);
    root.rotation.y = info.face;
    parent.add(root);
    // iron and copper wear the same ore rock; coal its own stone; crystal is a cluster of points
    const key = info.kind === 'quartz' ? 'crystalCluster' : info.kind === 'coal' ? 'oreStone' : 'oreMetal';
    const ore = models.make(key, { fit: 'x', size: 1.15, yaw: 0 });
    const shiny = [];
    if (ore) {
      ore.position.y = -0.42; // centred in the wall rather than standing on top of it
      root.add(ore);
      shiny.push(ore);
    }
    // the worked socket: a small stone where the seam was
    const bare = rock(root, 0, -0.5, 0.06, 0.85, [0.2, 0.6, 0.1], [1, 0.55, 1]);
    if (bare) bare.visible = false;
    return {
      id: info.id, kind: info.kind, site: info.site, outside: !!info.outside, root, shiny, bare: bare || new THREE.Object3D(),
      x: 0, z: 0, y: 0, // filled in once the mine is placed
      lx: info.lx, lz: info.lz, ly: info.ly,
    };
  }

  function place(mine) {
    for (const n of mine.nodes) {
      n.x = mine.x + n.lx; n.z = mine.z + n.lz; n.y = n.ly; // local y is already a world height
    }
    built.set(mine.key, mine);
    if (world.hideTreesNear) world.hideTreesNear(mine.x, mine.z, R + 2.2);
    return mine;
  }

  function drop(mine) {
    group.remove(mine.g);
    mine.g.traverse((o) => { if (o.userData.merged) o.geometry.dispose(); }); // (its own merged stone and timber: nothing else shares them)
    built.delete(mine.key);
    if (act && act.node.site === mine.key) act = null;
  }

  // mines still being put up, a part a frame (see pump): key → { it, g }
  const making = new Map();
  const NEAR_NOW = 60; // m: a mine this close (or the first look round) goes up at once, so you never meet a half one
  let firstScan = true;

  function scan() {
    for (const m of built.values()) if (world.hideTreesNear) world.hideTreesNear(m.x, m.z, R + 2.2);
    const list = sitesNear(P.x, P.z);
    const keep = new Set();
    for (const s of list) {
      const d = Math.hypot(s.x - P.x, s.z - P.z);
      if (d > CELL * (SCAN + 0.5)) continue;
      keep.add(s.key);
      if (built.has(s.key)) continue;
      if (firstScan || d < NEAR_NOW) { finish(s.key); if (!built.has(s.key)) place(build(s)); }
      else if (!making.has(s.key)) making.set(s.key, { it: buildSteps(s), g: null, site: s });
    }
    for (const m of [...built.values()]) if (!keep.has(m.key)) drop(m);
    for (const [k, j] of [...making]) if (!keep.has(k)) { making.delete(k); if (j.g) group.remove(j.g); }
    firstScan = false;
  }

  /** run a half-built mine to the end now */
  function finish(key) {
    const j = making.get(key);
    if (!j) return;
    making.delete(key);
    let r = j.it.next();
    while (!r.done) r = j.it.next();
    r.value.g.visible = true; // it may have been hidden by the pump
    place(r.value);
  }

  /** put up the mines on their way in, a part at a time within a small budget each frame (one would cost a
   *  frame its whole budget at once: a ring of split-stone slabs, a cap of boulders, the timbering) */
  function pump(budget = 1.5) {
    const t0 = performance.now();
    for (const [key, j] of making) {
      do {
        const r = j.it.next();
        if (!j.g && r.value && r.value.isGroup) { j.g = r.value; j.g.visible = false; } // out of sight till whole
        if (r.done) { making.delete(key); r.value.g.visible = true; place(r.value); break; }
      } while (performance.now() - t0 < budget);
      break; // one mine at a time
    }
  }

  /** the seam you could work right now: close, and roughly in front of you */
  function nearest(px, pz, maxD = REACH, face = 0) {
    let best = null, bd = maxD * maxD;
    const here = inside(px, pz); // a seam in a wall is worked from inside that mine, not through the rock
    for (const m of built.values()) {
      for (const n of m.nodes) {
        const left = (worked.get(n.id) || 0) - deviceNow();
        if (left > 0) continue;
        if (!n.outside && (!here || here.key !== n.site)) continue;
        const dx = n.x - px, dz = n.z - pz, d2 = dx * dx + dz * dz;
        if (d2 > bd) continue;
        const l = Math.sqrt(d2) || 1;
        if (d2 > 1.4 * 1.4 && Math.sin(face) * (dx / l) + Math.cos(face) * (dz / l) < 0.2) continue; // face it, or stand on it
        bd = d2; best = n;
      }
    }
    return best;
  }

  function use(node) {
    if (act || !node) return false;
    const left = (worked.get(node.id) || 0) - deviceNow();
    if (left > 0) {
      progress.toast('Mine', tt('This seam is bare'), tt('It fills in again in a minute'));
      return false;
    }
    P.face = Math.atan2(node.x - P.x, node.z - P.z); // turn to the wall
    P.vx = P.vz = 0;
    act = { node, t: 0, swing: 0, hit: false };
    return true;
  }

  /** is the hiker under a roof? (for the lantern and the camera) */
  function inside(px = P.x, pz = P.z) {
    for (const m of built.values()) {
      const d = Math.hypot(px - m.x, pz - m.z);
      if (d < R - 0.4) return m;
    }
    return null;
  }

  return {
    get busy() { return !!act; },
    get list() { return [...built.values()]; },
    /** solid circles for the walker (walls, door posts) */
    colliders() {
      const out = [];
      for (const m of built.values()) if (Math.hypot(m.x - P.x, m.z - P.z) < 140) for (const s of m.solids) out.push(s);
      return out;
    },
    nearest, use,
    sitesNear,
    /** the nearest mine site (for the map and the first-visit toast), or null */
    nearestSite(px = P.x, pz = P.z) { return sitesNear(px, pz)[0] || null; },
    inside,
    /** the underside of a mine's roof over (x, z) (world y), or Infinity: a jump inside stops under it (a Lv.20
     *  jump took the head 5 m up, through the 2.9 m roof) */
    ceilingAt(x, z) {
      for (const m of built.values()) if (Math.hypot(x - m.x, z - m.z) < R + 0.3) return m.ceilY - 0.03;
      return Infinity;
    },
    /** a shorter arm inside a mine, so the camera does not sit in the rock */
    cameraMax() { return inside() ? R * 0.62 + 1.6 : Infinity; },
    /** testing aid */
    debug() {
      const kinds = (m) => m.solids.reduce((a, s) => { a[s.kind || 'other'] = (a[s.kind || 'other'] || 0) + 1; return a; }, {});
      return {
        mines: [...built.values()].map((m) => ({ key: m.key, x: +m.x.toFixed(1), z: +m.z.toFixed(1), nodes: m.nodes.length, solids: m.solids.length, kinds: kinds(m) })),
        inside: inside() ? inside().key : null, lantern: lanternOn, busy: !!act,
      };
    },
    /** advance a swing; returns the pose while the pick is out */
    update(dt, now) {
      scanT += dt;
      if (scanT > 1.5) { scanT = 0; scan(); }
      else if (making.size) pump();
      // walked up on one still going up: finish it before you reach the door
      for (const [key, j] of making) if (j.site && Math.hypot(j.site.x - P.x, j.site.z - P.z) < NEAR_NOW) finish(key);

      const m = inside();
      const wantLantern = !!m;
      if (wantLantern !== lanternOn) {
        lanternOn = wantLantern;
        if (hero && hero.lantern) hero.lantern(lanternOn);
        if (lanternOn && m && !found.has(m.key)) { // the first time you step inside
          found.add(m.key);
          if (!progress.findMine || progress.findMine(m.key)) progress.gain(15);
          progress.toast('A mine', tt('A timbered mine'), tt('There is ore in these walls'));
        }
      }
      insideNow = !!m;
      void now;

      if (!act) return null;
      act.t += dt;
      const u = Math.min(1, act.t / SWING);
      if (!act.hit && u > 0.56) {
        act.hit = true;
        const n = act.node;
        fx.chips(n.x, n.y, n.z, 4, n.y - 0.8);
        sfx.play('mine', { at: n, rate: n.kind === 'quartz' ? 1.12 : 1 });
        if (n.kind === 'quartz') fx.sparkle(n.x, n.y, n.z, 3, 0xd8f4ff);
        act.swing++;
        const need = hasGear && hasGear('pickaxe') ? STRIKES - 1 : STRIKES; // a good pick breaks it sooner
        if (act.swing >= need) {
          const ore = ORES[n.kind];
          const extra = hasGear && hasGear('pickaxe') ? 1 : 0;
          const got = ore.give[0] + Math.floor(Math.random() * (ore.give[1] - ore.give[0] + 1)) + extra;
          progress.addItem(n.kind, got);
          progress.gain(ore.xp);
          worked.set(n.id, deviceNow() + RESPOND_MS);
          for (const s of n.shiny) s.visible = false;
          n.bare.visible = true;
          progress.toast('Mined', `${tt(ore.label)} +${got}`, tt(ore.hint));
          act = null;
          if (onDug) onDug(n.site);
          return swingPose(1);
        }
        act.t = 0;
        act.hit = false;
        return swingPose(0.56);
      }
      return swingPose(u);
    },
  };
}
