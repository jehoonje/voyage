// Mines: a rock knoll with a timbered mouth, a tunnel of stone, and veins of iron, copper, coal and
// crystal in its walls. Walk in with E on a vein and a pick comes out of the bag; three swings and
// the seam gives up a few pieces for the bag (and XP).
//
// Where they are is a hash on a coarse grid, so a mine is in the same place on every visit and for
// every player; the mouth looks downhill, so you come upon it from open ground. Only the mines near
// the player are built, and each is one shared set of geometries with plain meshes, so a mine in
// view costs almost nothing. The walls register circles for the walker to bump into, the ceiling
// keeps the sun out, and the hiker carries a lantern while inside.
import * as THREE from 'three';
import { hash2 } from './noise.js';
import { sample, biome } from './world.js';
import { models } from './glb.js';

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
  rock: new THREE.MeshLambertMaterial({ color: 0x8b8378 }),
  rockDark: new THREE.MeshLambertMaterial({ color: 0x6f6862 }),
  rockWarm: new THREE.MeshLambertMaterial({ color: 0x9a8f80 }),
  dirt: new THREE.MeshLambertMaterial({ color: 0x4b433a }),
  wood: new THREE.MeshLambertMaterial({ color: 0x6b4d30 }),
  woodDark: new THREE.MeshLambertMaterial({ color: 0x543c26 }),
  iron: new THREE.MeshLambertMaterial({ color: 0x8d9aa8 }),
  copper: new THREE.MeshLambertMaterial({ color: 0x8fae72 }),
  coal: new THREE.MeshLambertMaterial({ color: 0x272523 }),
  quartz: new THREE.MeshLambertMaterial({ color: 0xbfe2e8 }),
  flame: new THREE.MeshBasicMaterial({ color: 0xffb457 }),
  ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  steel: new THREE.MeshLambertMaterial({ color: 0x9aa3a8 }),
};

/** the four things a seam can hold: label, what it looks like, and what it gives */
export const ORES = {
  iron: { label: 'Iron ore', colour: 0x8d9aa8, mat: 'iron', give: [1, 3], xp: 7, hint: 'Heavy, grey, rings under the pick' },
  copper: { label: 'Copper ore', colour: 0x8fae72, mat: 'copper', give: [1, 2], xp: 8, hint: 'Green streaks in the rock' },
  coal: { label: 'Coal', colour: 0x272523, mat: 'coal', give: [1, 3], xp: 5, hint: 'Light, black, marks your hands' },
  quartz: { label: 'Crystal', colour: 0xbfe2e8, mat: 'quartz', give: [1, 2], xp: 12, hint: 'Pale and clear, cold to hold' },
};
const ORE_LIST = Object.keys(ORES);

/* ---------------------------------- geometry helpers ---------------------------------- */
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
const crystalGeo = new THREE.ConeGeometry(0.1, 0.5, 5);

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

/** a downloaded boulder (stylized rock kit), scaled to `size` across, squashed and turned as asked */
function rock(parent, x, y, z, size, rot = [0, 0, 0], squash = [1, 1, 1]) {
  const m = models.make('boulderLarge', { fit: 'x', size, yaw: rot[1] || 0 });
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

export function createMines({ scene, world, P, progress, fx, hero, hasGear }) {
  const group = new THREE.Group();
  scene.add(group);
  const built = new Map(); // key → mine
  const worked = new Map(); // node id → device ms it comes back
  const found = new Set(); // site keys seen this session
  let act = null, scanT = 2, lanternOn = false, insideNow = false; // scanT starts due, so the first frame builds the ground you stand on

  const nodeId = (mine, i) => mine.key + ':' + i;

  /** build one mine where the site says */
  function build(site) {
    const g = new THREE.Group();
    g.position.set(site.x, 0, site.z);
    group.add(g);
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
      const h = 4.2 + hash2(i, 3) * 1.1; // tall enough to pass the roof line wherever the ground dips
      const mat = [M.rock, M.rockDark, M.rockWarm][i % 3];
      // a box's width lies along local x, and a yaw of a turns that along the tangent
      add(g, box(width, h, 1.1), mat, [x, gh + h / 2 - 0.7, z],
        [0, a + (hash2(i, 9) - 0.5) * 0.05, (hash2(i, 5) - 0.5) * 0.05]);
      // two circles along the slab, so the walker is stopped by the wall
      const tx = Math.cos(a), tz = -Math.sin(a);
      for (const k of [-0.8, 0.8]) {
        solids.push({ x: site.x + x + tx * k, z: site.z + z + tz * k, r: 0.6, top: Infinity, mine: site.key, kind: 'wall' });
      }
    }

    // ---- the roof: overlapping slabs just under the wall tops, comfortably above the head
    const ceilY = site.y + CEIL;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const d = i === 0 ? 0 : 1.9;
      add(g, box(5.4, 0.85, 4.2), i % 2 ? M.rockDark : M.rock, [Math.sin(a) * d, ceilY + 0.45, Math.cos(a) * d],
        [(hash2(i, 13) - 0.5) * 0.05, a * 1.3, (hash2(i, 17) - 0.5) * 0.05]);
    }
    // a cap of boulders on top, so it reads as a knoll from outside (real stones, not dice)
    const capY = ceilY + 1.0;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.9, d = i === 0 ? 0 : 1.6 + hash2(i, 23) * 2.6;
      rock(g, Math.sin(a) * d, capY + hash2(i, 29) * 0.3, Math.cos(a) * d, 1.9 + hash2(i, 41) * 1.3, [hash2(i, 31) * 0.4, hash2(i, 37) * 6, 0], [1.2, 0.6, 1.1]);
    }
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
      rock(g, x, gh - 0.2, z, rs, [0, hash2(i, 61) * 6, 0], [1.15, 0.7 + hash2(i, 71) * 0.3, 1]);
      solids.push({ x: site.x + x, z: site.z + z, r: rs * 0.62, top: Infinity, mine: site.key, kind: 'skirt' });
    }
    // ---- worked ground inside: a scatter of broken stone
    for (let i = 0; i < 8; i++) {
      const a = hash2(i, 83) * 6.283, d = 0.9 + hash2(i, 89) * 3.0;
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      const gh = sample(site.x + x, site.z + z).h;
      rock(g, x, gh - 0.06, z, 0.42 + hash2(i, 101) * 0.5, [0, hash2(i, 97) * 6, 0], [1.3, 0.35, 1]);
    }

    // ---- the mouth: a real timbered mine entrance standing in the hillside, a cart on its rails
    const dx = Math.sin(site.face) * R, dz = Math.cos(site.face) * R;
    const gh0 = sample(site.x + dx, site.z + dz).h;
    const jamb = Math.sin(gap) * R; // half the clear width of the mouth
    // the timbered face looks down the hill, standing just outside the mouth so the tunnel keeps its
    // own stone walls
    // only its timber, iron and fire: the model's own rock would stand in the mouth of ours
    const entrance = models.make('mineEntrance', { fit: 'x', size: 5.6, yaw: site.face + Math.PI, only: ['timber', 'wood', 'iron', 'flame', 'dirt'] });
    if (entrance) {
      const ex = Math.sin(site.face) * (R + 0.35), ez = Math.cos(site.face) * (R + 0.35);
      entrance.position.set(ex, sample(site.x + ex, site.z + ez).h - 0.35, ez);
      g.add(entrance);
    }
    // the two jambs of the timbered mouth are solid: the walker is stopped by them, and the doorway
    // between them (jamb to jamb) stays clear the whole way in
    for (const k of [-1, 1]) {
      const px = dx + Math.cos(site.face) * jamb * 1.12 * k, pz = dz - Math.sin(site.face) * jamb * 1.12 * k;
      solids.push({ x: site.x + px, z: site.z + pz, r: 0.3, top: Infinity, mine: site.key, kind: 'post' });
    }
    // a cart left on the rails by the mouth, and a run of narrow-gauge track behind it
    const cart = models.make('oreCart', { fit: 'z', size: 2.3, yaw: site.face + Math.PI * 0.5 + 0.06 });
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

    const mine = { ...site, g, nodes, solids, camMax: R * 0.62 };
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
    built.delete(mine.key);
    if (act && act.node.site === mine.key) act = null;
  }

  function scan() {
    for (const m of built.values()) if (world.hideTreesNear) world.hideTreesNear(m.x, m.z, R + 2.2);
    const list = sitesNear(P.x, P.z);
    const keep = new Set();
    for (const s of list) {
      const d = Math.hypot(s.x - P.x, s.z - P.z);
      if (d > CELL * (SCAN + 0.5)) continue;
      keep.add(s.key);
      if (!built.has(s.key)) place(build(s));
    }
    for (const m of [...built.values()]) if (!keep.has(m.key)) drop(m);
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
      progress.toast('Mine', 'This seam is bare', 'It fills in again in a minute');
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

      const m = inside();
      const wantLantern = !!m;
      if (wantLantern !== lanternOn) {
        lanternOn = wantLantern;
        if (hero && hero.lantern) hero.lantern(lanternOn);
        if (lanternOn && m && !found.has(m.key)) { // the first time you step inside
          found.add(m.key);
          if (!progress.findMine || progress.findMine(m.key)) progress.gain(15);
          progress.toast('A mine', 'A timbered working', 'Lantern out — there is ore in these walls');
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
          progress.toast('Mined', `${ore.label} +${got}`, ore.hint);
          act = null;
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
